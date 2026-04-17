# Metric Trend Component Template

This template should be used for all new metric trend components (MAU, MAT, and future metrics from Snowflake).

## Component Structure

```tsx
import React, { useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts';
import './[METRIC]Trend.css';

interface [METRIC]TrendProps {
  data: Array<{ month: string; [metric]: number }>;
  contract[METRIC]?: number;
  height?: number;
}

const [METRIC]Trend: React.FC<[METRIC]TrendProps> = ({ data, contract[METRIC], height = 300 }) => {
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const { chartData, statistics } = useMemo(() => {
    // Data processing logic
    // 1. Sort by month
    // 2. Filter out current incomplete month
    // 3. Format for display (MMM 'YY)
    // 4. Calculate statistics:
    //    - Average
    //    - 12-Month Growth
    //    - 3/6/9-Month Growth
  }, [data]);

  // Handle click on data point to copy to clipboard
  const handleDataPointClick = (data: any) => {
    if (data && data.activePayload && data.activePayload[0]) {
      const [metric]Value = data.activePayload[0].payload.[metric];
      const month = data.activePayload[0].payload.displayMonth;
      
      // Build clipboard text to include month
      let clipboardText = `Month: ${month}, [METRIC]: ${[metric]Value.toLocaleString()}`;
      let displayText = `${month}: ${[metric]Value.toLocaleString()}`;
      
      if (contract[METRIC]) {
        const diff = [metric]Value - contract[METRIC];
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

  return (
    <div className="[metric]-trend-container">
      {/* Header */}
      <div className="[metric]-trend-header">
        <h3>[METRIC] Trend Analysis</h3>
      </div>

      {/* Statistics Cards - ABOVE the chart */}
      <div className="[metric]-statistics">
        {/* Card 1: Average */}
        <div className="stat-card">
          <span className="stat-label">Average [METRIC]</span>
          <span className="stat-value">{statistics.average.toLocaleString()}</span>
        </div>
        
        {/* Card 2: 12-Month Growth */}
        <div className="stat-card">
          <span className="stat-label">12-Month Growth</span>
          <span className={`stat-value ${parseFloat(statistics.growth12Month || '0') >= 0 ? 'growth-positive' : 'growth-negative'}`}>
            {statistics.growth12Month !== null ? `${statistics.growth12Month}%` : 'N/A'}
          </span>
        </div>
        
        {/* Card 3: Month-over-Month Trends (3, 6, 9 months in one card) */}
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
          <LineChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }} onClick={handleDataPointClick}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="displayMonth" angle={-45} textAnchor="end" height={60} />
            <YAxis tickFormatter={(value) => value.toLocaleString()} />
            <Tooltip content={<CustomTooltip />} />
            <Legend />
            
            {/* Contract Reference Line - ALWAYS RED */}
            {contract[METRIC] && (
              <ReferenceLine 
                y={contract[METRIC]} 
                stroke="red" 
                strokeDasharray="5 5"
                strokeWidth={2}
              />
            )}
            
            {/* Data Line - ALWAYS PURPLE (#8884d8) */}
            <Line 
              type="monotone" 
              dataKey="[metric]" 
              stroke="#8884d8" 
              strokeWidth={2}
              dot={{ r: 4 }}
              activeDot={{ r: 6 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
```

## Key Requirements

### Interactivity
1. **Click-to-Copy**: Clicking on any data point copies the value to clipboard
2. **Copy Format**: "Month: MMM 'YY, METRIC: value, OVERAGE: +diff" or "Month: MMM 'YY, METRIC: value, Difference: diff"
3. **Visual Feedback**: Green notification appears showing what was copied
4. **Auto-dismiss**: Notification disappears after 2 seconds

### Visual Consistency
1. **Line Color**: Always use `#8884d8` (purple) for the main data line
2. **Contract Line**: Always use `red` with dashed style for the contract reference line
3. **Growth Colors**: 
   - Positive growth: `#4caf50` (green)
   - Negative growth: `#f44336` (red)

### Layout Structure
1. **Cards Above Chart**: Statistics cards must appear ABOVE the chart, not below
2. **Three Cards**:
   - Average [Metric]
   - 12-Month Growth
   - Month-over-Month Trends (containing 3, 6, 9 month periods)
3. **No Extra Headers**: Don't add "Month-over-Month Trends" as a separate section below the chart

### Data Processing
1. **Filter Current Month**: Always exclude the current incomplete month
2. **Format Months**: Display as "MMM 'YY" (e.g., "Jan '24")
3. **Handle Missing Data**: Return 'N/A' when insufficient data for calculations

### Tooltip Content
1. Show the month and value
2. If contract value exists, show overage/difference
3. Format: 
   - OVERAGE: +X if over contract
   - (X) if under contract
   - (exactly on plan) if equal

### CSS Classes Pattern
- Container: `.[metric]-trend-container`
- Header: `.[metric]-trend-header`
- Statistics: `.[metric]-statistics`
- Reuse shared classes: `stat-card`, `stat-label`, `stat-value`, `mom-trends-table`, etc.

## Example Replacements for New Metric "DAU"

- `[METRIC]` → `DAU`
- `[metric]` → `dau`
- `contract[METRIC]` → `contractDAU`
- Component name: `DAUTrend`
- CSS file: `DAUTrend.css`

## Common Mistakes to Avoid
1. ❌ Don't put statistics below the chart
2. ❌ Don't use different colors for lines (always purple for data, red for contract)
3. ❌ Don't add extra headers like "Month-over-Month Trends" below the chart
4. ❌ Don't show current/avg/max in the header
5. ❌ Don't create separate cards for each growth period
6. ❌ Don't forget the contract reference line