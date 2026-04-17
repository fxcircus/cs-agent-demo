import React, { useState, useMemo, useEffect } from 'react';
import { ClientData, CSMClient, QuarterlyData, ClientMetric } from '../../types';
import { DataProcessor } from '../../services/dataProcessor';
import format from 'date-fns/format';
import parseISO from 'date-fns/parseISO';
import isSameMonth from 'date-fns/isSameMonth';
import startOfMonth from 'date-fns/startOfMonth';
import endOfMonth from 'date-fns/endOfMonth';
import eachDayOfInterval from 'date-fns/eachDayOfInterval';
import getDay from 'date-fns/getDay';
import addMonths from 'date-fns/addMonths';
import subMonths from 'date-fns/subMonths';
import { ContactsModal } from '../ContactsModal/ContactsModal';
import { NotesTab } from '../NotesTab/NotesTab';
import { BreachStatus } from '../BreachStatus/BreachStatus';
import { TaskCard } from '../TaskCard/TaskCard';
import { PersonalTasks } from '../PersonalTasks/PersonalTasks';
import { hubspotService } from '../../services/hubspotService';
import { breachSnoozeService } from '../../services/breachSnoozeService';
import { navigationService } from '../../services/navigationService';
import './CSMView.css';

interface CSMViewProps {
  data: ClientData[];
  initialSearchTerm?: string;
  onClearSearch?: () => void;
  userEmail?: string;
  userName?: string;
}

type SortField = 'name' | 'health' | 'arr' | 'plan' | 'region' | 'renewal' | 'status' | 'breach';
type SortDirection = 'asc' | 'desc';

export const CSMView: React.FC<CSMViewProps> = ({ data, initialSearchTerm = '', onClearSearch, userEmail, userName }) => {
  const [selectedCSM, setSelectedCSM] = useState<string | null>(null);
  
  // Initialize viewMode from preferences
  const getInitialViewMode = (): 'tasks' | 'quarterly' | 'list' | 'calendar' | 'onboarding' => {
    const savedTab = navigationService.getCSMTab();
    switch (savedTab) {
      case 'tasks': return 'tasks';
      case 'quarterly': return 'quarterly';
      case 'list': return 'list';
      case 'calendar': return 'calendar';
      case 'onboarding': return 'onboarding';
      default: return 'tasks';
    }
  };
  
  const [viewMode, setViewMode] = useState<'tasks' | 'quarterly' | 'list' | 'calendar' | 'onboarding'>(getInitialViewMode());
  const [selectedClient, setSelectedClient] = useState<string | null>(null);
  
  // Save tab preference when it changes
  const handleViewModeChange = (mode: 'tasks' | 'quarterly' | 'list' | 'calendar' | 'onboarding') => {
    setViewMode(mode);
    // Close client details view when switching tabs
    setSelectedClient(null);
    // Save the tab directly - no mapping needed now
    navigationService.saveCSMTab(mode);
  };
  const [searchTerm, setSearchTerm] = useState('');
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [sortField, setSortField] = useState<SortField>('arr');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [selectedEnvironments, setSelectedEnvironments] = useState<string[]>(['all']);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showContactsModal, setShowContactsModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'usage' | 'notes'>('usage');
  const [clientTasks, setClientTasks] = useState<{ [companyId: string]: any[] }>({});
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);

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
    // Additional metrics not in the requested order
    'SCIM',
    'MFA',
    'Seats',
    'Whitelabel'
  ];

  // Function to sort metrics according to the defined order
  const sortMetricsByDefinedOrder = (metrics: ClientMetric[]) => {
    return metrics.sort((a, b) => {
      const aName = a.name.replace(/ /g, '_');
      const bName = b.name.replace(/ /g, '_');
      
      const aIndex = metricDisplayOrder.indexOf(aName);
      const bIndex = metricDisplayOrder.indexOf(bName);
      
      if (aIndex !== -1 && bIndex !== -1) {
        return aIndex - bIndex;
      }
      if (aIndex !== -1) return -1;
      if (bIndex !== -1) return 1;
      return 0;
    });
  };

  // Reset selected environments when client changes
  React.useEffect(() => {
    setSelectedEnvironments(['all']);
  }, [selectedClient]);
  
  // Fetch tasks when viewMode is 'tasks' and selectedCSM changes
  useEffect(() => {
    if (viewMode === 'tasks' && selectedCSM && hubspotService.isConnected()) {
      fetchTasks();
    }
  }, [viewMode, selectedCSM]);
  
  const fetchTasks = async (forceRefresh = false) => {
    setIsLoadingTasks(true);
    try {
      console.log('Fetching tasks for CSM:', selectedCSM, forceRefresh ? '(forcing refresh)' : '(using cache if available)');
      
      // Get HubSpot IDs for this CSM's companies
      const csmCompanyIds: string[] = csmData ? 
        csmData.allClients
          .map((client: CSMClient) => {
            const clientData = data.find(d => d.Name === client.name);
            return clientData?.HubSpotID;
          })
          .filter((id): id is string => Boolean(id)) // Type guard to ensure only strings
        : [];
      
      console.log(`Found ${csmCompanyIds.length} company IDs for CSM ${selectedCSM}:`, csmCompanyIds);
      
      // Pass the company IDs directly for faster, more accurate fetching
      // forceRefresh will bypass cache if true
      const tasks = await hubspotService.getTasksForAllCompanies(selectedCSM || undefined, csmCompanyIds, forceRefresh);
      console.log('Tasks received:', tasks);
      console.log('Task company IDs:', Object.keys(tasks));
      setClientTasks(tasks);
    } catch (error) {
      console.error('Failed to fetch tasks:', error);
    } finally {
      setIsLoadingTasks(false);
    }
  };
  
  // Auto-refresh cache on component mount if needed
  useEffect(() => {
    if (hubspotService.isConnected()) {
      // Check if cache needs refresh in the background
      hubspotService.refreshTasksCacheIfNeeded().then(refreshed => {
        if (refreshed) {
          console.log('Tasks cache was auto-refreshed');
        }
      });
    }
  }, []);

  // Get unique CSMs with stats
  const csmList = useMemo(() => {
    const csmGroups: { [key: string]: ClientData[] } = {};
    
    data.forEach(row => {
      const csm = row.CSM;
      if (csm) {
        if (!csmGroups[csm]) {
          csmGroups[csm] = [];
        }
        csmGroups[csm].push(row);
      }
    });

    return Object.entries(csmGroups).map(([csmName, rows]) => {
      const uniqueClients = new Set(rows.map(r => r.Name));
      const clientFirstRows = Array.from(uniqueClients).map(clientName => 
        rows.find(r => r.Name === clientName)!
      );
      
      const totalARR = clientFirstRows.reduce((sum, row) => {
        const arr = parseFloat(row.ARR?.toString().replace(/[$,]/g, '') || '0');
        return sum + arr;
      }, 0);

      const breachingClients = clientFirstRows.filter(row => row.Breach === 1).length;

      return {
        name: csmName,
        clientCount: uniqueClients.size,
        totalARR,
        breachingClients,
        breachPercentage: uniqueClients.size > 0 
          ? Math.round((breachingClients / uniqueClients.size) * 100)
          : 0
      };
    }).sort((a, b) => b.clientCount - a.clientCount);
  }, [data]);

  // Auto-select CSM based on logged-in user or initialSearchTerm
  React.useEffect(() => {
    // First priority: initialSearchTerm from Dashboard navigation
    if (initialSearchTerm && csmList.length > 0) {
      const csmToSelect = csmList.find(csm => 
        csm.name.toLowerCase() === initialSearchTerm.toLowerCase()
      );
      if (csmToSelect) {
        setSelectedCSM(csmToSelect.name);
        return;
      }
    }
    
    // Second priority: Auto-select based on logged-in user
    if (!selectedCSM && (userEmail || userName) && csmList.length > 0) {
      // Extract name from email (e.g., "roy.daniel@demo.local" -> "roy")
      const emailName = userEmail?.split('@')[0]?.split('.')[0]?.toLowerCase();
      const userNameLower = userName?.toLowerCase();
      
      // Find a CSM that partially matches the user's email or name
      const matchingCSM = csmList.find(csm => {
        const csmNameLower = csm.name.toLowerCase();
        
        // Check if CSM name contains part of the email username
        if (emailName && csmNameLower.includes(emailName)) {
          return true;
        }
        
        // Check if CSM name contains part of the user's display name
        if (userNameLower) {
          const userNameParts = userNameLower.split(' ');
          return userNameParts.some(part => part.length > 2 && csmNameLower.includes(part));
        }
        
        return false;
      });
      
      if (matchingCSM) {
        setSelectedCSM(matchingCSM.name);
      }
    }
  }, [initialSearchTerm, csmList, userEmail, userName, selectedCSM]);

  // Parse renewal date helper
  const parseRenewalDate = (renewalStr: string) => {
    if (!renewalStr) return null;
    const match = renewalStr.match(/Q(\d)\s+(\w+)\s+(\d+)\s+\((\d{4})\)/);
    if (match) {
      const months: { [key: string]: number } = {
        'January': 0, 'February': 1, 'March': 2, 'April': 3,
        'May': 4, 'June': 5, 'July': 6, 'August': 7,
        'September': 8, 'October': 9, 'November': 10, 'December': 11
      };
      const month = months[match[2]];
      const day = parseInt(match[3]);
      const year = parseInt(match[4]);
      if (!isNaN(month) && !isNaN(day) && !isNaN(year)) {
        return new Date(year, month, day);
      }
    }
    return null;
  };

  // Get data for selected CSM
  const csmData = useMemo(() => {
    if (!selectedCSM) return null;

    const csmRows = data.filter(row => row.CSM === selectedCSM);
    const clientGroups: { [key: string]: ClientData[] } = {};
    
    csmRows.forEach(row => {
      if (!clientGroups[row.Name]) {
        clientGroups[row.Name] = [];
      }
      clientGroups[row.Name].push(row);
    });

    // Process by quarters
    const quarterlyData: QuarterlyData = {};
    const allClients: CSMClient[] = [];
    const calendarEvents: Array<{ date: Date; client: CSMClient }> = [];

    Object.entries(clientGroups).forEach(([clientName, rows]) => {
      const firstRow = rows[0];
      // Check multiple ways breach might be indicated
      const hasActualBreach = rows.some(r => {
        const breachValue = r.Breach as any;
        if (breachValue == 1 || breachValue == '1' || 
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
      
      // Check if breach is snoozed for this client
      const hubspotId = firstRow.HubSpotID || '';
      const isBreachSnoozed = hubspotId ? breachSnoozeService.isBreachSnoozed(hubspotId) : false;
      
      const healthScore = DataProcessor.calculateHealthScore(firstRow);
      
      // Parse renewal date
      const renewalStr = firstRow.Renewal || '';
      const quarterMatch = renewalStr.match(/Q(\d)\s+\w+\s+\d+\s+\((\d{4})\)/);
      const quarter = quarterMatch ? `${quarterMatch[2]} Q${quarterMatch[1]}` : 'Unknown';
      const renewalDate = parseRenewalDate(renewalStr);

      // Get breaching metrics
      const breachingMetrics: string[] = [];
      Object.keys(firstRow).forEach(key => {
        if (key.endsWith('_DIFF')) {
          const value = parseFloat(firstRow[key] as string) || 0;
          if (value > 0) {
            breachingMetrics.push(key.replace('_DIFF', ''));
          }
        }
      });

      const client: CSMClient = {
        name: clientName,
        status: firstRow['Company Status'] || '',
        region: firstRow.Region || '',
        plan: firstRow.Plan || '',
        industry: firstRow.Industry || '',
        arr: firstRow.ARR || '$0',
        renewal: renewalStr,
        renewal_date: renewalDate?.toISOString(),
        breach: hasActualBreach,
        breachSnoozed: isBreachSnoozed,
        effectiveBreach: hasActualBreach && !isBreachSnoozed,
        breaching_metrics: breachingMetrics.slice(0, 5),
        environment_count: rows.length,
        health_score: healthScore,
        health_category: healthScore >= 80 ? 'healthy' : healthScore >= 60 ? 'warning' : 'critical',
        vendorId: firstRow.vendorId,
        hubspotId: firstRow.HubSpotID || firstRow.hubspotId
      };

      if (!quarterlyData[quarter]) {
        quarterlyData[quarter] = [];
      }
      quarterlyData[quarter].push(client);
      allClients.push(client);
      
      if (renewalDate) {
        calendarEvents.push({ date: renewalDate, client });
      }
    });

    // Sort quarters
    const sortedQuarters = Object.keys(quarterlyData).sort((a, b) => {
      if (a === 'Unknown') return 1;
      if (b === 'Unknown') return -1;
      return b.localeCompare(a);
    });

    return {
      quarterly: Object.fromEntries(
        sortedQuarters.map(q => [q, quarterlyData[q]])
      ),
      allClients,
      calendarEvents
    };
  }, [selectedCSM, data]);

  // Filter and sort clients
  const filteredClients = useMemo(() => {
    let clients = csmData?.allClients || [];
    
    // Apply search filter
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      clients = clients.filter(client =>
        client.name.toLowerCase().includes(term) ||
        client.region?.toLowerCase().includes(term) ||
        client.plan?.toLowerCase().includes(term) ||
        client.industry?.toLowerCase().includes(term) ||
        client.status?.toLowerCase().includes(term)
      );
    }
    
    // Apply sorting
    const sorted = [...clients].sort((a, b) => {
      let aValue: any;
      let bValue: any;
      
      switch (sortField) {
        case 'name':
          aValue = a.name;
          bValue = b.name;
          break;
        case 'health':
          aValue = a.health_score;
          bValue = b.health_score;
          break;
        case 'arr':
          aValue = parseFloat(a.arr.toString().replace(/[$,]/g, '')) || 0;
          bValue = parseFloat(b.arr.toString().replace(/[$,]/g, '')) || 0;
          break;
        case 'plan':
          aValue = a.plan;
          bValue = b.plan;
          break;
        case 'region':
          aValue = a.region;
          bValue = b.region;
          break;
        case 'renewal':
          aValue = a.renewal_date || '';
          bValue = b.renewal_date || '';
          break;
        case 'status':
          aValue = a.status;
          bValue = b.status;
          break;
        case 'breach':
          aValue = a.breach ? 1 : 0;
          bValue = b.breach ? 1 : 0;
          break;
        default:
          return 0;
      }
      
      if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
    
    return sorted;
  }, [csmData, searchTerm, sortField, sortDirection]);

  // Get selected client details with improved logic from ClientView
  const selectedClientData = useMemo(() => {
    if (!selectedClient || !data) return null;
    
    const clientRows = data.filter(row => row.Name === selectedClient);
    if (clientRows.length === 0) return null;
    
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
        
        // Sum usage across selected rows
        const totalUsage = rowsToAggregate.reduce((sum, row) => {
          return sum + (parseFloat(row[useCol] as string) || 0);
        }, 0);
        
        const diffValue = totalUsage - paidValue;
        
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
          const diffCol = `${metricName}_DIFF`;
          
          const paidValue = parseFloat(targetRow[paidCol] as string) || 0;
          const useValue = parseFloat(targetRow[useCol] as string) || 0;
          const diffValue = parseFloat(targetRow[diffCol] as string) || 0;
          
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
      info: firstRow,
      metrics: sortMetricsByDefinedOrder(metrics),
      environments,
      hasMultipleEnvironments
    };
  }, [selectedClient, data, selectedEnvironments]);

  const formatCurrency = (value: number | string) => {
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

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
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

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const getHealthColor = (category: string) => {
    switch (category) {
      case 'healthy': return 'health-good';
      case 'warning': return 'health-warning';
      case 'critical': return 'health-critical';
      default: return '';
    }
  };

  // Calendar view helpers
  const calendarDays = useMemo(() => {
    const start = startOfMonth(currentMonth);
    const end = endOfMonth(currentMonth);
    const days = eachDayOfInterval({ start, end });
    
    // Add padding days for the first week
    const startDay = getDay(start);
    const paddingDays = Array(startDay).fill(null);
    
    return [...paddingDays, ...days];
  }, [currentMonth]);

  const getEventsForDay = (day: Date | null) => {
    if (!day || !csmData) return [];
    return csmData.calendarEvents.filter(event => 
      isSameMonth(event.date, day) && 
      event.date.getDate() === day.getDate()
    );
  };

  // Check if a date is today
  const isToday = (day: Date | null) => {
    if (!day) return false;
    const today = new Date();
    return day.getDate() === today.getDate() &&
           day.getMonth() === today.getMonth() &&
           day.getFullYear() === today.getFullYear();
  };

  return (
    <div className="csm-view">
      <div className="csm-sidebar">
        <h2>Customer Success Managers</h2>
        <div className="csm-list">
          {csmList.map(csm => (
            <div
              key={csm.name}
              className={`csm-item ${selectedCSM === csm.name ? 'selected' : ''}`}
              onClick={() => setSelectedCSM(csm.name)}
            >
              <div className="csm-name">{csm.name}</div>
              <div className="csm-stats">
                <div className="stat">
                  <span className="stat-value">{csm.clientCount}</span>
                  <span className="stat-label">clients</span>
                </div>
                {csm.breachingClients > 0 && (
                  <div className="stat breach">
                    <span className="stat-value">{csm.breachingClients}</span>
                    <span className="stat-label">breaching</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {selectedCSM && csmData && (
        <div className="csm-content">
          <div className="content-header">
            <h2>{selectedCSM}'s Portfolio</h2>
            <div className="header-controls">
              <input
                type="text"
                placeholder="Search clients..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="search-input"
              />
              <div className="view-toggle">
                <button
                  className={viewMode === 'tasks' ? 'active' : ''}
                  onClick={() => handleViewModeChange('tasks')}
                >
                  📋 Tasks
                </button>
                <button
                  className={viewMode === 'quarterly' ? 'active' : ''}
                  onClick={() => handleViewModeChange('quarterly')}
                >
                  📈 Quarterly
                </button>
                <button
                  className={viewMode === 'list' ? 'active' : ''}
                  onClick={() => handleViewModeChange('list')}
                >
                  📊 List
                </button>
                <button
                  className={viewMode === 'calendar' ? 'active' : ''}
                  onClick={() => handleViewModeChange('calendar')}
                >
                  📅 Calendar
                </button>
                <button
                  className={viewMode === 'onboarding' ? 'active' : ''}
                  onClick={() => handleViewModeChange('onboarding')}
                >
                  🚀 Onboarding
                </button>
              </div>
            </div>
          </div>

          {selectedClient ? (
            <div className="client-details-view">
              <div className="details-header">
                <button onClick={() => setSelectedClient(null)} className="back-button">
                  ← Back
                </button>
                <h3>Client Details: {selectedClient}</h3>
                <div className="header-actions">
                  {(() => {
                    const hubspotId = selectedClientData?.info.HubSpotID || selectedClientData?.info.vendorId;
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
                    {selectedClientData && (
                      <>
                        <BreachStatus
                          companyId={selectedClientData.info.HubSpotID || selectedClientData.info.vendorId || ''}
                          companyName={selectedClient || ''}
                          isBreaching={selectedClientData.environments.some((e: any) => e.hasBreaches)}
                          onStatusChange={(ignored) => {
                            console.log(`Breach status changed for ${selectedClient}: ${ignored ? 'ignored' : 'active'}`);
                          }}
                        />
                        
                        <div className="client-details-content">
                          <div className="details-section">
                            <h4>Contract Information</h4>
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
                    <h4>Environments</h4>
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
                    <h4>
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
                    </h4>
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
                          {selectedClientData.metrics.map(metric => (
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
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
                      </>
                    )}
                  </>
                ) : (
                  <NotesTab
                    companyId={selectedClientData?.info.HubSpotID || selectedClientData?.info.vendorId || ''}
                    companyName={selectedClient || ''}
                    breachedMetrics={getBreachedMetricsForEBR()}
                    userName={userName}
                    userEmail={userEmail}
                  />
                )}
              </div>
            </div>
          ) : viewMode === 'tasks' ? (
            <div className="tasks-view">
              {/* Personal Tasks Section */}
              {selectedCSM && (
                <PersonalTasks csmName={selectedCSM} />
              )}
              
              {/* Client Tasks Section */}
              <div className="tasks-header">
                <h3>Client Tasks</h3>
                <button
                  className="refresh-button"
                  onClick={() => fetchTasks(true)}
                  disabled={isLoadingTasks}
                  title="Refresh tasks from HubSpot"
                >
                  🔄 Refresh
                </button>
              </div>
              {isLoadingTasks ? (
                <div className="loading-tasks">Loading tasks...</div>
              ) : (
                <>
                  {/* Get clients that have tasks */}
                  {(() => {
                    console.log('CSM clients:', csmData.allClients.map((c: CSMClient) => c.name));
                    console.log('Available task company IDs:', Object.keys(clientTasks));
                    
                    const clientsWithTasks = csmData.allClients.filter((client: CSMClient) => {
                      // Find the HubSpot ID for this client
                      const clientData = data.find(d => d.Name === client.name);
                      const hubspotId = clientData?.HubSpotID;
                      
                      if (hubspotId && clientTasks[hubspotId]) {
                        console.log(`Found tasks for ${client.name} (HubSpot ID: ${hubspotId})`);
                      }
                      
                      return hubspotId && clientTasks[hubspotId] && clientTasks[hubspotId].length > 0;
                    }).filter((client: CSMClient) => 
                      !searchTerm || 
                      client.name.toLowerCase().includes(searchTerm.toLowerCase())
                    );

                    if (clientsWithTasks.length === 0) {
                      return (
                        <div className="no-tasks">
                          <h3>No tasks found</h3>
                          <p>No clients have tasks assigned to them</p>
                          {/* Debug button */}
                          <button 
                            onClick={async () => {
                              // Try to debug the first client's notes
                              const firstClient = csmData.allClients[0];
                              if (firstClient) {
                                // Find the HubSpot ID from the data array
                                const clientData = data.find(d => d.Name === firstClient.name);
                                const hubspotId = clientData?.HubSpotID;
                                
                                if (hubspotId) {
                                  try {
                                    const tokens = JSON.parse(localStorage.getItem('hubspot-tokens') || '{}');
                                    const response = await fetch(`http://localhost:8080/debug/company-notes/${hubspotId}`, {
                                      headers: {
                                        'X-HubSpot-Token': tokens.accessToken
                                      }
                                    });
                                    const debugData = await response.json();
                                    console.log('Debug data for', firstClient.name, ':', debugData);
                                    alert(`Company ${firstClient.name} has ${debugData.totalNotes} notes, ${debugData.taskNotes} tasks. Check console for details.`);
                                  } catch (error) {
                                    console.error('Debug error:', error);
                                    alert('Error fetching debug data. Check console.');
                                  }
                                } else {
                                  alert(`No HubSpot ID found for ${firstClient.name}`);
                                }
                              }
                            }}
                            style={{
                              padding: '10px 20px',
                              background: '#4299e1',
                              color: 'white',
                              border: 'none',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              marginTop: '20px'
                            }}
                          >
                            Debug: Check First Client's Notes
                          </button>
                        </div>
                      );
                    }

                    return (
                      <div className="tasks-list">
                        <h3>Clients with Tasks ({clientsWithTasks.length})</h3>
                        <div className="tasks-cards-container">
                          {clientsWithTasks.map((client: CSMClient) => {
                          const clientData = data.find(d => d.Name === client.name);
                          const hubspotId = clientData?.HubSpotID;
                          const tasks = hubspotId ? clientTasks[hubspotId] : [];
                          
                          return (
                            <TaskCard
                              key={client.name}
                              clientName={client.name}
                              hubspotId={hubspotId || ''}
                              tasks={tasks}
                              health={client.health_score}
                              arr={formatCurrency(client.arr)}
                              onTasksUpdate={() => fetchTasks(false)} // Use cache after CRUD operations
                              onClientClick={(clientName) => {
                                setSelectedClient(clientName);
                                setViewMode('list');
                              }}
                            />
                          );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          ) : viewMode === 'quarterly' ? (
            <div className="quarterly-view">
              {Object.entries(csmData.quarterly).map(([quarter, clients]) => (
                <div key={quarter} className="quarter-section">
                  <h3>{quarter} ({clients.filter(c => 
                    !searchTerm || 
                    c.name.toLowerCase().includes(searchTerm.toLowerCase())
                  ).length} clients)</h3>
                  <div className="quarter-clients">
                    {clients
                      .filter(client => 
                        !searchTerm || 
                        client.name.toLowerCase().includes(searchTerm.toLowerCase())
                      )
                      .map(client => (
                      <div 
                        key={client.name} 
                        className="quarter-client-card"
                        onClick={() => setSelectedClient(client.name)}
                      >
                        <div className="client-header">
                          <h4>{client.name}</h4>
                          <span className={`health-badge ${getHealthColor(client.health_category)}`}>
                            {client.health_score}
                          </span>
                        </div>
                        <div className="client-info">
                          <div className="info-item">
                            <span className="label">ARR:</span>
                            <span className="value">{formatCurrency(client.arr)}</span>
                          </div>
                          <div className="info-item">
                            <span className="label">Plan:</span>
                            <span className="value">{client.plan}</span>
                          </div>
                          <div className="info-item">
                            <span className="label">Status:</span>
                            <span className="value">{client.status}</span>
                          </div>
                          {client.breach && (
                            <div className="breach-info">
                              <span className="breach-label">
                                {client.breachSnoozed ? '😴 Snoozed:' : '⚠️ Breaching:'}
                              </span>
                              <div className="breach-metrics">
                                {client.breaching_metrics.map(metric => (
                                  <span key={metric} className="metric-chip">
                                    {metric.replace(/_/g, ' ')}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : viewMode === 'list' ? (
            <div className="list-view">
              <table className="clients-table">
                <thead>
                  <tr>
                    <th onClick={() => handleSort('name')} className="sortable">
                      Client {sortField === 'name' && (sortDirection === 'asc' ? '↑' : '↓')}
                    </th>
                    <th onClick={() => handleSort('health')} className="sortable">
                      Health {sortField === 'health' && (sortDirection === 'asc' ? '↑' : '↓')}
                    </th>
                    <th onClick={() => handleSort('arr')} className="sortable">
                      ARR {sortField === 'arr' && (sortDirection === 'asc' ? '↑' : '↓')}
                    </th>
                    <th onClick={() => handleSort('plan')} className="sortable">
                      Plan {sortField === 'plan' && (sortDirection === 'asc' ? '↑' : '↓')}
                    </th>
                    <th onClick={() => handleSort('region')} className="sortable">
                      Region {sortField === 'region' && (sortDirection === 'asc' ? '↑' : '↓')}
                    </th>
                    <th onClick={() => handleSort('renewal')} className="sortable">
                      Renewal {sortField === 'renewal' && (sortDirection === 'asc' ? '↑' : '↓')}
                    </th>
                    <th onClick={() => handleSort('status')} className="sortable">
                      Status {sortField === 'status' && (sortDirection === 'asc' ? '↑' : '↓')}
                    </th>
                    <th onClick={() => handleSort('breach')} className="sortable">
                      Breach {sortField === 'breach' && (sortDirection === 'asc' ? '↑' : '↓')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredClients.map(client => (
                    <tr key={client.name} onClick={() => setSelectedClient(client.name)}>
                      <td className="client-name">{client.name}</td>
                      <td>
                        <span className={`health-badge ${getHealthColor(client.health_category)}`}>
                          {client.health_score}
                        </span>
                      </td>
                      <td>{formatCurrency(client.arr)}</td>
                      <td>{client.plan}</td>
                      <td>{client.region}</td>
                      <td>{client.renewal}</td>
                      <td>{client.status}</td>
                      <td>
                        {client.breach ? (
                          client.breachSnoozed ? (
                            <span className="breach-indicator snoozed">😴 Snoozed</span>
                          ) : (
                            <span className="breach-indicator">⚠️ Yes</span>
                          )
                        ) : (
                          <span className="no-breach">No</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : viewMode === 'calendar' ? (
            <div className="calendar-view">
              <div className="calendar-header">
                <button onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}>
                  ←
                </button>
                <h3>{format(currentMonth, 'MMMM yyyy')}</h3>
                <button onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}>
                  →
                </button>
              </div>
              <div className="calendar-grid">
                <div className="calendar-weekdays">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                    <div key={day} className="weekday">{day}</div>
                  ))}
                </div>
                <div className="calendar-days">
                  {calendarDays.map((day, index) => {
                    const events = day ? getEventsForDay(day) : [];
                    const todayClass = isToday(day) ? 'today' : '';
                    return (
                      <div key={index} className={`calendar-day ${!day ? 'empty' : ''} ${todayClass}`}>
                        {day && (
                          <>
                            <div className={`day-number ${todayClass}`}>{format(day, 'd')}</div>
                            <div className="day-events">
                              {events.map((event, idx) => (
                                <div
                                  key={idx}
                                  className={`calendar-event ${getHealthColor(event.client.health_category)}`}
                                  onClick={() => setSelectedClient(event.client.name)}
                                  title={`${event.client.name} - ${formatCurrency(event.client.arr)}`}
                                >
                                  <span className="event-name">
                                    {event.client.name} <span className="event-arr">{formatCurrency(event.client.arr)}</span>
                                  </span>
                                </div>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            // Onboarding view
            <div className="onboarding-view">
              <h3>Onboarding & Testing Clients</h3>
              <div className="onboarding-clients">
                {(() => {
                  // Filter all clients with "Onboarding Pending", "Testing", or "In Progress" status
                  const onboardingStatuses = ['Onboarding Pending', 'Testing', 'In Progress'];
                  const onboardingClients = csmData.allClients.filter((client: CSMClient) => 
                    onboardingStatuses.includes(client.status) &&
                    (!searchTerm || client.name.toLowerCase().includes(searchTerm.toLowerCase()))
                  );

                  if (onboardingClients.length === 0) {
                    return (
                      <div className="no-onboarding">
                        <p>No clients are currently in onboarding, testing, or in progress status</p>
                      </div>
                    );
                  }

                  return (
                    <div className="onboarding-list">
                      <p className="onboarding-count">{onboardingClients.length} client{onboardingClients.length !== 1 ? 's' : ''} in onboarding/testing phase</p>
                      <table className="clients-table">
                        <thead>
                          <tr>
                            <th>Client</th>
                            <th>Status</th>
                            <th>ARR</th>
                            <th>Plan</th>
                            <th>Region</th>
                            <th>Renewal</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {onboardingClients.map((client: CSMClient) => {
                            // Get the HubSpot ID for this client
                            const clientData = data.find(d => d.Name === client.name);
                            const hubspotId = clientData?.HubSpotID || client.hubspotId;
                            
                            return (
                              <tr key={client.name} className="clickable-row">
                                <td className="client-name" onClick={() => setSelectedClient(client.name)}>{client.name}</td>
                                <td onClick={() => setSelectedClient(client.name)}>
                                  <span className={`status-badge status-${client.status?.toLowerCase().replace(/\s+/g, '-')}`}>
                                    {client.status}
                                  </span>
                                </td>
                                <td onClick={() => setSelectedClient(client.name)}>{formatCurrency(client.arr)}</td>
                                <td onClick={() => setSelectedClient(client.name)}>{client.plan}</td>
                                <td onClick={() => setSelectedClient(client.name)}>{client.region}</td>
                                <td onClick={() => setSelectedClient(client.name)}>{client.renewal}</td>
                                <td>
                                  {hubspotId ? (
                                    <a 
                                      href={`https://app.hubspot.com/contacts/7615593/record/0-2/${encodeURIComponent(hubspotId)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="hubspot-button"
                                      onClick={(e) => e.stopPropagation()}
                                      title="View in HubSpot"
                                    >
                                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                                        <path d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067c0 .854.497 1.594 1.215 1.96v2.851a5.156 5.156 0 00-3.942 3.045l-6.138-4.39A2.82 2.82 0 006.75 4.94v-.037a2.82 2.82 0 00-2.82-2.82h-.036a2.82 2.82 0 00-2.82 2.82v.036a2.82 2.82 0 002.82 2.82h.036c.729 0 1.388-.283 1.888-.74l6.034 4.315a5.156 5.156 0 105.595 6.344 5.156 5.156 0 00.718-9.75zm-1.444 7.436a2.82 2.82 0 11.002-5.64 2.82 2.82 0 01-.002 5.64z"/>
                                      </svg>
                                      HubSpot
                                    </a>
                                  ) : (
                                    <span className="no-hubspot">-</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      )}

      {!selectedCSM && (
        <div className="csm-placeholder">
          <h2>Select a CSM to view their portfolio</h2>
          <p>Choose from the list on the left to see client details</p>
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