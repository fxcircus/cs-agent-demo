import React, { useMemo } from 'react';
import {
  BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer
} from 'recharts';
import { DashboardData } from '../../types';
import './Dashboard.css';

interface DashboardProps {
  data: DashboardData | null;
  onIndustryClick?: (industry: string) => void;
  onRegionClick?: (region: string) => void;
  onPlanClick?: (plan: string) => void;
  onCsmClick?: (csm: string) => void;
  onMetricClick?: (metric: string) => void;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#82CA9D'];

export const Dashboard: React.FC<DashboardProps> = ({ data, onIndustryClick, onRegionClick, onPlanClick, onCsmClick, onMetricClick }) => {
  const regionalData = useMemo(() => {
    if (!data) return [];
    return Object.entries(data.regional_distribution).map(([name, value]) => ({
      name,
      value
    }));
  }, [data]);

  const planData = useMemo(() => {
    if (!data) return [];
    return Object.entries(data.plan_distribution).map(([name, value]) => ({
      name,
      value
    }));
  }, [data]);

  const industryData = useMemo(() => {
    if (!data || !data.industry_distribution) return [];
    const entries = Object.entries(data.industry_distribution)
      .filter(([name, value]) => name && value > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, value]) => ({ name, value }));
    console.log('Industry data:', entries);
    return entries;
  }, [data]);

  const csmData = useMemo(() => {
    if (!data || !data.csm_distribution) return [];
    const entries = Object.entries(data.csm_distribution)
      .filter(([name, value]) => name && value > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, value]) => ({ name, value }));
    console.log('CSM data:', entries);
    return entries;
  }, [data]);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(value);
  };

  if (!data) {
    return (
      <div className="dashboard-empty">
        <h2>Welcome to CS Agent Dashboard</h2>
        <p>Please upload a CSV file to view analytics</p>
      </div>
    );
  }

  return (
    <div className="dashboard">
      {/* Summary Cards */}
      <div className="summary-cards">
        <div className="card card-primary">
          <h3>Total Clients</h3>
          <div className="card-value">{data.summary.total_clients}</div>
        </div>
        <div className="card card-danger">
          <h3>Breaching Clients</h3>
          <div className="card-value">{data.summary.breaching_clients}</div>
        </div>
        <div className="card card-warning">
          <h3>Breach Rate</h3>
          <div className="card-value">{data.summary.breach_percentage}%</div>
        </div>
        <div className="card card-success">
          <h3>Total ARR</h3>
          <div className="card-value">{formatCurrency(data.summary.total_arr)}</div>
        </div>
      </div>

      {/* Charts */}
      <div className="charts-grid">
        {/* Regional Distribution */}
        <div className="chart-container">
          <h3>Regional Distribution 
            <span className="help-icon" title="Click on a region segment to view filtered results for that region">
              ?
              <span className="help-tooltip">📊 Click on a region to view filtered results</span>
            </span>
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={regionalData}
                cx="40%"
                cy="50%"
                labelLine={false}
                outerRadius={80}
                fill="#8884d8"
                dataKey="value"
                onClick={(data) => {
                  if (onRegionClick) {
                    onRegionClick(data.name);
                  }
                }}
                style={{ cursor: onRegionClick ? 'pointer' : 'default' }}
              >
                {regionalData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend 
                verticalAlign="middle" 
                align="right"
                layout="vertical"
                wrapperStyle={{ 
                  paddingLeft: '20px',
                  cursor: onRegionClick ? 'pointer' : 'default'
                }}
                onClick={(data) => {
                  if (onRegionClick && data.value) {
                    onRegionClick(data.value);
                  }
                }}
                formatter={(value, entry) => {
                  const percentage = entry.payload 
                    ? ((entry.payload.value / regionalData.reduce((sum, item) => sum + item.value, 0)) * 100).toFixed(0)
                    : '0';
                  return (
                    <span style={{ fontSize: '14px' }}>
                      {value} ({percentage}%)
                    </span>
                  );
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Plan Distribution */}
        <div className="chart-container">
          <h3>Plan Distribution 
            <span className="help-icon" title="Click on a plan bar to view filtered results for that plan type">
              ?
              <span className="help-tooltip">📊 Click on a plan to view filtered results</span>
            </span>
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart 
              data={planData}
              onClick={(e) => {
                if (e && e.activeLabel && onPlanClick) {
                  onPlanClick(e.activeLabel);
                }
              }}
              style={{ cursor: onPlanClick ? 'pointer' : 'default' }}
            >
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="value" fill="#0088FE" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Industry Segmentation */}
        <div className="chart-container">
          <h3>Top Industries 
            <span className="help-icon" title="Click on an industry bar to view filtered results for that industry">
              ?
              <span className="help-tooltip">📊 Click on an industry to view filtered results</span>
            </span>
          </h3>
          {industryData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart 
                data={industryData}
                onClick={(e) => {
                  if (e && e.activeLabel && onIndustryClick) {
                    onIndustryClick(e.activeLabel);
                  }
                }}
                style={{ cursor: 'pointer' }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis 
                  dataKey="name" 
                  angle={-45}
                  textAnchor="end"
                  height={100}
                />
                <YAxis />
                <Tooltip />
                <Bar dataKey="value" fill="#00C49F" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div style={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#718096' }}>
              No industry data available
            </div>
          )}
        </div>

        {/* CSM Portfolio */}
        <div className="chart-container">
          <h3>CSM Portfolio Distribution 
            <span className="help-icon" title="Click on a CSM bar to view filtered results for that Customer Success Manager">
              ?
              <span className="help-tooltip">📊 Click on a CSM to view filtered results</span>
            </span>
          </h3>
          {csmData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart 
                data={csmData}
                onClick={(e) => {
                  if (e && e.activeLabel && onCsmClick) {
                    onCsmClick(e.activeLabel);
                  }
                }}
                style={{ cursor: 'pointer' }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis 
                  dataKey="name"
                  angle={-45}
                  textAnchor="end"
                  height={100}
                />
                <YAxis />
                <Tooltip />
                <Bar dataKey="value" fill="#FFBB28" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div style={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#718096' }}>
              No CSM data available
            </div>
          )}
        </div>
      </div>

      {/* Top Overages Table */}
      <div className="overages-section">
        <h3>Top Metric Overages 
          <span className="help-icon" title="Click on a metric row to view all clients breaching that specific metric">
            ?
            <span className="help-tooltip">📊 Click on a metric to view breaching clients</span>
          </span>
        </h3>
        <table className="overages-table">
          <thead>
            <tr>
              <th>Metric</th>
              <th>Breaching Clients</th>
              <th>Breach Rate</th>
            </tr>
          </thead>
          <tbody>
            {data.top_overages.map(([metric, breach]) => (
              <tr 
                key={metric}
                onClick={() => onMetricClick && onMetricClick(metric)}
                style={{ cursor: onMetricClick ? 'pointer' : 'default' }}
                className="metric-row"
              >
                <td>{metric}</td>
                <td>{breach.count}</td>
                <td>{breach.percentage}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};