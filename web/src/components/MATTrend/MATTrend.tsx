import React, { useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts';
import './MATTrend.css';

interface MATTrendProps {
  data: Array<{ month: string; mat: number }>;
  contractMAT?: number;
  height?: number;
}

const MATTrend: React.FC<MATTrendProps> = ({ data, contractMAT, height = 300 }) => {
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  
  // Debug the contract value
  console.log('MATTrend - contractMAT:', contractMAT, 'type:', typeof contractMAT);
  
  const { chartData, statistics } = useMemo(() => {
    if (!data || !Array.isArray(data) || data.length === 0) {
      if (data && !Array.isArray(data)) {
        console.warn('MATTrend: data prop is not an array, got:', typeof data, data);
      }
      return { 
        chartData: [], 
        statistics: {
          average: 0,
          growth12Month: null,
          growth3Month: null,
          growth6Month: null,
          growth9Month: null
        }
      };
    }

    // Sort data by month
    const sortedData = [...data].sort((a, b) => a.month.localeCompare(b.month));
    
    // Filter out current incomplete month
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    const currentMonthStr = `${currentYear}-${currentMonth.toString().padStart(2, '0')}`;
    
    console.log('Filtering MAT data - current month:', currentMonthStr);
    console.log('All data points:', sortedData.map(p => `${p.month}: ${p.mat}`));
    
    const completeMonths = sortedData.filter(point => point.month < currentMonthStr);
    console.log('Complete months only:', completeMonths.map(p => `${p.month}: ${p.mat}`));
    
    // Format data for chart (convert YYYY-MM to MMM 'YY)
    const formattedData = completeMonths.map(point => {
      const [year, month] = point.month.split('-');
      const date = new Date(parseInt(year), parseInt(month) - 1);
      const monthName = date.toLocaleDateString('en-US', { month: 'short' });
      const yearSuffix = `'${year.slice(2)}`;
      
      return {
        ...point,
        displayMonth: `${monthName} ${yearSuffix}`,
        mat: point.mat || 0
      };
    });

    // Calculate statistics
    const calculateGrowth = (months: number) => {
      if (completeMonths.length < months + 1) return null;
      
      const currentIndex = completeMonths.length - 1;
      const compareIndex = currentIndex - months;
      
      const currentValue = completeMonths[currentIndex].mat;
      const compareValue = completeMonths[compareIndex].mat;
      
      if (compareValue === 0) return null;
      
      const growth = ((currentValue - compareValue) / compareValue) * 100;
      return growth.toFixed(1);
    };

    // Calculate average
    const avg = completeMonths.reduce((sum, point) => sum + point.mat, 0) / completeMonths.length;

    // Calculate 12-month growth
    const growth12Month = completeMonths.length >= 12 ? calculateGrowth(11) : null;

    return {
      chartData: formattedData,
      statistics: {
        average: Math.round(avg),
        growth12Month,
        growth3Month: calculateGrowth(3),
        growth6Month: calculateGrowth(6),
        growth9Month: calculateGrowth(9)
      }
    };
  }, [data]);

  // Format month for display
  const formatMonth = (month: string) => {
    return month; // Already formatted as MMM 'YY
  };

  // Handle click on data point to copy to clipboard
  const handleDataPointClick = (data: any) => {
    if (data && data.activePayload && data.activePayload[0]) {
      const matValue = data.activePayload[0].payload.mat;
      const month = data.activePayload[0].payload.displayMonth;
      
      // Build clipboard text to include month
      let clipboardText = `Month: ${month}, MAT: ${matValue.toLocaleString()}`;
      let displayText = `${month}: ${matValue.toLocaleString()}`;
      
      if (contractMAT) {
        const diff = matValue - contractMAT;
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

  // Custom tooltip component
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const value = payload[0].value;
      let displayValue = value.toLocaleString();
      
      if (contractMAT) {
        const diff = value - contractMAT;
        if (diff > 0) {
          displayValue += ` (OVERAGE: +${diff.toLocaleString()})`;
        } else if (diff < 0) {
          displayValue += ` (${diff.toLocaleString()})`;
        } else {
          displayValue += ` (exactly on plan)`;
        }
      }
      
      return (
        <div className="mat-custom-tooltip">
          <p className="label">Month: {label}</p>
          <p className="value">MAT: {displayValue}</p>
        </div>
      );
    }
    return null;
  };

  if (!data || !Array.isArray(data) || data.length === 0) {
    return <div className="mat-trend-container">No MAT data available</div>;
  }

  return (
    <div className="mat-trend-container">
      <div className="mat-trend-header">
        <h3>MAT Trend Analysis</h3>
      </div>

      {/* Statistics Cards - Above the chart like MAU */}
      <div className="mat-statistics">
        <div className="stat-card">
          <span className="stat-label">Average MAT</span>
          <span className="stat-value">{statistics.average.toLocaleString()}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">12-Month Growth</span>
          <span className={`stat-value ${parseFloat(statistics.growth12Month || '0') >= 0 ? 'growth-positive' : 'growth-negative'}`}>
            {statistics.growth12Month !== null ? `${statistics.growth12Month}%` : 'N/A'}
          </span>
        </div>
        <div className="stat-card mom-trends-card">
          <span className="stat-label">Month-over-Month Trends</span>
          <div className="mom-trends-table">
            <div className="mom-trend-row">
              <span className="mom-period">3-Month</span>
              <span className={`mom-value ${parseFloat(statistics.growth3Month || '0') >= 0 ? 'growth-positive' : 'growth-negative'}`}>
                {statistics.growth3Month !== null ? `${parseFloat(statistics.growth3Month || '0') > 0 ? '+' : ''}${statistics.growth3Month}%` : 'N/A'}
              </span>
            </div>
            <div className="mom-trend-row">
              <span className="mom-period">6-Month</span>
              <span className={`mom-value ${parseFloat(statistics.growth6Month || '0') >= 0 ? 'growth-positive' : 'growth-negative'}`}>
                {statistics.growth6Month !== null ? `${parseFloat(statistics.growth6Month || '0') > 0 ? '+' : ''}${statistics.growth6Month}%` : 'N/A'}
              </span>
            </div>
            <div className="mom-trend-row">
              <span className="mom-period">9-Month</span>
              <span className={`mom-value ${parseFloat(statistics.growth9Month || '0') >= 0 ? 'growth-positive' : 'growth-negative'}`}>
                {statistics.growth9Month !== null ? `${parseFloat(statistics.growth9Month || '0') > 0 ? '+' : ''}${statistics.growth9Month}%` : 'N/A'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="chart-container">
        {copiedValue && (
          <div className="copied-notification">
            Copied: {copiedValue}
          </div>
        )}
        <ResponsiveContainer width="100%" height={height}>
          <LineChart
            data={chartData}
            margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
            onClick={handleDataPointClick}
          >
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis 
              dataKey="displayMonth" 
              tickFormatter={formatMonth}
              angle={-45}
              textAnchor="end"
              height={60}
            />
            <YAxis 
              tickFormatter={(value) => value.toLocaleString()}
              domain={[0, contractMAT && contractMAT > Math.max(...chartData.map(d => d.mat)) ? contractMAT * 1.1 : 'auto']}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend 
              payload={[
                { value: 'Monthly Active Tenants', type: 'line' as const, color: '#8884d8' },
                ...(contractMAT ? [{ value: `Plan: ${contractMAT?.toLocaleString() || 'N/A'}`, type: 'line' as const, color: 'red' }] : [])
              ]}
            />
            
            {/* Contract reference line - RED like MAU */}
            {contractMAT && (
              <ReferenceLine 
                y={contractMAT} 
                stroke="red" 
                strokeDasharray="5 5"
                strokeWidth={2}
              />
            )}
            
            {/* MAT line - PURPLE like MAU */}
            <Line 
              type="monotone" 
              dataKey="mat" 
              stroke="#8884d8" 
              strokeWidth={2}
              dot={{ r: 4 }}
              activeDot={{ r: 6 }}
              name="Monthly Active Tenants"
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default MATTrend;