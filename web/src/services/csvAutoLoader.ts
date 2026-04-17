import { ClientData } from '../types';
import { DataProcessor } from './dataProcessor';
import { navigationService } from './navigationService';

/**
 * CSV loader for the demo.
 *
 * In production this service polls an S3-backed backend (`/api/csv/latest`)
 * with Frontegg bearer auth and downloads the most recent CS analysis CSV.
 *
 * For the demo we try two sources in order:
 *   1. The mock FastAPI backend at REACT_APP_BACKEND_URL (default http://localhost:8080).
 *   2. The static file shipped inside the React bundle at `/demo_data.csv`.
 *
 * (2) means the app still works if the mock backend isn't running — you get
 * the full dashboard experience from `npm start` alone.
 */

interface CSVMetadata {
  filename: string;
  lastModified: string;
  size: number;
}

class CSVAutoLoader {
  private lastLoadedTimestamp: string | null = null;
  private pollingTimer: NodeJS.Timeout | null = null;

  private getBackendUrl(): string {
    return process.env.REACT_APP_BACKEND_URL || 'http://localhost:8080';
  }

  isAutoLoadEnabled(): boolean {
    const preferences = navigationService.getPreferences();
    return preferences.autoLoadCSV !== false;
  }

  getLastLoadedTimestamp(): string | null {
    return this.lastLoadedTimestamp;
  }

  private async parseCsvText(csvText: string, filename: string): Promise<ClientData[]> {
    const blob = new Blob([csvText], { type: 'text/csv' });
    const file = new File([blob], filename, { type: 'text/csv' });
    return DataProcessor.parseCSV(file);
  }

  private async loadFromBackend(): Promise<{ data: ClientData[]; metadata: CSVMetadata } | null> {
    try {
      const metaRes = await fetch(`${this.getBackendUrl()}/api/csv/latest`, {
        headers: { Authorization: 'Bearer demo-access-token' },
      });
      if (!metaRes.ok) return null;
      const metadata: CSVMetadata = await metaRes.json();

      const dlRes = await fetch(`${this.getBackendUrl()}/api/csv/download`, {
        headers: { Authorization: 'Bearer demo-access-token' },
      });
      if (!dlRes.ok) return null;
      const csvText = await dlRes.text();

      const data = await this.parseCsvText(csvText, metadata.filename);
      this.lastLoadedTimestamp = metadata.lastModified;
      return { data, metadata };
    } catch {
      return null;
    }
  }

  private async loadFromStatic(): Promise<{ data: ClientData[]; metadata: CSVMetadata } | null> {
    try {
      const res = await fetch('/demo_data.csv');
      if (!res.ok) return null;
      const csvText = await res.text();
      const data = await this.parseCsvText(csvText, 'demo_data.csv');
      const metadata: CSVMetadata = {
        filename: 'demo_data.csv',
        lastModified: new Date().toISOString(),
        size: csvText.length,
      };
      this.lastLoadedTimestamp = metadata.lastModified;
      return { data, metadata };
    } catch (err) {
      console.error('[CSVAutoLoader] Static CSV fallback failed:', err);
      return null;
    }
  }

  async loadLatestCSV(_token?: string): Promise<{ data: ClientData[]; metadata: CSVMetadata } | null> {
    if (!this.isAutoLoadEnabled()) return null;
    const fromBackend = await this.loadFromBackend();
    if (fromBackend) return fromBackend;
    return this.loadFromStatic();
  }

  async checkCSVAvailability(_token?: string): Promise<CSVMetadata | null> {
    const result = await this.loadLatestCSV();
    return result?.metadata ?? null;
  }

  async checkForUpdates(_token?: string): Promise<boolean> {
    return false; // Demo CSV is static.
  }

  startPolling(_onUpdate: (data: ClientData[]) => void, _getToken: () => string | null) {
    this.stopPolling();
  }

  stopPolling() {
    if (this.pollingTimer) {
      clearInterval(this.pollingTimer);
      this.pollingTimer = null;
    }
  }
}

export const csvAutoLoader = new CSVAutoLoader();
