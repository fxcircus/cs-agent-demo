/**
 * Service for managing locally ignored breach statuses
 * This uses localStorage to track which clients have their breaches marked as "ignored"
 * without needing to sync with HubSpot
 */

interface IgnoredBreachData {
  clientId: string;  // HubSpot ID or unique identifier
  clientName: string;
  ignoredAt: string;  // ISO timestamp
  ignoredBy?: string; // Optional user who marked it
}

class BreachIgnoreService {
  private readonly STORAGE_KEY = 'ignored-breaches';
  
  /**
   * Get all ignored breach records
   */
  getIgnoredBreaches(): IgnoredBreachData[] {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (!stored) return [];
      return JSON.parse(stored) as IgnoredBreachData[];
    } catch (error) {
      console.error('Error reading ignored breaches:', error);
      return [];
    }
  }
  
  /**
   * Check if a specific client has ignored breaches
   */
  isBreachIgnored(clientId: string): boolean {
    const ignored = this.getIgnoredBreaches();
    return ignored.some(item => item.clientId === clientId);
  }
  
  /**
   * Mark a client's breaches as ignored
   */
  markAsIgnored(clientId: string, clientName: string, ignoredBy?: string): void {
    try {
      const ignored = this.getIgnoredBreaches();
      
      // Remove any existing entry for this client
      const filtered = ignored.filter(item => item.clientId !== clientId);
      
      // Add new entry
      filtered.push({
        clientId,
        clientName,
        ignoredAt: new Date().toISOString(),
        ignoredBy
      });
      
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filtered));
      
      // Dispatch event for UI updates
      window.dispatchEvent(new CustomEvent('breach-ignore-updated', {
        detail: { clientId, ignored: true }
      }));
    } catch (error) {
      console.error('Error marking breach as ignored:', error);
    }
  }
  
  /**
   * Remove ignored status for a client
   */
  removeIgnored(clientId: string): void {
    try {
      const ignored = this.getIgnoredBreaches();
      const filtered = ignored.filter(item => item.clientId !== clientId);
      
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filtered));
      
      // Dispatch event for UI updates
      window.dispatchEvent(new CustomEvent('breach-ignore-updated', {
        detail: { clientId, ignored: false }
      }));
    } catch (error) {
      console.error('Error removing ignored status:', error);
    }
  }
  
  /**
   * Toggle ignored status for a client
   */
  toggleIgnored(clientId: string, clientName: string, ignoredBy?: string): boolean {
    if (this.isBreachIgnored(clientId)) {
      this.removeIgnored(clientId);
      return false;
    } else {
      this.markAsIgnored(clientId, clientName, ignoredBy);
      return true;
    }
  }
  
  /**
   * Clear all ignored breaches
   */
  clearAll(): void {
    localStorage.removeItem(this.STORAGE_KEY);
    window.dispatchEvent(new CustomEvent('breach-ignore-updated', {
      detail: { cleared: true }
    }));
  }
  
  /**
   * Get count of ignored breaches
   */
  getIgnoredCount(): number {
    return this.getIgnoredBreaches().length;
  }
  
  /**
   * Export ignored breaches data (for debugging or backup)
   */
  exportData(): string {
    return JSON.stringify(this.getIgnoredBreaches(), null, 2);
  }
  
  /**
   * Import ignored breaches data (for restore)
   */
  importData(jsonData: string): boolean {
    try {
      const data = JSON.parse(jsonData) as IgnoredBreachData[];
      if (Array.isArray(data)) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data));
        window.dispatchEvent(new CustomEvent('breach-ignore-updated', {
          detail: { imported: true }
        }));
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error importing breach ignore data:', error);
      return false;
    }
  }
}

export const breachIgnoreService = new BreachIgnoreService();

// Add debug utilities in development
if (process.env.NODE_ENV === 'development') {
  (window as any).breachIgnoreDebug = {
    list: () => {
      const ignored = breachIgnoreService.getIgnoredBreaches();
      console.table(ignored);
      return ignored;
    },
    
    check: (clientId: string) => {
      const isIgnored = breachIgnoreService.isBreachIgnored(clientId);
      console.log(`Client ${clientId}: ${isIgnored ? '🔕 Ignored' : '🔔 Active'}`);
      return isIgnored;
    },
    
    clear: () => {
      if (window.confirm('Clear all ignored breach statuses?')) {
        breachIgnoreService.clearAll();
        console.log('✅ All ignored statuses cleared');
      }
    },
    
    export: () => {
      const data = breachIgnoreService.exportData();
      console.log('📦 Ignored breaches data:');
      console.log(data);
      return data;
    }
  };
  
  console.log('🔕 Breach Ignore Debug Tools Available:');
  console.log('   breachIgnoreDebug.list() - List all ignored clients');
  console.log('   breachIgnoreDebug.check(clientId) - Check specific client');
  console.log('   breachIgnoreDebug.clear() - Clear all ignored statuses');
  console.log('   breachIgnoreDebug.export() - Export data as JSON');
}