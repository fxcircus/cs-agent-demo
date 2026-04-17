import React, { useState, useMemo, useEffect } from 'react';
import { ClientData, ClientMetric } from '../../types';
import { DataProcessor } from '../../services/dataProcessor';
import { ContactsModal } from '../ContactsModal/ContactsModal';
import { NotesTab } from '../NotesTab/NotesTab';
import { BreachStatus } from '../BreachStatus/BreachStatus';
import { MAUTrend } from '../MAUTrend';
import MATTrend from '../MATTrend/MATTrend';
import { hubspotService } from '../../services/hubspotService';
import { breachSnoozeService } from '../../services/breachSnoozeService';
import './ClientView.css';

interface ClientViewProps {
  data: ClientData[];
  industryFilter?: string | null;
  regionFilter?: string | null;
  planFilter?: string | null;
  breachingMetricFilter?: string | null;
  onClearIndustryFilter?: () => void;
  onClearRegionFilter?: () => void;
  onClearPlanFilter?: () => void;
  onClearAllFilters?: () => void;
  userName?: string;
  userEmail?: string;
}

export const ClientView: React.FC<ClientViewProps> = ({ 
  data, 
  industryFilter, 
  regionFilter,
  planFilter,
  breachingMetricFilter,
  onClearIndustryFilter, 
  onClearRegionFilter,
  onClearPlanFilter,
  onClearAllFilters,
  userName,
  userEmail
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClient, setSelectedClient] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedMAU, setExpandedMAU] = useState(false);
  const [expandedMAT, setExpandedMAT] = useState(false);
  const [selectedEnvironments, setSelectedEnvironments] = useState<string[]>(['all']);
  const [showFilters, setShowFilters] = useState(false);
  const [showContactsModal, setShowContactsModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'usage' | 'notes'>('usage');
  const [localFilters, setLocalFilters] = useState({
    industry: industryFilter || '',
    region: regionFilter || '',
    plan: planFilter || '',
    csm: '',
    breachingMetric: breachingMetricFilter || '',
    hasTasks: false,
    usageMetrics: [] as string[]
  });
  const [clientTasks, setClientTasks] = useState<{ [companyId: string]: any[] }>({});
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);
  const [breachSnoozeUpdate, setBreachSnoozeUpdate] = useState(0); // Force re-render when breach status changes
  const [showUsageMetricsDropdown, setShowUsageMetricsDropdown] = useState(false);
  const itemsPerPage = 20;
  
  // Define all available usage metrics
  const availableUsageMetrics = [
    'SSO',
    'Applications',
    'Custom login UI',
    'Sub organizations',
    'Plan catalog',
    'Entitlements',
    'Feature flags',
    'Custom roles',
    'Breached password',
    'Force relogin',
    'Concurrent sessions',
    'Bot detection',
    'Brute force',
    'Suspicious IPs',
    'IP Domain Restrictions',
    'Device fingerprint',
    'Impossible travel',
    'Stale user',
    'Email verification',
    'Tenant session policies',
    'Invite links',
    'Groups',
    'User federation'
  ];

  // Define the desired order for metrics display
  const metricDisplayOrder = [
    'MAU',
    'MAT',
    'SSO',
    'Applications',
    'Custom_login_UI',
    'Sub_organizations',
    'Plan_catalog',
    'Entitlements',
    'Feature_flags',
    'Custom_roles',
    'Breached_password',
    'Force_relogin',
    'Concurrent_sessions',
    'Bot_detection',
    'Brute_force',
    'Suspicious_IPs',
    'IP_Domain_Restrictions',
    'Device_fingerprint',
    'Impossible_travel',
    'Stale_user',
    'Email_verification',
    'Tenant_session_policies',
    'Invite_links',
    'Groups',
    'User_federation',
    // Additional metrics not in the requested order (will appear at the end)
    'SCIM',
    'MFA',
    'Seats',
    'Whitelabel'
  ];
  
  // Helper function to aggregate MAU trend data from multiple environments
  const aggregateMAUTrendData = (rows: ClientData[]): any[] => {
    const trendDataByMonth: { [month: string]: number } = {};
    
    rows.forEach(row => {
      if (row.MAU_TREND) {
        let trendData: any[] = [];
        if (typeof row.MAU_TREND === 'string') {
          try {
            trendData = JSON.parse(row.MAU_TREND);
          } catch (e) {
            console.error('Failed to parse MAU_TREND:', e);
          }
        } else if (Array.isArray(row.MAU_TREND)) {
          trendData = row.MAU_TREND;
        }
        
        trendData.forEach(point => {
          if (!trendDataByMonth[point.month]) {
            trendDataByMonth[point.month] = 0;
          }
          trendDataByMonth[point.month] += point.mau || 0;
        });
      }
    });
    
    // Convert back to array and sort by month
    return Object.entries(trendDataByMonth)
      .map(([month, mau]) => ({ month, mau }))
      .sort((a, b) => a.month.localeCompare(b.month));
  };
  
  // Helper function to aggregate MAT trend data from multiple environments
  const aggregateMATTrendData = (rows: ClientData[]): any[] => {
    const trendDataByMonth: { [month: string]: number } = {};
    
    rows.forEach(row => {
      if (row.MAT_TREND) {
        let trendData: any[] = [];
        if (typeof row.MAT_TREND === 'string') {
          try {
            trendData = JSON.parse(row.MAT_TREND);
          } catch (e) {
            console.error('Failed to parse MAT_TREND:', e);
          }
        } else if (Array.isArray(row.MAT_TREND)) {
          trendData = row.MAT_TREND;
        }
        
        trendData.forEach(point => {
          if (!trendDataByMonth[point.month]) {
            trendDataByMonth[point.month] = 0;
          }
          trendDataByMonth[point.month] += point.mat || 0;
        });
      }
    });
    
    // Convert back to array and sort by month
    return Object.entries(trendDataByMonth)
      .map(([month, mat]) => ({ month, mat }))
      .sort((a, b) => a.month.localeCompare(b.month));
  };
  
  // Function to sort metrics according to the defined order
  const sortMetricsByDefinedOrder = (metrics: ClientMetric[]) => {
    return metrics.sort((a, b) => {
      // Normalize metric names for comparison (replace spaces with underscores)
      const aName = a.name.replace(/ /g, '_');
      const bName = b.name.replace(/ /g, '_');
      
      const aIndex = metricDisplayOrder.indexOf(aName);
      const bIndex = metricDisplayOrder.indexOf(bName);
      
      // If both are in the order list, sort by their position
      if (aIndex !== -1 && bIndex !== -1) {
        return aIndex - bIndex;
      }
      // If only a is in the list, it comes first
      if (aIndex !== -1) return -1;
      // If only b is in the list, it comes first
      if (bIndex !== -1) return 1;
      // If neither is in the list, maintain original order
      return 0;
    });
  };
  
  // Reset selected environments when client changes
  React.useEffect(() => {
    setSelectedEnvironments(['all']);
  }, [selectedClient]);
  
  // Close dropdown when clicking outside
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.usage-metrics-filter')) {
        setShowUsageMetricsDropdown(false);
      }
    };
    
    if (showUsageMetricsDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
  }, [showUsageMetricsDropdown]);

  // Update local filters when props change
  React.useEffect(() => {
    setLocalFilters(prev => ({
      ...prev,
      industry: industryFilter || '',
      region: regionFilter || '',
      plan: planFilter || '',
      breachingMetric: breachingMetricFilter || '',
      usageMetrics: prev.usageMetrics
    }));
  }, [industryFilter, regionFilter, planFilter, breachingMetricFilter]);
  
  // Listen for breach snooze updates to refresh the client list
  React.useEffect(() => {
    const handleBreachSnoozeUpdate = () => {
      setBreachSnoozeUpdate(prev => prev + 1); // Force re-render
    };
    
    window.addEventListener('breach-snooze-updated', handleBreachSnoozeUpdate);
    window.addEventListener('breach-snooze-expired', handleBreachSnoozeUpdate);
    return () => {
      window.removeEventListener('breach-snooze-updated', handleBreachSnoozeUpdate);
      window.removeEventListener('breach-snooze-expired', handleBreachSnoozeUpdate);
    };
  }, []);
  
  // Fetch tasks when component mounts or when filter is enabled
  useEffect(() => {
    if (localFilters.hasTasks && hubspotService.isConnected() && Object.keys(clientTasks).length === 0) {
      fetchTasks();
    }
  }, [localFilters.hasTasks, clientTasks]);
  
  const fetchTasks = async () => {
    setIsLoadingTasks(true);
    try {
      const tasks = await hubspotService.getTasksForAllCompanies();
      setClientTasks(tasks);
    } catch (error) {
      console.error('Failed to fetch tasks:', error);
    } finally {
      setIsLoadingTasks(false);
    }
  };

  // Group data by client
  const clientGroups = useMemo(() => {
    const groups: { [key: string]: ClientData[] } = {};
    data.forEach(row => {
      if (!groups[row.Name]) {
        groups[row.Name] = [];
      }
      groups[row.Name].push(row);
    });
    return groups;
  }, [data]);

  // Get unique filter options
  const filterOptions = useMemo(() => {
    const industries = new Set<string>();
    const regions = new Set<string>();
    const plans = new Set<string>();
    const csms = new Set<string>();
    const breachingMetrics = new Set<string>();

    data.forEach(row => {
      if (row.Industry) industries.add(row.Industry);
      if (row.Region) regions.add(row.Region);
      if (row.Plan) plans.add(row.Plan);
      if (row.CSM) csms.add(row.CSM);
      
      // Check for breaching metrics
      Object.keys(row).forEach(key => {
        if (key.endsWith('_DIFF')) {
          const diffValue = parseFloat(row[key] as string);
          const region = row.Region as string;
          
          let isBreach = false;
          if (key === 'MAU_DIFF' || key === 'MAT_DIFF') {
            // MAU/MAT breach logic depends on data source (region-based)
            if (region === 'US' || region === 'EU') {
              // Snowflake: negative means breach
              isBreach = !isNaN(diffValue) && diffValue < 0;
            } else {
              // Database: positive means breach
              isBreach = !isNaN(diffValue) && diffValue > 0;
            }
          } else {
            // Other metrics: positive means breach
            isBreach = !isNaN(diffValue) && diffValue > 0;
          }
          
          if (isBreach) {
            const metricName = key.replace('_DIFF', '').replace(/_/g, ' ');
            breachingMetrics.add(metricName);
          }
        }
      });
    });

    return {
      industries: Array.from(industries).sort(),
      regions: Array.from(regions).sort(),
      plans: Array.from(plans).sort(),
      csms: Array.from(csms).sort(),
      breachingMetrics: Array.from(breachingMetrics).sort()
    };
  }, [data]);

  // Get unique clients for list view
  const clients = useMemo(() => {
    return Object.entries(clientGroups).map(([name, rows]) => {
      const firstRow = rows[0];
      const hubspotId = firstRow.HubSpotID || '';
      
      // Check multiple ways breach might be indicated
      const hasActualBreach = rows.some(r => {
        const breachValue = r.Breach as any;
        if (breachValue === 1 || breachValue === '1' || 
            breachValue === true || breachValue === 'true' || 
            breachValue === 'Yes' || breachValue === 'yes' ||
            breachValue === 'TRUE' || breachValue === 'True') {
          return true;
        }
        // Check if any _DIFF column indicates breach
        return Object.keys(r).some(key => {
          if (key.endsWith('_DIFF')) {
            const diffValue = parseFloat(r[key] as string);
            const region = r.Region as string;
            
            // MAU/MAT breach logic depends on data source (region-based)
            if (key === 'MAU_DIFF' || key === 'MAT_DIFF') {
              if (region === 'US' || region === 'EU') {
                // Snowflake: negative means breach
                return !isNaN(diffValue) && diffValue < 0;
              } else {
                // Database: positive means breach
                return !isNaN(diffValue) && diffValue > 0;
              }
            } else {
              // Other metrics: positive means breach
              return !isNaN(diffValue) && diffValue > 0;
            }
          }
          return false;
        });
      });
      
      // Check if breach is snoozed - use HubSpot ID to ensure correct client tracking
      const isBreachSnoozed = hubspotId ? breachSnoozeService.isBreachSnoozed(hubspotId) : false;
      
      const healthScore = DataProcessor.calculateHealthScore(firstRow);
      
      return {
        name,
        csm: firstRow.CSM,
        region: firstRow.Region,
        plan: firstRow.Plan,
        industry: firstRow.Industry,
        arr: firstRow.ARR,
        status: firstRow['Company Status'],
        breach: hasActualBreach,
        breachSnoozed: isBreachSnoozed,
        effectiveBreach: hasActualBreach && !isBreachSnoozed, // For filtering
        healthScore,
        environmentCount: rows.length,
        vendorIds: rows.map(r => r.vendorId).filter(Boolean),
        accountTenantIds: rows.map(r => r.accountTenantId).filter(Boolean),
        hubspotId
      };
    });
  }, [clientGroups]); // Re-compute when client groups change

  // Filter clients based on search and filters
  const filteredClients = useMemo(() => {
    let filtered = clients;
    
    // Apply local filters
    if (localFilters.industry) {
      filtered = filtered.filter(client => client.industry === localFilters.industry);
    }
    
    if (localFilters.region) {
      filtered = filtered.filter(client => client.region === localFilters.region);
    }
    
    if (localFilters.plan) {
      filtered = filtered.filter(client => client.plan === localFilters.plan);
    }
    
    if (localFilters.csm) {
      filtered = filtered.filter(client => client.csm === localFilters.csm);
    }
    
    if (localFilters.breachingMetric) {
      // Filter to only show clients that breach the selected metric
      const metricKey = localFilters.breachingMetric.replace(/ /g, '_') + '_DIFF';
      filtered = filtered.filter(client => {
        // Check if this client has the breaching metric
        const clientData = clientGroups[client.name];
        return clientData.some(row => {
          const diffValue = parseFloat(row[metricKey] as string);
          const region = row.Region as string;
          
          // MAU/MAT breach logic depends on data source (region-based)
          if (metricKey === 'MAU_DIFF' || metricKey === 'MAT_DIFF') {
            if (region === 'US' || region === 'EU') {
              // Snowflake: negative means breach
              return !isNaN(diffValue) && diffValue < 0;
            } else {
              // Database: positive means breach
              return !isNaN(diffValue) && diffValue > 0;
            }
          } else {
            // Other metrics: positive means breach
            return !isNaN(diffValue) && diffValue > 0;
          }
        });
      });
    }
    
    if (localFilters.hasTasks) {
      // Filter to only show clients that have tasks
      filtered = filtered.filter(client => {
        const clientData = clientGroups[client.name]?.[0];
        const hubspotId = clientData?.HubSpotID;
        return hubspotId && clientTasks[hubspotId] && clientTasks[hubspotId].length > 0;
      });
    }
    
    // Filter by usage metrics (show clients using these metrics)
    if (localFilters.usageMetrics && localFilters.usageMetrics.length > 0) {
      filtered = filtered.filter(client => {
        const clientData = clientGroups[client.name];
        // Check if this client uses ANY of the selected metrics
        return localFilters.usageMetrics.some(metric => {
          const metricKey = metric.replace(/ /g, '_') + '_USE';
          // Check across all environments for this client
          return clientData.some(row => {
            const useValue = parseFloat(row[metricKey] as string);
            // Special case: Applications needs to be > 1 (one app is the default), all others > 0
            const threshold = metric === 'Applications' ? 1 : 0;
            return !isNaN(useValue) && useValue > threshold;
          });
        });
      });
    }
    
    // Apply search term filter
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(client => 
        client.name.toLowerCase().includes(term) ||
        client.csm?.toLowerCase().includes(term) ||
        client.region?.toLowerCase().includes(term) ||
        client.plan?.toLowerCase().includes(term) ||
        client.vendorIds?.some(id => id?.toLowerCase().includes(term)) ||
        client.accountTenantIds?.some(id => id?.toLowerCase().includes(term))
      );
    }
    
    return filtered;
  }, [clients, searchTerm, localFilters, clientTasks, clientGroups]);

  // Calculate the actual number of breaching rows when a breach metric filter is applied
  const breachingRowsCount = useMemo(() => {
    if (!localFilters.breachingMetric) {
      return 0;
    }
    
    const metricKey = localFilters.breachingMetric.replace(/ /g, '_') + '_DIFF';
    let count = 0;
    
    // Count actual breaching rows across all filtered clients
    filteredClients.forEach(client => {
      const clientData = clientGroups[client.name];
      clientData.forEach(row => {
        const diffValue = parseFloat(row[metricKey] as string);
        const region = row.Region as string;
        
        let isBreach = false;
        if (metricKey === 'MAU_DIFF' || metricKey === 'MAT_DIFF') {
          // MAU/MAT breach logic depends on data source (region-based)
          if (region === 'US' || region === 'EU') {
            // Snowflake: negative means breach
            isBreach = !isNaN(diffValue) && diffValue < 0;
          } else {
            // Database: positive means breach
            isBreach = !isNaN(diffValue) && diffValue > 0;
          }
        } else {
          // Other metrics: positive means breach
          isBreach = !isNaN(diffValue) && diffValue > 0;
        }
        
        if (isBreach) {
          count++;
        }
      });
    });
    
    return count;
  }, [filteredClients, localFilters.breachingMetric, clientGroups]);

  // Pagination
  const totalPages = Math.ceil(filteredClients.length / itemsPerPage);
  const paginatedClients = filteredClients.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Get selected client details
  const selectedClientData = useMemo(() => {
    if (!selectedClient || !clientGroups[selectedClient]) return null;
    
    const clientRows = clientGroups[selectedClient];
    const hasMultipleEnvironments = clientRows.length > 1;
    const firstRow = clientRows[0];
    const metricColumns = Object.keys(firstRow).filter(key => key.endsWith('_PAID'));
    
    // Get environments info with breach detection
    const environments = clientRows.map((row, idx) => {
      // Check if this specific environment has any breaches
      const hasBreaches = Object.keys(row).some(key => {
        if (key.endsWith('_DIFF')) {
          const diffValue = parseFloat(row[key] as string);
          const region = row.Region as string;
          
          // MAU/MAT breach logic depends on data source (region-based)
          if (key === 'MAU_DIFF' || key === 'MAT_DIFF') {
            if (region === 'US' || region === 'EU') {
              // Snowflake: negative means breach
              return !isNaN(diffValue) && diffValue < 0;
            } else {
              // Database: positive means breach
              return !isNaN(diffValue) && diffValue > 0;
            }
          } else {
            // Other metrics: positive means breach
            return !isNaN(diffValue) && diffValue > 0;
          }
        }
        return false;
      });
      
      // Count number of breaching metrics
      const breachCount = Object.keys(row).filter(key => {
        if (key.endsWith('_DIFF')) {
          const diffValue = parseFloat(row[key] as string);
          const region = row.Region as string;
          
          // MAU/MAT breach logic depends on data source (region-based)
          if (key === 'MAU_DIFF' || key === 'MAT_DIFF') {
            if (region === 'US' || region === 'EU') {
              // Snowflake: negative means breach
              return !isNaN(diffValue) && diffValue < 0;
            } else {
              // Database: positive means breach
              return !isNaN(diffValue) && diffValue > 0;
            }
          } else {
            // Other metrics: positive means breach
            return !isNaN(diffValue) && diffValue > 0;
          }
        }
        return false;
      }).length;
      
      return {
        id: `env-${idx}`,
        name: row.Environment || 'Production',
        region: row.Region,
        vendorId: row.vendorId,
        accountTenantId: row.accountTenantId,
        hasBreaches,
        breachCount
      };
    });
    
    // Calculate metrics based on selected environments
    let metrics: ClientMetric[] = [];
    
    // Determine which rows to aggregate
    let rowsToAggregate: ClientData[] = [];
    if (selectedEnvironments.includes('all') || selectedEnvironments.length === 0) {
      // If 'all' is selected or nothing is selected, use all rows
      rowsToAggregate = clientRows;
    } else {
      // Otherwise, use only the selected environment rows
      rowsToAggregate = clientRows.filter((row, idx) => 
        selectedEnvironments.includes(`env-${idx}`)
      );
    }
    
    if (rowsToAggregate.length > 1 && hasMultipleEnvironments) {
      // Aggregate metrics across selected environments
      metricColumns.forEach(paidCol => {
        const metricName = paidCol.replace('_PAID', '');
        const useCol = `${metricName}_USE`;
        
        // Contract value from first row (should be same across all)
        const paidValue = parseFloat(firstRow[paidCol] as string) || 0;
        
        // Special handling for MAU - use aggregated trend data if available
        let totalUsage = 0;
        if (metricName === 'MAU') {
          const aggregatedTrendData = aggregateMAUTrendData(rowsToAggregate);
          if (aggregatedTrendData.length > 0) {
            // Filter out current incomplete month (same logic as MAUTrend component)
            const now = new Date();
            const currentYear = now.getFullYear();
            const currentMonth = now.getMonth() + 1; // getMonth() returns 0-11
            const currentMonthStr = `${currentYear}-${currentMonth.toString().padStart(2, '0')}`;
            
            // Get only complete months
            const completeMonths = aggregatedTrendData.filter((point: any) => point.month < currentMonthStr);
            
            if (completeMonths.length > 0) {
              // Get the last complete month's MAU
              totalUsage = completeMonths[completeMonths.length - 1].mau || 0;
            } else {
              // Fallback if no complete months
              totalUsage = rowsToAggregate.reduce((sum, row) => {
                return sum + (parseFloat(row[useCol] as string) || 0);
              }, 0);
            }
          } else {
            // Fallback to CSV data
            totalUsage = rowsToAggregate.reduce((sum, row) => {
              return sum + (parseFloat(row[useCol] as string) || 0);
            }, 0);
          }
        } else if (metricName === 'MAT') {
          // Special handling for MAT - use aggregated trend data if available
          const aggregatedTrendData = aggregateMATTrendData(rowsToAggregate);
          if (aggregatedTrendData.length > 0) {
            // Filter out current incomplete month (same logic as MATTrend component)
            const now = new Date();
            const currentYear = now.getFullYear();
            const currentMonth = now.getMonth() + 1;
            const currentMonthStr = `${currentYear}-${currentMonth.toString().padStart(2, '0')}`;
            
            const completeMonths = aggregatedTrendData.filter((point: any) => point.month < currentMonthStr);
            
            if (completeMonths.length > 0) {
              // Get the last complete month's MAT
              totalUsage = completeMonths[completeMonths.length - 1].mat || 0;
            } else {
              // Fallback if no complete months
              totalUsage = rowsToAggregate.reduce((sum, row) => {
                return sum + (parseFloat(row[useCol] as string) || 0);
              }, 0);
            }
          } else {
            // Fallback to CSV data
            totalUsage = rowsToAggregate.reduce((sum, row) => {
              return sum + (parseFloat(row[useCol] as string) || 0);
            }, 0);
          }
        } else {
          // Sum usage across selected rows for other metrics
          totalUsage = rowsToAggregate.reduce((sum, row) => {
            return sum + (parseFloat(row[useCol] as string) || 0);
          }, 0);
        }
        
        const diffValue = totalUsage - paidValue; // Positive when over contract
        
        if (paidValue > 0 || totalUsage > 0) {
          metrics.push({
            name: metricName.replace(/_/g, ' '),
            contract: paidValue,
            usage: totalUsage,
            difference: diffValue
          });
        }
      });
    } else if (rowsToAggregate.length === 1) {
      // Show metrics for single environment
      const targetRow = rowsToAggregate[0];
      
      if (targetRow) {
        metricColumns.forEach(paidCol => {
          const metricName = paidCol.replace('_PAID', '');
          const useCol = `${metricName}_USE`;
          
          const paidValue = parseFloat(targetRow[paidCol] as string) || 0;
          
          // Special handling for MAU - use latest month from trend data if available
          let useValue = 0;
          if (metricName === 'MAU' && targetRow.MAU_TREND) {
            const trendData = targetRow.MAU_TREND as any;
            if (Array.isArray(trendData) && trendData.length > 0) {
              // Filter out current incomplete month (same logic as MAUTrend component)
              const now = new Date();
              const currentYear = now.getFullYear();
              const currentMonth = now.getMonth() + 1; // getMonth() returns 0-11
              const currentMonthStr = `${currentYear}-${currentMonth.toString().padStart(2, '0')}`;
              
              // Get only complete months
              const completeMonths = trendData.filter((point: any) => point.month < currentMonthStr);
              
              if (completeMonths.length > 0) {
                // Get the last complete month's MAU
                useValue = completeMonths[completeMonths.length - 1].mau || 0;
              } else {
                // Fallback if no complete months
                useValue = parseFloat(targetRow[useCol] as string) || 0;
              }
            } else {
              // Fallback to CSV data
              useValue = parseFloat(targetRow[useCol] as string) || 0;
            }
          } else if (metricName === 'MAT' && targetRow.MAT_TREND) {
            // Special handling for MAT - use latest month from trend data if available
            const trendData = targetRow.MAT_TREND as any;
            if (typeof trendData === 'string') {
              try {
                const parsedData = JSON.parse(trendData);
                if (Array.isArray(parsedData) && parsedData.length > 0) {
                  // Filter out current incomplete month
                  const now = new Date();
                  const currentYear = now.getFullYear();
                  const currentMonth = now.getMonth() + 1;
                  const currentMonthStr = `${currentYear}-${currentMonth.toString().padStart(2, '0')}`;
                  
                  const completeMonths = parsedData.filter((point: any) => point.month < currentMonthStr);
                  
                  if (completeMonths.length > 0) {
                    useValue = completeMonths[completeMonths.length - 1].mat || 0;
                  } else {
                    useValue = parseFloat(targetRow[useCol] as string) || 0;
                  }
                } else {
                  useValue = parseFloat(targetRow[useCol] as string) || 0;
                }
              } catch (e) {
                console.error('Failed to parse MAT_TREND:', e);
                useValue = parseFloat(targetRow[useCol] as string) || 0;
              }
            } else if (Array.isArray(trendData) && trendData.length > 0) {
              // Already parsed array
              const now = new Date();
              const currentYear = now.getFullYear();
              const currentMonth = now.getMonth() + 1;
              const currentMonthStr = `${currentYear}-${currentMonth.toString().padStart(2, '0')}`;
              
              const completeMonths = trendData.filter((point: any) => point.month < currentMonthStr);
              
              if (completeMonths.length > 0) {
                useValue = completeMonths[completeMonths.length - 1].mat || 0;
              } else {
                useValue = parseFloat(targetRow[useCol] as string) || 0;
              }
            } else {
              useValue = parseFloat(targetRow[useCol] as string) || 0;
            }
          } else {
            useValue = parseFloat(targetRow[useCol] as string) || 0;
          }
          
          const diffValue = useValue - paidValue; // Positive when over contract
          
          if (paidValue > 0 || useValue > 0) {
            metrics.push({
              name: metricName.replace(/_/g, ' '),
              contract: paidValue,
              usage: useValue,
              difference: diffValue
            });
          }
        });
      }
    }
    
    return {
      info: rowsToAggregate.length === 1 ? rowsToAggregate[0] : firstRow,
      metrics: sortMetricsByDefinedOrder(metrics),
      environments,
      hasMultipleEnvironments
    };
  }, [selectedClient, clientGroups, selectedEnvironments, sortMetricsByDefinedOrder]);

  const getHealthColor = (score: number) => {
    if (score >= 80) return 'health-good';
    if (score >= 60) return 'health-warning';
    return 'health-critical';
  };

  const formatCurrency = (value: string | number) => {
    const numValue = typeof value === 'string' 
      ? parseFloat(value.replace(/[$,]/g, '')) 
      : value;
    
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(numValue || 0);
  };

  const handleCopyId = (vendorId: string) => {
    navigator.clipboard.writeText(vendorId).then(() => {
      setCopiedId(vendorId);
      setTimeout(() => setCopiedId(null), 2000); // Reset after 2 seconds
    });
  };

  const getBreachedMetricsForEBR = () => {
    if (!selectedClientData) return '';
    
    // Get metrics that are breached (difference > 0 means over contract)
    const breachedMetricsList: string[] = [];
    
    selectedClientData.metrics.forEach(metric => {
      if (metric.difference > 0) {
        breachedMetricsList.push(`• ${metric.name}: Contract=${metric.contract.toLocaleString()}, Actual=${metric.usage.toLocaleString()} (+${metric.difference.toLocaleString()})`);
      }
    });
    
    if (breachedMetricsList.length === 0) {
      return 'No breaches detected in selected environment(s)';
    }
    
    return `⚠️ Current Usage Breaches:\n${breachedMetricsList.join('\n')}`;
  };

  const handleFilterChange = (filterType: string, value: string | boolean | string[]) => {
    setLocalFilters(prev => ({
      ...prev,
      [filterType]: value
    }));
    setCurrentPage(1); // Reset to first page when filters change
  };
  
  const handleUsageMetricToggle = (metric: string) => {
    setLocalFilters(prev => {
      const currentMetrics = prev.usageMetrics || [];
      const newMetrics = currentMetrics.includes(metric)
        ? currentMetrics.filter(m => m !== metric)
        : [...currentMetrics, metric];
      return {
        ...prev,
        usageMetrics: newMetrics
      };
    });
    setCurrentPage(1);
  };

  const clearAllLocalFilters = () => {
    setLocalFilters({
      industry: '',
      region: '',
      plan: '',
      csm: '',
      breachingMetric: '',
      hasTasks: false,
      usageMetrics: []
    });
    setCurrentPage(1);
  };

  const activeFilterCount = Object.values(localFilters).filter(v => {
    if (Array.isArray(v)) return v.length > 0;
    return v;
  }).length;

  // Check if any filters are active (removed - unused variable)
  
  return (
    <div className="client-view">
      <div className="client-list">
        <div className="list-header">
          <div className="header-title">
            <h2>Clients</h2>
            <span className="results-count">
              {localFilters.breachingMetric ? (
                <>
                  {breachingRowsCount} breaching {breachingRowsCount === 1 ? 'row' : 'rows'}
                  {' '}({filteredClients.length} {filteredClients.length === 1 ? 'client' : 'clients'})
                </>
              ) : (
                <>
                  {filteredClients.length} {filteredClients.length === 1 ? 'result' : 'results'}
                  {(activeFilterCount > 0 || searchTerm) && ' (filtered)'}
                </>
              )}
            </span>
          </div>
          
          {/* Filters Section */}
          <div className="filters-container">
            <div className="filter-toggle">
              <button
                className={`filter-button ${showFilters ? 'active' : ''}`}
                onClick={() => setShowFilters(!showFilters)}
              >
                <span className="filter-icon">⚙</span>
                Filters
                {activeFilterCount > 0 && (
                  <span className="filter-count">{activeFilterCount}</span>
                )}
              </button>
              {activeFilterCount > 0 && (
                <button
                  className="clear-filters-btn"
                  onClick={clearAllLocalFilters}
                  title="Clear all filters"
                >
                  Clear all
                </button>
              )}
            </div>
            
            {showFilters && (
              <div className="filter-dropdowns">
                <select
                  className={`filter-select ${!localFilters.industry ? 'placeholder' : ''}`}
                  value={localFilters.industry}
                  onChange={(e) => handleFilterChange('industry', e.target.value)}
                >
                  <option value="">All Industries</option>
                  {filterOptions.industries.map(industry => (
                    <option key={industry} value={industry}>{industry}</option>
                  ))}
                </select>
                
                <select
                  className={`filter-select ${!localFilters.plan ? 'placeholder' : ''}`}
                  value={localFilters.plan}
                  onChange={(e) => handleFilterChange('plan', e.target.value)}
                >
                  <option value="">All Plans</option>
                  {filterOptions.plans.map(plan => (
                    <option key={plan} value={plan}>{plan}</option>
                  ))}
                </select>
                
                <select
                  className={`filter-select ${!localFilters.region ? 'placeholder' : ''}`}
                  value={localFilters.region}
                  onChange={(e) => handleFilterChange('region', e.target.value)}
                >
                  <option value="">All Regions</option>
                  {filterOptions.regions.map(region => (
                    <option key={region} value={region}>{region}</option>
                  ))}
                </select>
                
                <select
                  className={`filter-select ${!localFilters.csm ? 'placeholder' : ''}`}
                  value={localFilters.csm}
                  onChange={(e) => handleFilterChange('csm', e.target.value)}
                >
                  <option value="">All CSMs</option>
                  {filterOptions.csms.map(csm => (
                    <option key={csm} value={csm}>{csm}</option>
                  ))}
                </select>
                
                {filterOptions.breachingMetrics.length > 0 && (
                  <select
                    className={`filter-select ${!localFilters.breachingMetric ? 'placeholder' : ''}`}
                    value={localFilters.breachingMetric}
                    onChange={(e) => handleFilterChange('breachingMetric', e.target.value)}
                  >
                    <option value="">Breach type</option>
                    {filterOptions.breachingMetrics.map(metric => (
                      <option key={metric} value={metric}>{metric} (Breaching)</option>
                    ))}
                  </select>
                )}
                
                <div className="filter-checkbox">
                  <label>
                    <input
                      type="checkbox"
                      checked={localFilters.hasTasks}
                      onChange={(e) => handleFilterChange('hasTasks', e.target.checked)}
                      disabled={!hubspotService.isConnected()}
                    />
                    <span>Has Tasks</span>
                  </label>
                  {localFilters.hasTasks && isLoadingTasks && (
                    <span className="loading-indicator">Loading...</span>
                  )}
                </div>
                
                <div className="usage-metrics-filter">
                  <div 
                    className={`filter-select usage-metrics-select ${localFilters.usageMetrics.length === 0 ? 'placeholder' : ''}`}
                    onClick={() => setShowUsageMetricsDropdown(!showUsageMetricsDropdown)}
                  >
                    <span>
                      {localFilters.usageMetrics.length === 0 
                        ? 'Usage Metrics' 
                        : `${localFilters.usageMetrics.length} metric${localFilters.usageMetrics.length !== 1 ? 's' : ''} selected`}
                    </span>
                    <span className="dropdown-arrow">▼</span>
                  </div>
                  {showUsageMetricsDropdown && (
                    <div className="usage-metrics-dropdown">
                      {availableUsageMetrics.map(metric => (
                        <label key={metric} className="metric-checkbox-item">
                          <input
                            type="checkbox"
                            checked={localFilters.usageMetrics.includes(metric)}
                            onChange={() => handleUsageMetricToggle(metric)}
                          />
                          <span>{metric}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          
          <input
            type="text"
            placeholder="Search clients, vendorIDs, or accountTenantIDs..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="search-input"
          />
        </div>
        
        <div className="client-cards">
          {paginatedClients.map(client => (
            <div
              key={client.name}
              className={`client-card ${selectedClient === client.name ? 'selected' : ''}`}
              onClick={() => setSelectedClient(client.name)}
            >
              <div className="client-card-header">
                <h3>{client.name}</h3>
                {client.breach && (
                  client.breachSnoozed ? 
                    <span className="breach-badge snoozed">😴 Snoozed</span> : 
                    <span className="breach-badge">⚠️ Breaching</span>
                )}
              </div>
              
              <div className="client-card-info">
                <div className="info-row">
                  <span className="info-label">CSM:</span>
                  <span className="info-value">{client.csm}</span>
                </div>
                <div className="info-row">
                  <span className="info-label">Region:</span>
                  <span className="info-value">{client.region}</span>
                </div>
                <div className="info-row">
                  <span className="info-label">Plan:</span>
                  <span className="info-value">{client.plan}</span>
                </div>
                <div className="info-row">
                  <span className="info-label">ARR:</span>
                  <span className="info-value">{formatCurrency(client.arr)}</span>
                </div>
              </div>
              
              <div className="client-card-footer">
                <div className={`health-score ${getHealthColor(client.healthScore)}`}>
                  Health: {client.healthScore}
                </div>
                <div className="env-count">
                  {client.environmentCount} env{client.environmentCount !== 1 ? 's' : ''}
                </div>
              </div>
            </div>
          ))}
        </div>
        
        {totalPages > 1 && (
          <div className="pagination">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
            >
              Previous
            </button>
            <span>Page {currentPage} of {totalPages}</span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
            >
              Next
            </button>
          </div>
        )}
      </div>
      
      {selectedClientData && (
        <div className="client-details">
          <div className="client-details-header">
            <h2>Client Details: {selectedClient}</h2>
            <div className="header-actions">
              {(() => {
                const hubspotId = selectedClientData.info.HubSpotID || selectedClientData.info.vendorId;
                return hubspotId ? (
                  <a 
                    href={`https://app.hubspot.com/contacts/7615593/record/0-2/${encodeURIComponent(hubspotId)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hubspot-link"
                    title="View in HubSpot"
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" style={{ marginRight: '6px' }}>
                      <path d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067c0 .854.497 1.594 1.215 1.96v2.851a5.156 5.156 0 00-3.942 3.045l-6.138-4.39A2.82 2.82 0 006.75 4.94v-.037a2.82 2.82 0 00-2.82-2.82h-.036a2.82 2.82 0 00-2.82 2.82v.036a2.82 2.82 0 002.82 2.82h.036c.729 0 1.388-.283 1.888-.74l6.034 4.315a5.156 5.156 0 105.595 6.344 5.156 5.156 0 00.718-9.75zm-1.444 7.436a2.82 2.82 0 11.002-5.64 2.82 2.82 0 01-.002 5.64z"/>
                    </svg>
                    View in HubSpot
                  </a>
                ) : null;
              })()}
              <button
                className="contacts-button"
                onClick={() => setShowContactsModal(true)}
                title="View contacts"
              >
                ✉️ Contacts
              </button>
            </div>
          </div>
          
          <div className="client-tabs">
            <div className="tabs-header">
              <button 
                className={`tab-button ${activeTab === 'usage' ? 'active' : ''}`}
                onClick={() => setActiveTab('usage')}
              >
                Usage
              </button>
              <button 
                className={`tab-button ${activeTab === 'notes' ? 'active' : ''}`}
                onClick={() => setActiveTab('notes')}
              >
                Notes
              </button>
            </div>
            
            {activeTab === 'usage' ? (
              <>
                <BreachStatus
                  companyId={selectedClientData.info.HubSpotID || selectedClientData.info.vendorId || ''}
                  companyName={selectedClient || ''}
                  isBreaching={selectedClientData.environments.some(e => e.hasBreaches)}
                  onStatusChange={(ignored) => {
                    console.log(`Breach status changed for ${selectedClient}: ${ignored ? 'ignored' : 'active'}`);
                  }}
                />
                
                <div className="details-section">
                  <h3>Contract Information</h3>
            <div className="details-grid">
              <div className="detail-item">
                <span className="detail-label">Status:</span>
                <span className="detail-value">{selectedClientData.info['Company Status']}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Industry:</span>
                <span className="detail-value">{selectedClientData.info.Industry}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Renewal:</span>
                <span className="detail-value">{selectedClientData.info.Renewal}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">ARR:</span>
                <span className="detail-value">{formatCurrency(selectedClientData.info.ARR)}</span>
              </div>
            </div>
          </div>
          
          <div className="details-section">
            <h3>Environments</h3>
            <div className="environments-list">
              {selectedClientData.hasMultipleEnvironments && (() => {
                const totalBreaches = selectedClientData.environments.filter((e: any) => e.hasBreaches).length;
                const hasAnyBreaches = totalBreaches > 0;
                const isAllSelected = selectedEnvironments.includes('all');
                const handleSelectAll = () => {
                  if (isAllSelected) {
                    setSelectedEnvironments([]);
                  } else {
                    setSelectedEnvironments(['all']);
                  }
                };
                return (
                  <div className={`environment-item ${hasAnyBreaches ? 'has-aggregated-breaches' : ''}`}>
                    <input
                      type="checkbox"
                      id="env-all"
                      checked={isAllSelected}
                      onChange={handleSelectAll}
                      className="env-checkbox"
                    />
                    <label htmlFor="env-all" className="env-label">
                      <span className="env-name">
                        {hasAnyBreaches && '📊 '}
                        Select All Accounts
                      </span>
                      <span className="env-region">Aggregate all environments</span>
                      {hasAnyBreaches && (
                        <span className="breach-indicator" title={`${totalBreaches} environment${totalBreaches !== 1 ? 's' : ''} with breaches`}>
                          {totalBreaches} env{totalBreaches !== 1 ? 's' : ''} breaching
                        </span>
                      )}
                    </label>
                  </div>
                );
              })()}
              {selectedClientData.environments.map((env: any, idx: number) => {
                const isChecked = selectedEnvironments.includes('all') || selectedEnvironments.includes(env.id);
                const handleToggle = () => {
                  if (selectedEnvironments.includes('all')) {
                    // If 'all' is selected, deselect it and select only this environment
                    setSelectedEnvironments([env.id]);
                  } else if (selectedEnvironments.includes(env.id)) {
                    // If this environment is selected, deselect it
                    const newSelection = selectedEnvironments.filter(e => e !== env.id);
                    setSelectedEnvironments(newSelection.length > 0 ? newSelection : ['all']);
                  } else {
                    // Add this environment to selection
                    setSelectedEnvironments([...selectedEnvironments, env.id]);
                  }
                };
                
                return (
                  <div key={idx} className={`environment-item ${env.hasBreaches ? 'has-breaches' : ''}`}>
                    {selectedClientData.hasMultipleEnvironments && (
                      <input
                        type="checkbox"
                        id={env.id}
                        checked={isChecked}
                        onChange={handleToggle}
                        disabled={selectedEnvironments.includes('all')}
                        className="env-checkbox"
                      />
                    )}
                    <label 
                      htmlFor={selectedClientData.hasMultipleEnvironments ? env.id : undefined}
                      className="env-label"
                    >
                    <span className="env-name">
                      {env.hasBreaches && '⚠️ '}
                      {env.name}
                    </span>
                    <span className="env-region">{env.region}</span>
                    {env.hasBreaches && (
                      <span className="breach-indicator" title={`${env.breachCount} metric${env.breachCount !== 1 ? 's' : ''} breaching`}>
                        {env.breachCount} breach{env.breachCount !== 1 ? 'es' : ''}
                      </span>
                    )}
                    {env.accountTenantId && (
                      <span 
                        className={`env-id ${copiedId === env.accountTenantId ? 'copied' : ''}`}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleCopyId(env.accountTenantId!);
                        }}
                        title="Click to copy Account Tenant ID"
                      >
                        <span className="env-id-label">accountTenantId:</span> {copiedId === env.accountTenantId ? 'Copied!' : env.accountTenantId.substring(0, 8) + '...'}
                      </span>
                    )}
                    {env.vendorId && (
                      <span 
                        className={`env-id ${copiedId === env.vendorId ? 'copied' : ''}`}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleCopyId(env.vendorId!);
                        }}
                        title="Click to copy Vendor ID"
                      >
                        <span className="env-id-label">vendorId:</span> {copiedId === env.vendorId ? 'Copied!' : env.vendorId.substring(0, 8) + '...'}
                      </span>
                    )}
                  </label>
                </div>
                );
              })}
            </div>
          </div>
          
          <div className="details-section">
            <h3>
              Usage vs Contract
              {selectedClientData.hasMultipleEnvironments && (
                <span className="view-label">
                  {(() => {
                    if (selectedEnvironments.includes('all')) {
                      return ' (All Environments)';
                    } else if (selectedEnvironments.length === 1) {
                      const env = selectedClientData.environments.find((e: any) => e.id === selectedEnvironments[0]);
                      return ` (${env?.region || ''} Only)`;
                    } else if (selectedEnvironments.length > 1) {
                      return ` (${selectedEnvironments.length} of ${selectedClientData.environments.length} Environments)`;
                    } else {
                      return ' (No Selection)';
                    }
                  })()}
                </span>
              )}
            </h3>
            <div className="metrics-table">
              <table>
                <thead>
                  <tr>
                    <th>Metric</th>
                    <th>Contract</th>
                    <th>Usage</th>
                    <th>Difference</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedClientData.metrics.map(metric => {
                    // Special handling for MAU to add expandable functionality
                    if (metric.name === 'MAU') {
                      return (
                        <React.Fragment key={metric.name}>
                          <tr className={`${metric.difference > 0 ? 'over-usage' : ''} expandable-row`}>
                            <td>
                              <span 
                                className="expandable-metric"
                                onClick={() => setExpandedMAU(!expandedMAU)}
                                style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
                              >
                                <span className="expand-arrow" style={{ 
                                  display: 'inline-block',
                                  transform: expandedMAU ? 'rotate(90deg)' : 'rotate(0deg)',
                                  transition: 'transform 0.2s ease'
                                }}>
                                  ▶
                                </span>
                                {metric.name}
                              </span>
                            </td>
                            <td>{metric.contract.toLocaleString()}</td>
                            <td>{metric.usage.toLocaleString()}</td>
                            <td className={metric.difference > 0 ? 'text-danger' : 'text-success'}>
                              {metric.difference > 0 ? '+' : ''}{metric.difference.toLocaleString()}
                            </td>
                            <td>
                              {metric.difference > 0 ? (
                                <span className="status-over">Over</span>
                              ) : (
                                <span className="status-within">Within</span>
                              )}
                            </td>
                          </tr>
                          {expandedMAU && (
                            <tr className="mau-trend-row">
                              <td colSpan={5} style={{ padding: 0 }}>
                                <MAUTrend 
                                  vendorId={selectedClientData.info.vendorId || selectedClientData.environments?.[0]?.vendorId || ''}
                                  clientName={selectedClient || ''}
                                  currentMAU={metric.usage}
                                  contractMAU={metric.contract}
                                  dataSource={'snowflake'}
                                  trendData={(() => {
                                    // Get the client rows for aggregation
                                    const clientRows = clientGroups[selectedClient || ''] || [];
                                    let rowsToUse: ClientData[] = [];
                                    
                                    if (selectedEnvironments.includes('all') || selectedEnvironments.length === 0) {
                                      rowsToUse = clientRows;
                                    } else {
                                      rowsToUse = clientRows.filter((row, idx) => 
                                        selectedEnvironments.includes(`env-${idx}`)
                                      );
                                    }
                                    
                                    // If multiple environments are selected, aggregate the trend data
                                    if (rowsToUse.length > 1 && (selectedEnvironments.includes('all') || selectedEnvironments.length > 1)) {
                                      return aggregateMAUTrendData(rowsToUse);
                                    }
                                    // Otherwise use single environment data
                                    const mauTrend = selectedClientData.info.MAU_TREND;
                                    // Ensure we only pass arrays or undefined
                                    if (Array.isArray(mauTrend)) {
                                      return mauTrend;
                                    } else if (typeof mauTrend === 'string') {
                                      try {
                                        const parsed = JSON.parse(mauTrend);
                                        return Array.isArray(parsed) ? parsed : undefined;
                                      } catch (e) {
                                        console.error('Failed to parse MAU_TREND:', e);
                                        return undefined;
                                      }
                                    }
                                    return undefined;
                                  })()}
                                />
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    }
                    
                    // Special handling for MAT to add expandable functionality
                    if (metric.name === 'MAT') {
                      return (
                        <React.Fragment key={metric.name}>
                          <tr className={`${metric.difference > 0 ? 'over-usage' : ''} expandable-row`}>
                            <td>
                              <span 
                                className="expandable-metric"
                                onClick={() => setExpandedMAT(!expandedMAT)}
                                style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
                              >
                                <span className="expand-arrow" style={{ 
                                  display: 'inline-block',
                                  transform: expandedMAT ? 'rotate(90deg)' : 'rotate(0deg)',
                                  transition: 'transform 0.2s ease'
                                }}>
                                  ▶
                                </span>
                                {metric.name}
                              </span>
                            </td>
                            <td>{metric.contract.toLocaleString()}</td>
                            <td>{metric.usage.toLocaleString()}</td>
                            <td className={metric.difference > 0 ? 'text-danger' : 'text-success'}>
                              {metric.difference > 0 ? '+' : ''}{metric.difference.toLocaleString()}
                            </td>
                            <td>
                              {metric.difference > 0 ? (
                                <span className="status-over">Over</span>
                              ) : (
                                <span className="status-within">Within</span>
                              )}
                            </td>
                          </tr>
                          {expandedMAT && (
                            <tr className="mat-trend-row">
                              <td colSpan={5} style={{ padding: 0 }}>
                                <MATTrend 
                                  data={(() => {
                                    // Get the client rows for aggregation
                                    const clientRows = clientGroups[selectedClient || ''] || [];
                                    let rowsToUse: ClientData[] = [];
                                    
                                    if (selectedEnvironments.includes('all') || selectedEnvironments.length === 0) {
                                      rowsToUse = clientRows;
                                    } else {
                                      rowsToUse = clientRows.filter((row, idx) => 
                                        selectedEnvironments.includes(`env-${idx}`)
                                      );
                                    }
                                    
                                    // If multiple environments are selected, aggregate the trend data
                                    if (rowsToUse.length > 1 && (selectedEnvironments.includes('all') || selectedEnvironments.length > 1)) {
                                      return aggregateMATTrendData(rowsToUse);
                                    }
                                    // Otherwise use single environment data
                                    const matTrendData = selectedClientData.info.MAT_TREND;
                                    if (typeof matTrendData === 'string') {
                                      try {
                                        const parsed = JSON.parse(matTrendData);
                                        return Array.isArray(parsed) ? parsed : [];
                                      } catch (e) {
                                        console.error('Failed to parse MAT_TREND:', e);
                                        return [];
                                      }
                                    }
                                    if (!Array.isArray(matTrendData) && matTrendData) {
                                      console.warn('MAT_TREND is not an array, got:', typeof matTrendData, matTrendData);
                                    }
                                    return Array.isArray(matTrendData) ? matTrendData : [];
                                  })()}
                                  contractMAT={metric.contract}
                                />
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    }
                    
                    // Regular row for other metrics
                    return (
                      <tr key={metric.name} className={metric.difference > 0 ? 'over-usage' : ''}>
                        <td>{metric.name}</td>
                        <td>{metric.contract.toLocaleString()}</td>
                        <td>{metric.usage.toLocaleString()}</td>
                        <td className={metric.difference > 0 ? 'text-danger' : 'text-success'}>
                          {metric.difference > 0 ? '+' : ''}{metric.difference.toLocaleString()}
                        </td>
                        <td>
                          {metric.difference > 0 ? (
                            <span className="status-over">Over</span>
                          ) : (
                            <span className="status-within">Within</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <NotesTab
          companyId={selectedClientData.info.HubSpotID || selectedClientData.info.vendorId || ''}
          companyName={selectedClient || ''}
          breachedMetrics={getBreachedMetricsForEBR()}
          userName={userName}
          userEmail={userEmail}
        />
      )}
    </div>
  </div>
)}
      
      {selectedClientData && (
        <ContactsModal
          isOpen={showContactsModal}
          onClose={() => setShowContactsModal(false)}
          clientName={selectedClient || ''}
          contacts={[selectedClientData.info.Emails || ''].filter(Boolean)}
        />
      )}
    </div>
  );
};