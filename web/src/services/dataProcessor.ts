import Papa from 'papaparse';
import { ClientData, DashboardData, Summary, Distribution, MetricBreach } from '../types';
import { breachSnoozeService } from './breachSnoozeService';

export class DataProcessor {
  static async parseCSV(file: File): Promise<ClientData[]> {
    return new Promise((resolve, reject) => {
      Papa.parse(file, {
        header: true,
        complete: (results) => {
          // Parse MAU_TREND column if it exists
          const processedData = (results.data as ClientData[]).map(row => {
            const mauTrend = row.MAU_TREND as any;
            if (mauTrend && typeof mauTrend === 'string' && mauTrend.trim()) {
              try {
                // Parse the JSON string to get the trend data
                row.MAU_TREND = JSON.parse(mauTrend);
              } catch (e) {
                console.warn('Failed to parse MAU_TREND for row:', row.Name, e);
                row.MAU_TREND = null;
              }
            } else {
              row.MAU_TREND = null;
            }
            return row;
          });
          resolve(processedData);
        },
        error: (error) => {
          reject(error);
        }
      });
    });
  }

  static processData(data: ClientData[]): DashboardData {
    const uniqueClients = new Set(data.map(row => row.Name));
    const uniqueClientCount = uniqueClients.size;
    
    // Group by client name to handle multiple rows per client
    const clientGroups = data.reduce((acc, row) => {
      if (!acc[row.Name]) {
        acc[row.Name] = [];
      }
      acc[row.Name].push(row);
      return acc;
    }, {} as { [key: string]: ClientData[] });
    
    // Calculate breaching clients (excluding snoozed ones)
    let breachingClients = 0;
    let snoozedBreachingClients = 0;
    Object.values(clientGroups).forEach(clientRows => {
      // Get HubSpot ID from the first row
      const hubspotId = clientRows[0]?.HubSpotID || '';
      const isSnoozed = hubspotId ? breachSnoozeService.isBreachSnoozed(hubspotId) : false;
      
      // Check multiple ways breach might be indicated
      const hasAnyBreach = clientRows.some(row => {
        // Check Breach column (might be 1, "1", true, "true", "Yes", etc.)
        const breachValue = row.Breach as any;
        if (breachValue == 1 || breachValue == '1' || 
            breachValue === true || breachValue === 'true' || 
            breachValue === 'Yes' || breachValue === 'yes' ||
            breachValue === 'TRUE' || breachValue === 'True') {
          return true;
        }
        
        // Alternative: Check if any _DIFF column indicates breach
        return Object.keys(row).some(key => {
          if (key.endsWith('_DIFF')) {
            const diffValue = parseFloat(row[key] as string);
            const region = row['Region'] as string;
            
            // MAU/MAT breach logic depends on data source (region-based)
            if (key === 'MAU_DIFF' || key === 'MAT_DIFF') {
              // US/EU use Snowflake (PAID - USE): negative means breach
              // AU/CA/UK use database (USE - PAID): positive means breach
              if (region === 'US' || region === 'EU') {
                return !isNaN(diffValue) && diffValue < 0;
              } else {
                // AU/CA/UK and other regions
                return !isNaN(diffValue) && diffValue > 0;
              }
            } else {
              // For other metrics, positive means breach (using something not paid for)
              return !isNaN(diffValue) && diffValue > 0;
            }
          }
          return false;
        });
      });
      
      if (hasAnyBreach) {
        if (isSnoozed) {
          snoozedBreachingClients++;
        } else {
          breachingClients++;
        }
      }
    });
    
    // Get first row per client for metadata
    const clientFirstRows = Object.values(clientGroups).map(rows => rows[0]);
    
    // Calculate distributions
    const regionalDistribution = this.calculateDistribution(clientFirstRows, 'Region');
    const planDistribution = this.calculateDistribution(clientFirstRows, 'Plan');
    const industryDistribution = this.calculateDistribution(clientFirstRows, 'Industry');
    const csmDistribution = this.calculateDistribution(clientFirstRows, 'CSM');
    
    // Debug logging
    console.log('Client first rows sample:', clientFirstRows.slice(0, 3));
    console.log('Industry distribution:', industryDistribution);
    console.log('CSM distribution:', csmDistribution);
    console.log('Breaching clients:', breachingClients, 'out of', uniqueClientCount);
    
    // Calculate total ARR
    const totalARR = clientFirstRows.reduce((sum, row) => {
      const arrStr = row.ARR?.toString() || '0';
      const cleanedARR = arrStr.replace(/[$,]/g, '');
      const arrValue = parseFloat(cleanedARR) || 0;
      return sum + arrValue;
    }, 0);
    
    // Calculate breach by metric
    const breachByMetric = this.calculateBreachByMetric(data, uniqueClientCount);
    
    // Get top overages
    const topOverages = Object.entries(breachByMetric)
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 10);
    
    const summary: Summary = {
      total_clients: uniqueClientCount,
      breaching_clients: breachingClients,
      breach_percentage: uniqueClientCount > 0 
        ? Math.round((breachingClients / uniqueClientCount) * 100 * 10) / 10 
        : 0,
      total_arr: totalARR,
      total_rows: data.length
    };
    
    return {
      summary,
      regional_distribution: regionalDistribution,
      plan_distribution: planDistribution,
      industry_distribution: industryDistribution,
      csm_distribution: csmDistribution,
      breach_by_metric: breachByMetric,
      top_overages: topOverages,
      raw_data: data
    };
  }
  
  private static calculateDistribution(data: ClientData[], field: string): Distribution {
    return data.reduce((acc, row) => {
      const value = row[field];
      // Only count non-empty values
      if (value && value !== '' && value !== 'Unknown') {
        const key = String(value).trim();
        if (key) {
          acc[key] = (acc[key] || 0) + 1;
        }
      }
      return acc;
    }, {} as Distribution);
  }
  
  private static calculateBreachByMetric(
    data: ClientData[], 
    uniqueClientCount: number
  ): { [key: string]: MetricBreach } {
    const breachByMetric: { [key: string]: MetricBreach } = {};
    const metricColumns = Object.keys(data[0] || {}).filter(col => col.endsWith('_DIFF'));
    
    // Track unique clients breaching each metric
    const clientBreachesByMetric: { [metric: string]: Set<string> } = {};
    
    data.forEach(row => {
      // Check if this client's breaches are snoozed
      const hubspotId = row.HubSpotID || '';
      const isSnoozed = hubspotId ? breachSnoozeService.isBreachSnoozed(hubspotId) : false;
      
      // Skip counting breaches for snoozed clients
      if (isSnoozed) return;
      
      metricColumns.forEach(metric => {
        const metricName = metric.replace('_DIFF', '');
        const diffValue = parseFloat(row[metric] as string) || 0;
        const region = row['Region'] as string;
        
        // Breach logic depends on metric type and data source
        let isBreach = false;
        if (metric === 'MAU_DIFF' || metric === 'MAT_DIFF') {
          // MAU/MAT: data source depends on region
          if (region === 'US' || region === 'EU') {
            // Snowflake (PAID - USE): negative means breach
            isBreach = diffValue < 0;
          } else {
            // Database (USE - PAID): positive means breach
            isBreach = diffValue > 0;
          }
        } else {
          // Other metrics: positive means breach
          isBreach = diffValue > 0;
        }
        
        if (isBreach) {
          if (!clientBreachesByMetric[metricName]) {
            clientBreachesByMetric[metricName] = new Set();
          }
          clientBreachesByMetric[metricName].add(row.Name);
        }
      });
    });
    
    // Convert to breach count and percentage
    Object.entries(clientBreachesByMetric).forEach(([metric, clientSet]) => {
      const count = clientSet.size;
      if (count > 0) {
        breachByMetric[metric] = {
          count,
          percentage: Math.round((count / uniqueClientCount) * 100 * 10) / 10
        };
      }
    });
    
    return breachByMetric;
  }
  
  static filterByCSM(data: ClientData[], csmName: string): ClientData[] {
    return data.filter(row => row.CSM === csmName);
  }
  
  static getUniqueCSMs(data: ClientData[]): string[] {
    const csms = new Set(data.map(row => row.CSM).filter(Boolean));
    return Array.from(csms).sort();
  }
  
  static calculateHealthScore(client: ClientData): number {
    let score = 100;
    
    // Breach status (40 points)
    const breachValue = client.Breach as any;
    const hasBreach = breachValue == 1 || breachValue == '1' || 
                      breachValue === true || breachValue === 'true' || 
                      breachValue === 'Yes' || breachValue === 'yes' ||
                      breachValue === 'TRUE' || breachValue === 'True';
    
    const region = (client['Region'] || '') as string;
    
    if (hasBreach) {
      const breachCount = Object.keys(client)
        .filter(key => key.endsWith('_DIFF'))
        .filter(key => {
          const diffValue = parseFloat(client[key] as string) || 0;
          // MAU/MAT breach logic depends on data source (region-based)
          if (key === 'MAU_DIFF' || key === 'MAT_DIFF') {
            if (region === 'US' || region === 'EU') {
              // Snowflake: negative means breach
              return diffValue < 0;
            } else {
              // Database: positive means breach
              return diffValue > 0;
            }
          } else {
            // Other metrics: positive means breach
            return diffValue > 0;
          }
        })
        .length;
      score -= Math.min(40, breachCount * 5);
    } else {
      // Check _DIFF columns even if Breach column says no
      const breachCount = Object.keys(client)
        .filter(key => key.endsWith('_DIFF'))
        .filter(key => {
          const diffValue = parseFloat(client[key] as string) || 0;
          // MAU/MAT breach logic depends on data source (region-based)
          if (key === 'MAU_DIFF' || key === 'MAT_DIFF') {
            if (region === 'US' || region === 'EU') {
              // Snowflake: negative means breach
              return diffValue < 0;
            } else {
              // Database: positive means breach
              return diffValue > 0;
            }
          } else {
            // Other metrics: positive means breach
            return diffValue > 0;
          }
        })
        .length;
      if (breachCount > 0) {
        score -= Math.min(40, breachCount * 5);
      }
    }
    
    // Usage vs Contract (20 points)
    const mauPaid = parseFloat(client['MAU_PAID'] as string) || 0;
    const mauUsed = parseFloat(client['MAU_USE'] as string) || 0;
    if (mauPaid > 0) {
      const usageRatio = mauUsed / mauPaid;
      if (usageRatio < 0.5) {
        score -= 20;
      } else if (usageRatio < 0.7) {
        score -= 10;
      }
    }
    
    // Company Status (20 points)
    const status = (client['Company Status'] || '').toLowerCase();
    if (status.includes('churned') || status.includes('blocked')) {
      score -= 20;
    } else if (status.includes('demo') || status.includes('nurture')) {
      score -= 10;
    } else if (status.includes('onboarding')) {
      score -= 5;
    }
    
    return Math.max(0, score);
  }
}