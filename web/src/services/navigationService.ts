/**
 * Navigation persistence and preferences service
 * Manages user navigation state and preferences using localStorage
 */

export interface UserPreferences {
  defaultPage: 'dashboard' | 'clients' | 'csm' | 'last-visited';
  defaultCSMTab: 'tasks' | 'quarterly' | 'list' | 'calendar' | 'onboarding';
  autoLoadCSV: boolean;
  refreshInterval: number; // in seconds, 0 = disabled
}

const STORAGE_KEYS = {
  LAST_ROUTE: 'cs_agent_last_route',
  LAST_ROUTE_STATE: 'cs_agent_last_route_state',
  USER_PREFERENCES: 'cs_agent_user_preferences',
  LAST_CSM_TAB: 'cs_agent_last_csm_tab'
};

const DEFAULT_PREFERENCES: UserPreferences = {
  defaultPage: 'dashboard',
  defaultCSMTab: 'tasks',
  autoLoadCSV: true,
  refreshInterval: 0  // Default to 0 (disabled)
};

class NavigationService {
  /**
   * Save the current route to localStorage
   */
  saveCurrentRoute(path: string, state?: any): void {
    try {
      localStorage.setItem(STORAGE_KEYS.LAST_ROUTE, path);
      if (state) {
        localStorage.setItem(STORAGE_KEYS.LAST_ROUTE_STATE, JSON.stringify(state));
      }
    } catch (error) {
      console.error('Failed to save current route:', error);
    }
  }

  /**
   * Get the last visited route
   */
  getLastRoute(): { path: string; state?: any } | null {
    try {
      const path = localStorage.getItem(STORAGE_KEYS.LAST_ROUTE);
      if (!path) return null;

      const stateStr = localStorage.getItem(STORAGE_KEYS.LAST_ROUTE_STATE);
      const state = stateStr ? JSON.parse(stateStr) : undefined;

      return { path, state };
    } catch (error) {
      console.error('Failed to get last route:', error);
      return null;
    }
  }

  /**
   * Clear the saved route (useful on logout)
   */
  clearSavedRoute(): void {
    localStorage.removeItem(STORAGE_KEYS.LAST_ROUTE);
    localStorage.removeItem(STORAGE_KEYS.LAST_ROUTE_STATE);
  }

  /**
   * Save user preferences
   */
  savePreferences(preferences: Partial<UserPreferences>): void {
    try {
      const current = this.getPreferences();
      const updated = { ...current, ...preferences };
      localStorage.setItem(STORAGE_KEYS.USER_PREFERENCES, JSON.stringify(updated));
    } catch (error) {
      console.error('Failed to save preferences:', error);
    }
  }

  /**
   * Get user preferences
   */
  getPreferences(): UserPreferences {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.USER_PREFERENCES);
      if (stored) {
        return { ...DEFAULT_PREFERENCES, ...JSON.parse(stored) };
      }
    } catch (error) {
      console.error('Failed to get preferences:', error);
    }
    return DEFAULT_PREFERENCES;
  }

  /**
   * Get the initial route based on preferences
   */
  getInitialRoute(): string {
    const preferences = this.getPreferences();
    
    if (preferences.defaultPage === 'last-visited') {
      const lastRoute = this.getLastRoute();
      if (lastRoute) {
        return lastRoute.path;
      }
    }

    // Map preference to actual route
    switch (preferences.defaultPage) {
      case 'clients':
        return '/clients';
      case 'csm':
        return '/csm';
      case 'dashboard':
      default:
        return '/';
    }
  }

  /**
   * Save the last active tab in CSM view
   */
  saveCSMTab(tab: string): void {
    try {
      localStorage.setItem(STORAGE_KEYS.LAST_CSM_TAB, tab);
    } catch (error) {
      console.error('Failed to save CSM tab:', error);
    }
  }

  /**
   * Get the last active tab in CSM view
   */
  getCSMTab(): string | null {
    try {
      const preferences = this.getPreferences();
      const lastTab = localStorage.getItem(STORAGE_KEYS.LAST_CSM_TAB);
      return lastTab || preferences.defaultCSMTab;
    } catch (error) {
      console.error('Failed to get CSM tab:', error);
      return null;
    }
  }

  /**
   * Check if should use last visited route
   */
  shouldRestoreLastRoute(): boolean {
    const preferences = this.getPreferences();
    return preferences.defaultPage === 'last-visited';
  }

  /**
   * Reset all preferences to defaults
   */
  resetPreferences(): void {
    localStorage.removeItem(STORAGE_KEYS.USER_PREFERENCES);
    localStorage.removeItem(STORAGE_KEYS.LAST_CSM_TAB);
  }
}

export const navigationService = new NavigationService();

// Debug helper for development
if (process.env.NODE_ENV === 'development') {
  (window as any).navigationDebug = {
    getPreferences: () => navigationService.getPreferences(),
    getLastRoute: () => navigationService.getLastRoute(),
    resetAll: () => {
      navigationService.clearSavedRoute();
      navigationService.resetPreferences();
      console.log('Navigation data cleared');
    }
  };
}