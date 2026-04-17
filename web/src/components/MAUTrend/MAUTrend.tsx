import React, { useState, useEffect, useCallback } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts';
import './MAUTrend.css';

interface MAUDataPoint {
  month: string;
  mau: number;
  env?: string;
}

interface MAUTrendProps {
  vendorId: string;
  clientName: string;
  currentMAU?: number;
  contractMAU?: number; // Contract MAU value for red line
  dataSource?: 'database' | 'snowflake';
  trendData?: MAUDataPoint[]; // Optional trend data from CSV
}

export const MAUTrend: React.FC<MAUTrendProps> = ({ 
  vendorId, 
  clientName, 
  currentMAU,
  contractMAU,
  dataSource = 'database',
  trendData: propTrendData
}) => {
  const [trendData, setTrendData] = useState<MAUDataPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTrend, setShowTrend] = useState(false);
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const [isUsingMockData, setIsUsingMockData] = useState(false);
  
  // Debug: Log vendor ID on component mount and when it changes
  useEffect(() => {
    console.log('MAUTrend mounted/updated with vendorId:', vendorId);
    console.log('MAUTrend clientName:', clientName);
    console.log('MAUTrend currentMAU:', currentMAU);
  }, [vendorId, clientName, currentMAU]);

  const generateMockTrendData = useCallback((): MAUDataPoint[] => {
    const months = [];
    const currentDate = new Date();
    
    for (let i = 11; i >= 0; i--) {
      const date = new Date(currentDate);
      date.setMonth(date.getMonth() - i);
      
      const monthStr = date.toISOString().slice(0, 7); // YYYY-MM format
      const baseMAU = currentMAU || 1000;
      const variation = Math.random() * 0.2 - 0.1; // ±10% variation
      const growthFactor = 1 + (11 - i) * 0.02; // 2% monthly growth
      
      months.push({
        month: monthStr,
        mau: Math.round(baseMAU * growthFactor * (1 + variation))
      });
    }
    
    return months;
  }, [currentMAU]);

  const filterOutCurrentMonth = useCallback((data: MAUDataPoint[]): MAUDataPoint[] => {
    // Get current year and month
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1; // getMonth() returns 0-11
    const currentMonthStr = `${currentYear}-${currentMonth.toString().padStart(2, '0')}`;
    
    // Filter out any data points from the current month
    const filteredData = data.filter(point => {
      return point.month < currentMonthStr;
    });
    
    console.log(`MAUTrend: Filtered out current month (${currentMonthStr}). Showing ${filteredData.length} complete months.`);
    return filteredData;
  }, []);

  const loadMAUTrendData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      // Log what vendor ID we're using
      console.log('MAUTrend: Loading data for vendor:', vendorId);
      console.log('MAUTrend: Client name:', clientName);
      
      // First check if we have data from props (from CSV)
      if (propTrendData && Array.isArray(propTrendData) && propTrendData.length > 0) {
        console.log('MAUTrend: Using trend data from CSV props:', propTrendData.length, 'data points');
        const filteredData = filterOutCurrentMonth(propTrendData);
        console.log('MAUTrend: Data preview:', filteredData.slice(-3)); // Show last 3 months
        setTrendData(filteredData);
        setIsUsingMockData(false);
        setShowTrend(true);
        return;
      } else if (propTrendData && !Array.isArray(propTrendData)) {
        console.warn('MAUTrend: propTrendData is not an array, got:', typeof propTrendData, propTrendData);
      }
      
      // Then check if we have real data in local storage
      const storedMAUData = localStorage.getItem(`mau_data_${vendorId}`);
      
      if (storedMAUData) {
        console.log('MAUTrend: Found stored Snowflake data for vendor:', vendorId);
        const realData = JSON.parse(storedMAUData);
        const filteredData = filterOutCurrentMonth(realData);
        console.log('MAUTrend: Loaded data points:', filteredData.length);
        console.log('MAUTrend: Data preview:', filteredData.slice(-3)); // Show last 3 months
        setTrendData(filteredData);
        setIsUsingMockData(false);
        setShowTrend(true);
      } else {
        console.log('MAUTrend: No stored data found for vendor:', vendorId);
        
        // Check if there's data with a different vendor ID format
        const allKeys = Object.keys(localStorage).filter(key => key.startsWith('mau_data_'));
        console.log('MAUTrend: Available MAU data keys in localStorage:', allKeys);
        
        // Fall back to mock data
        console.log('MAUTrend: Using mock data for vendor:', vendorId);
        const mockData = filterOutCurrentMonth(generateMockTrendData());
        setTrendData(mockData);
        setIsUsingMockData(true);
        setShowTrend(true);
      }
    } catch (err) {
      console.error('MAUTrend: Error loading data:', err);
      setError('Failed to load MAU trend data');
    } finally {
      setLoading(false);
    }
  }, [vendorId, clientName, propTrendData, generateMockTrendData, filterOutCurrentMonth]);

  useEffect(() => {
    // Always show mock data for testing
    // Remove this check once Snowflake is properly configured
    loadMAUTrendData();
  }, [vendorId, dataSource, loadMAUTrendData]);

  const formatMonth = (month: string) => {
    // The month string represents the usage FOR that month
    // So 2025-08 means August 2025 usage (not July)
    // Just parse it directly without adjustment
    const [year, monthNum] = month.split('-');
    const date = new Date(parseInt(year), parseInt(monthNum) - 1, 1);
    return date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
  };

  const calculateGrowth = () => {
    if (trendData.length < 2) return null;
    
    const firstMAU = trendData[0].mau;
    const lastMAU = trendData[trendData.length - 1].mau;
    const growth = ((lastMAU - firstMAU) / firstMAU) * 100;
    
    return growth.toFixed(1);
  };
  
  const calculateMoMGrowth = (months: number) => {
    if (trendData.length < months + 1) return null;
    
    // Get the last N months of data
    const relevantData = trendData.slice(-months - 1);
    let totalGrowth = 0;
    let validMonths = 0;
    
    // Calculate month-over-month growth for each pair
    for (let i = 1; i < relevantData.length; i++) {
      const prevMonth = relevantData[i - 1].mau;
      const currMonth = relevantData[i].mau;
      
      if (prevMonth > 0) {
        const monthGrowth = ((currMonth - prevMonth) / prevMonth) * 100;
        totalGrowth += monthGrowth;
        validMonths++;
      }
    }
    
    if (validMonths === 0) return null;
    
    // Return average MoM growth
    return (totalGrowth / validMonths).toFixed(1);
  };

  const calculateAverage = () => {
    if (trendData.length === 0) return 0;
    
    const sum = trendData.reduce((acc, point) => acc + point.mau, 0);
    return Math.round(sum / trendData.length);
  };

  const handleDataPointClick = (data: any) => {
    if (data && data.activePayload && data.activePayload[0]) {
      const mauValue = data.activePayload[0].payload.mau;
      const month = data.activePayload[0].payload.month;
      
      // Build clipboard text to include month
      let clipboardText = `Month: ${formatMonth(month)}, MAU: ${mauValue.toLocaleString()}`;
      let displayText = `${formatMonth(month)}: ${mauValue.toLocaleString()}`;
      
      if (contractMAU) {
        const diff = mauValue - contractMAU;
        if (diff > 0) {
          clipboardText += `, OVERAGE: +${diff.toLocaleString()}`;
          displayText += ` (OVERAGE: +${diff.toLocaleString()})`;
        } else if (diff < 0) {
          clipboardText += `, Difference: ${diff.toLocaleString()}`;
          displayText += ` (${diff.toLocaleString()})`;
        } else {
          clipboardText += `, Difference: 0 (exactly on plan)`;
          displayText += ` (exactly on plan)`;
        }
      }
      
      navigator.clipboard.writeText(clipboardText).then(() => {
        setCopiedValue(displayText);
        setTimeout(() => setCopiedValue(null), 2000);
      });
    }
  };

  // Temporarily disabled for testing - re-enable when Snowflake is configured
  // if (dataSource !== 'snowflake') {
  //   return null;
  // }
  
  // Add debug function to window for testing
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).injectMAUData = (vendorId: string, data: MAUDataPoint[]) => {
        localStorage.setItem(`mau_data_${vendorId}`, JSON.stringify(data));
        console.log(`MAU data injected for vendor ${vendorId}. Refresh the page to see changes.`);
      };
      
      (window as any).checkMAUData = () => {
        const keys = Object.keys(localStorage).filter(key => key.startsWith('mau_data_'));
        console.log('Available MAU data in localStorage:', keys);
        keys.forEach(key => {
          const data = JSON.parse(localStorage.getItem(key) || '[]');
          console.log(`${key}: ${data.length} data points`);
          if (data.length > 0) {
            console.log(`  First: ${data[0].month} = ${data[0].mau}`);
            console.log(`  Last: ${data[data.length-1].month} = ${data[data.length-1].mau}`);
          }
        });
      };
    }
  }, []);

  return (
    <div className="mau-trend-container">
      <div className="mau-trend-header">
        <div>
          <h3>
            MAU Trend Analysis
            {/* Debug: Show vendor ID */}
            <span style={{ fontSize: '10px', color: '#999', marginLeft: '10px' }}>
              {vendorId ? `(${vendorId.substring(0, 8)}...)` : '(no vendor ID)'}
            </span>
          </h3>
          {/* Breach Status Indicator */}
          {contractMAU && trendData.length > 0 && (
            <div className="mau-breach-status">
              {trendData[trendData.length - 1].mau > contractMAU ? (
                <span className="breach-badge breaching">
                  ⚠️ Breaching (MAU exceeds plan)
                </span>
              ) : (
                <span className="breach-badge within">
                  ✓ Within plan
                </span>
              )}
            </div>
          )}
        </div>
        {isUsingMockData && (
          <div className="mock-data-indicator">
            ⚠️ Showing simulated data
          </div>
        )}
        <button 
          className="export-icon-btn"
          onClick={() => {
            // Export trend data as CSV
            const csv = trendData.map(d => `${d.month},${d.mau}`).join('\n');
            const blob = new Blob([`Month,MAU\n${csv}`], { type: 'text/csv' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${clientName}_mau_trend.csv`;
            a.click();
          }}
          title="Export Trend Data"
        >
          📥
        </button>
      </div>

      {loading && (
        <div className="loading-message">Loading MAU trend data...</div>
      )}

      {error && (
        <div className="error-message">{error}</div>
      )}

      {showTrend && trendData.length > 0 && (
        <>
          <div className="mau-statistics">
            <div className="stat-card">
              <span className="stat-label">Average MAU</span>
              <span className="stat-value">{calculateAverage().toLocaleString()}</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">12-Month Growth</span>
              <span className={`stat-value ${parseFloat(calculateGrowth() || '0') >= 0 ? 'growth-positive' : 'growth-negative'}`}>
                {calculateGrowth() !== null ? `${calculateGrowth()}%` : 'N/A'}
              </span>
            </div>
            <div className="stat-card mom-trends-card">
              <span className="stat-label">Month-over-Month Trends</span>
              <div className="mom-trends-table">
                <div className="mom-trend-row">
                  <span className="mom-period">3-Month</span>
                  <span className={`mom-value ${parseFloat(calculateMoMGrowth(3) || '0') >= 0 ? 'growth-positive' : 'growth-negative'}`}>
                    {calculateMoMGrowth(3) !== null ? `${parseFloat(calculateMoMGrowth(3) || '0') > 0 ? '+' : ''}${calculateMoMGrowth(3)}%` : 'N/A'}
                  </span>
                </div>
                <div className="mom-trend-row">
                  <span className="mom-period">6-Month</span>
                  <span className={`mom-value ${parseFloat(calculateMoMGrowth(6) || '0') >= 0 ? 'growth-positive' : 'growth-negative'}`}>
                    {calculateMoMGrowth(6) !== null ? `${parseFloat(calculateMoMGrowth(6) || '0') > 0 ? '+' : ''}${calculateMoMGrowth(6)}%` : 'N/A'}
                  </span>
                </div>
                <div className="mom-trend-row">
                  <span className="mom-period">9-Month</span>
                  <span className={`mom-value ${parseFloat(calculateMoMGrowth(9) || '0') >= 0 ? 'growth-positive' : 'growth-negative'}`}>
                    {calculateMoMGrowth(9) !== null ? `${parseFloat(calculateMoMGrowth(9) || '0') > 0 ? '+' : ''}${calculateMoMGrowth(9)}%` : 'N/A'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="chart-container">
            {copiedValue && (
              <div className="copied-notification">
                📋 Copied: {copiedValue}
              </div>
            )}
            <ResponsiveContainer width="100%" height={300}>
              <LineChart
                data={trendData}
                margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                onClick={handleDataPointClick}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis 
                  dataKey="month" 
                  tickFormatter={formatMonth}
                  angle={-45}
                  textAnchor="end"
                  height={60}
                />
                <YAxis 
                  tickFormatter={(value) => value.toLocaleString()}
                  domain={[0, contractMAU && contractMAU > Math.max(...trendData.map(d => d.mau)) ? contractMAU * 1.1 : 'auto']}
                />
                <Tooltip 
                  labelFormatter={(label) => `Month: ${formatMonth(label as string)}`}
                  formatter={(value: number) => {
                    let displayValue = value.toLocaleString();
                    if (contractMAU) {
                      const diff = value - contractMAU;
                      if (diff > 0) {
                        displayValue += ` (OVERAGE: +${diff.toLocaleString()})`;
                      } else if (diff < 0) {
                        displayValue += ` (${diff.toLocaleString()})`;
                      } else {
                        displayValue += ` (exactly on plan)`;
                      }
                    }
                    return [displayValue, 'MAU'];
                  }}
                />
                <Legend 
                  payload={[
                    { value: 'Monthly Active Users', type: 'line' as const, color: '#8884d8' },
                    ...(contractMAU ? [{ value: `Plan: ${contractMAU.toLocaleString()}`, type: 'line' as const, color: 'red' }] : [])
                  ]}
                />
                {/* Contract line - shows what client is paying for */}
                {contractMAU && (
                  <ReferenceLine 
                    y={contractMAU} 
                    stroke="red" 
                    strokeDasharray="5 5"
                    strokeWidth={2}
                  />
                )}
                <Line 
                  type="monotone" 
                  dataKey="mau" 
                  stroke="#8884d8" 
                  strokeWidth={2}
                  dot={{ r: 4, cursor: 'pointer' }}
                  activeDot={{ r: 6, cursor: 'pointer' }}
                  name="Monthly Active Users"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  );
};