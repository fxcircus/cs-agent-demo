/**
 * Enhanced breach snooze service with time-based snoozing and notes
 * Supports snoozing breaches for specific time periods with optional notes
 */

export interface SnoozedBreachData {
  clientId: string;           // HubSpot ID or unique identifier
  clientName: string;
  snoozedAt: string;          // ISO timestamp when snoozed
  snoozedUntil: string | null; // ISO timestamp when snooze expires (null = forever)
  snoozedBy?: string;         // User who snoozed it
  note?: string;              // Optional note explaining why it's snoozed
}

export type SnoozeOption = 'tomorrow' | 'next-week' | 'next-month' | 'forever' | 'custom';

class BreachSnoozeService {
  private readonly STORAGE_KEY = 'snoozed-breaches';
  private readonly LEGACY_STORAGE_KEY = 'ignored-breaches'; // For migration
  private checkInterval: NodeJS.Timeout | null = null;
  
  constructor() {
    // Migrate legacy data on initialization
    this.migrateLegacyData();
    
    // Start periodic expiration checking
    this.startExpirationChecking();
    
    // Check expirations on page load/visibility change
    this.checkExpiredSnoozes();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.checkExpiredSnoozes();
      }
    });
  }
  
  /**
   * Migrate legacy ignored breaches to new snooze format
   */
  private migrateLegacyData(): void {
    try {
      const legacyData = localStorage.getItem(this.LEGACY_STORAGE_KEY);
      if (legacyData) {
        const existingSnoozes = this.getSnoozedBreaches();
        
        // Only migrate if we don't have any snoozes yet
        if (existingSnoozes.length === 0) {
          const legacyItems = JSON.parse(legacyData);
          const migratedItems: SnoozedBreachData[] = legacyItems.map((item: any) => ({
            clientId: item.clientId,
            clientName: item.clientName,
            snoozedAt: item.ignoredAt || new Date().toISOString(),
            snoozedUntil: null, // Legacy items become "forever" snoozes
            snoozedBy: item.ignoredBy,
            note: 'Migrated from legacy ignore system'
          }));
          
          localStorage.setItem(this.STORAGE_KEY, JSON.stringify(migratedItems));
          localStorage.removeItem(this.LEGACY_STORAGE_KEY);
          console.log(`Migrated ${migratedItems.length} legacy ignored breaches to snooze system`);
        }
      }
    } catch (error) {
      console.error('Error migrating legacy data:', error);
    }
  }
  
  /**
   * Start periodic checking for expired snoozes
   */
  private startExpirationChecking(): void {
    // Check every minute for expired snoozes
    this.checkInterval = setInterval(() => {
      this.checkExpiredSnoozes();
    }, 60000); // 1 minute
  }
  
  /**
   * Stop expiration checking (cleanup)
   */
  public stopExpirationChecking(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }
  
  /**
   * Calculate snooze end date based on option
   */
  public calculateSnoozeEndDate(option: SnoozeOption, customDate?: Date): Date | null {
    const now = new Date();
    
    switch (option) {
      case 'tomorrow':
        const tomorrow = new Date(now);
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(9, 0, 0, 0); // 9 AM next day
        return tomorrow;
        
      case 'next-week':
        const nextWeek = new Date(now);
        nextWeek.setDate(nextWeek.getDate() + 7);
        nextWeek.setHours(9, 0, 0, 0); // 9 AM next week
        return nextWeek;
        
      case 'next-month':
        const nextMonth = new Date(now);
        nextMonth.setMonth(nextMonth.getMonth() + 1);
        nextMonth.setHours(9, 0, 0, 0); // 9 AM next month
        return nextMonth;
        
      case 'forever':
        return null;
        
      case 'custom':
        if (!customDate) {
          throw new Error('Custom date required for custom snooze option');
        }
        // Ensure custom date is in the future
        if (customDate <= now) {
          throw new Error('Custom date must be in the future');
        }
        return customDate;
        
      default:
        throw new Error(`Invalid snooze option: ${option}`);
    }
  }
  
  /**
   * Get all snoozed breaches
   */
  public getSnoozedBreaches(): SnoozedBreachData[] {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (!stored) return [];
      return JSON.parse(stored) as SnoozedBreachData[];
    } catch (error) {
      console.error('Error reading snoozed breaches:', error);
      return [];
    }
  }
  
  /**
   * Get only active (non-expired) snoozed breaches
   */
  public getActiveSnoozedBreaches(): SnoozedBreachData[] {
    const now = new Date();
    return this.getSnoozedBreaches().filter(snooze => {
      if (snooze.snoozedUntil === null) return true; // Forever snooze
      return new Date(snooze.snoozedUntil) > now;
    });
  }
  
  /**
   * Check if a specific client breach is currently snoozed
   */
  public isBreachSnoozed(clientId: string): boolean {
    const activeSnoozed = this.getActiveSnoozedBreaches();
    return activeSnoozed.some(item => item.clientId === clientId);
  }
  
  /**
   * Get snooze data for a specific client
   */
  public getSnoozeData(clientId: string): SnoozedBreachData | null {
    const activeSnoozed = this.getActiveSnoozedBreaches();
    return activeSnoozed.find(item => item.clientId === clientId) || null;
  }
  
  /**
   * Snooze a client's breaches
   */
  public snoozeBreaches(
    clientId: string,
    clientName: string,
    option: SnoozeOption,
    customDate?: Date,
    note?: string,
    snoozedBy?: string
  ): void {
    try {
      const snoozed = this.getSnoozedBreaches();
      
      // Remove any existing entry for this client
      const filtered = snoozed.filter(item => item.clientId !== clientId);
      
      // Calculate snooze end date
      const snoozedUntil = this.calculateSnoozeEndDate(option, customDate);
      
      // Add new entry
      filtered.push({
        clientId,
        clientName,
        snoozedAt: new Date().toISOString(),
        snoozedUntil: snoozedUntil ? snoozedUntil.toISOString() : null,
        snoozedBy,
        note
      });
      
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filtered));
      
      // Dispatch event for UI updates
      window.dispatchEvent(new CustomEvent('breach-snooze-updated', {
        detail: { 
          clientId, 
          snoozed: true,
          snoozedUntil: snoozedUntil ? snoozedUntil.toISOString() : null
        }
      }));
    } catch (error) {
      console.error('Error snoozing breach:', error);
      throw error;
    }
  }
  
  /**
   * Remove snooze for a client (unsnooze)
   */
  public unsnoozeBreaches(clientId: string): void {
    try {
      const snoozed = this.getSnoozedBreaches();
      const filtered = snoozed.filter(item => item.clientId !== clientId);
      
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filtered));
      
      // Dispatch event for UI updates
      window.dispatchEvent(new CustomEvent('breach-snooze-updated', {
        detail: { clientId, snoozed: false }
      }));
    } catch (error) {
      console.error('Error removing snooze:', error);
    }
  }
  
  /**
   * Check and remove expired snoozes
   */
  public checkExpiredSnoozes(): void {
    try {
      const snoozed = this.getSnoozedBreaches();
      const now = new Date();
      let hasExpired = false;
      
      const filtered = snoozed.filter(snooze => {
        // Keep forever snoozes
        if (snooze.snoozedUntil === null) return true;
        
        // Check if expired
        const expireDate = new Date(snooze.snoozedUntil);
        if (expireDate <= now) {
          hasExpired = true;
          
          // Dispatch event for this specific expired snooze
          window.dispatchEvent(new CustomEvent('breach-snooze-expired', {
            detail: { 
              clientId: snooze.clientId,
              clientName: snooze.clientName,
              expiredAt: now.toISOString()
            }
          }));
          
          return false; // Remove expired snooze
        }
        
        return true; // Keep non-expired snooze
      });
      
      if (hasExpired) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filtered));
        
        // Dispatch general update event
        window.dispatchEvent(new CustomEvent('breach-snooze-updated', {
          detail: { expired: true }
        }));
      }
    } catch (error) {
      console.error('Error checking expired snoozes:', error);
    }
  }
  
  /**
   * Clear all snoozed breaches
   */
  public clearAll(): void {
    localStorage.removeItem(this.STORAGE_KEY);
    window.dispatchEvent(new CustomEvent('breach-snooze-updated', {
      detail: { cleared: true }
    }));
  }
  
  /**
   * Get count of active snoozed breaches
   */
  public getSnoozedCount(): number {
    return this.getActiveSnoozedBreaches().length;
  }
  
  /**
   * Get human-readable time until snooze expires
   */
  public getTimeUntilExpiration(snoozedUntil: string | null): string {
    if (snoozedUntil === null) return 'Forever';
    
    const now = new Date();
    const expireDate = new Date(snoozedUntil);
    const diffMs = expireDate.getTime() - now.getTime();
    
    if (diffMs <= 0) return 'Expired';
    
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);
    
    if (diffDays > 30) {
      const diffMonths = Math.floor(diffDays / 30);
      return `${diffMonths} month${diffMonths > 1 ? 's' : ''}`;
    } else if (diffDays > 0) {
      return `${diffDays} day${diffDays > 1 ? 's' : ''}`;
    } else if (diffHours > 0) {
      return `${diffHours} hour${diffHours > 1 ? 's' : ''}`;
    } else {
      const diffMinutes = Math.floor(diffMs / (1000 * 60));
      return `${diffMinutes} minute${diffMinutes > 1 ? 's' : ''}`;
    }
  }
  
  /**
   * Export snoozed breaches data (for debugging or backup)
   */
  public exportData(): string {
    return JSON.stringify(this.getSnoozedBreaches(), null, 2);
  }
  
  /**
   * Import snoozed breaches data (for restore)
   */
  public importData(jsonData: string): boolean {
    try {
      const data = JSON.parse(jsonData) as SnoozedBreachData[];
      if (Array.isArray(data)) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data));
        window.dispatchEvent(new CustomEvent('breach-snooze-updated', {
          detail: { imported: true }
        }));
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error importing breach snooze data:', error);
      return false;
    }
  }
}

export const breachSnoozeService = new BreachSnoozeService();

// Add debug utilities in development
if (process.env.NODE_ENV === 'development') {
  (window as any).breachSnoozeDebug = {
    list: () => {
      const snoozed = breachSnoozeService.getSnoozedBreaches();
      const active = breachSnoozeService.getActiveSnoozedBreaches();
      console.log('📋 All snoozed breaches:');
      console.table(snoozed);
      console.log(`✅ Active: ${active.length}, 🔴 Total: ${snoozed.length}`);
      return snoozed;
    },
    
    check: (clientId: string) => {
      const isSnoozed = breachSnoozeService.isBreachSnoozed(clientId);
      const data = breachSnoozeService.getSnoozeData(clientId);
      
      if (isSnoozed && data) {
        const timeLeft = breachSnoozeService.getTimeUntilExpiration(data.snoozedUntil);
        console.log(`Client ${clientId}: 😴 Snoozed for ${timeLeft}`);
        if (data.note) {
          console.log(`   Note: ${data.note}`);
        }
      } else {
        console.log(`Client ${clientId}: 🔔 Active (not snoozed)`);
      }
      return data;
    },
    
    clear: () => {
      if (window.confirm('Clear all snoozed breach statuses?')) {
        breachSnoozeService.clearAll();
        console.log('✅ All snoozed statuses cleared');
      }
    },
    
    checkExpired: () => {
      console.log('🔍 Checking for expired snoozes...');
      breachSnoozeService.checkExpiredSnoozes();
      console.log('✅ Expiration check complete');
    },
    
    export: () => {
      const data = breachSnoozeService.exportData();
      console.log('📦 Snoozed breaches data:');
      console.log(data);
      return data;
    },
    
    snoozeTest: (clientId: string = 'test-123', option: SnoozeOption = 'tomorrow') => {
      breachSnoozeService.snoozeBreaches(
        clientId,
        'Test Company',
        option,
        undefined,
        'Test snooze from debug console',
        'Debug User'
      );
      console.log(`✅ Test snooze created for ${clientId} (${option})`);
    }
  };
  
  console.log('😴 Breach Snooze Debug Tools Available:');
  console.log('   breachSnoozeDebug.list() - List all snoozed clients');
  console.log('   breachSnoozeDebug.check(clientId) - Check specific client');
  console.log('   breachSnoozeDebug.clear() - Clear all snoozed statuses');
  console.log('   breachSnoozeDebug.checkExpired() - Manually check for expired snoozes');
  console.log('   breachSnoozeDebug.export() - Export data as JSON');
  console.log('   breachSnoozeDebug.snoozeTest(clientId, option) - Create test snooze');
}