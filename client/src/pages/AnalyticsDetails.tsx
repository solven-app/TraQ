import React, { useState, useEffect } from 'react';
import {
  LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import { TrendingUp, Clock, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { format, parseISO, getDate, subDays } from 'date-fns';
import { useNavigate } from 'react-router-dom';
import { useTimezone } from '../context/TimezoneContext';
import { getTodayInUserTimezone } from '../utils/timezone';

const PERIODS = [
  { value: '0', label: 'Today' },
  { value: '7', label: '7 Days' },
  { value: '30', label: '30 Days' },
  { value: '90', label: '90 Days' },
];

interface TooltipPayload {
  dataKey: string;
  value: number;
  color: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayload[];
  label?: string;
  showPrevious: boolean;
  type?: 'points' | 'hours' | 'efficiency';
  period?: string;
}

const CustomTooltip: React.FC<CustomTooltipProps> = ({ active, payload, label, showPrevious, type = 'points', period = '7' }) => {
  if (!active || !payload || !payload.length) return null;
  
  const currentData = payload.find(p => p.dataKey === 'current');
  const previousData = payload.find(p => p.dataKey === 'previous');
  
  const formatDate = (dateStr: string) => {
    try {
      return format(parseISO(dateStr), 'MMM d, yyyy');
    } catch {
      return dateStr;
    }
  };
  
  const getPreviousDate = (currentDateStr: string, period: string) => {
    try {
      const currentDate = parseISO(currentDateStr);
      const daysBack = period === '0' ? 1 : parseInt(period) || 30;
      return format(subDays(currentDate, daysBack), 'MMM d, yyyy');
    } catch {
      return '';
    }
  };
  
  const unit = type === 'hours' ? 'hrs' : type === 'efficiency' ? 'pts/hr' : 'pts';
  
  return (
    <div style={{
      background: '#1e293b',
      border: 'none',
      borderRadius: 12,
      padding: '12px 16px',
      boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
    }}>
      <p style={{ margin: '0 0 8px', color: '#94a3b8', fontSize: 12 }}>{formatDate(label || '')}</p>
      {currentData && (
        <p style={{ margin: '4px 0', color: '#6366f1', fontSize: 14, fontWeight: 600 }}>
          Current: {currentData.value.toFixed(1)} {unit}
        </p>
      )}
      {showPrevious && (
        <p style={{ margin: '4px 0', color: '#fcd34d', fontSize: 14 }}>
          {getPreviousDate(label || '', period)}: {(previousData?.value || 0).toFixed(1)} {unit}
        </p>
      )}
    </div>
  );
};

const API_URL = 'http://localhost:3001/api';

interface CompareData {
  date: string;
  current: number;
  previous: number;
}

async function fetchJsonArray(url: string): Promise<unknown[]> {
  const r = await fetch(url, { credentials: 'include' });
  const data = await r.json();
  return Array.isArray(data) ? data : [];
}

export default function AnalyticsDetails() {

  const getChartData = (data: CompareData[]) => {
    if (period === '0' && data.length === 1) {
      // pad with an empty previous item just to draw a line
      return [{ date: 'Yesterday', current: 0, previous: 0 }, data[0]];
    }
    return data;
  };

  const navigate = useNavigate();
  const { timezone, loading: tzLoading } = useTimezone();
  const [period, setPeriod] = useState('7');
  const [loading, setLoading] = useState(true);
  const [showPrevious, setShowPrevious] = useState(true);
  
  const [trendData, setTrendData] = useState<CompareData[]>([]);
  const [timeData, setTimeData] = useState<CompareData[]>([]);
  const [efficiencyData, setEfficiencyData] = useState<CompareData[]>([]);

  const todayString = getTodayInUserTimezone(timezone);

  const formatXAxis = (dateStr: string) => {
    if (period === '0') {
      if (dateStr === 'Today') return 'Today';
      if (dateStr === 'Yesterday') return 'Yesterday';
      return todayString;
    }
    const date = parseISO(dateStr);
    if (Number.isNaN(date.getTime())) return dateStr;
    const dayOfMonth = getDate(date);
    
    if (period === '7') return format(date, 'EEE');
    if (period === '30') {
      if ([1, 5, 10, 15, 20, 25, 30].includes(dayOfMonth)) return dayOfMonth.toString();
      return '';
    }
    if (period === '90') {
      if ([1, 10, 20, 30, 40, 50, 60, 70, 80, 90].includes(dayOfMonth)) return dayOfMonth.toString();
      return '';
    }
    return format(date, 'MMM');
  };

  const fetchAllData = async () => {
    setLoading(true);
    const tz = encodeURIComponent(timezone);
    try {
      const [trend, time, efficiency] = await Promise.all([
        fetchJsonArray(`${API_URL}/analytics/productivity-trend-compare?period=${period}&timezone=${tz}`),
        fetchJsonArray(`${API_URL}/analytics/time-trend-compare?period=${period}&timezone=${tz}`),
        fetchJsonArray(`${API_URL}/analytics/efficiency-trend-compare?period=${period}&timezone=${tz}`),
      ]);

      setTrendData(trend as CompareData[]);
      setTimeData(time as CompareData[]);
      setEfficiencyData(efficiency as CompareData[]);
    } catch (error) {
      console.error('Failed to fetch analytics:', error);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (tzLoading) return;
    fetchAllData();
  }, [period, timezone, tzLoading]);

  const calculateChange = (current: number, previous: number) => {
    if (previous === 0) {
      if (current === 0) return null;
      return ((current - previous) / 1 * 100).toFixed(1);
    }
    return ((current - previous) / previous * 100).toFixed(1);
  };

  const currentPoints = trendData.reduce((sum, d) => sum + (d.current || 0), 0);
  const previousPoints = trendData.reduce((sum, d) => sum + (d.previous || 0), 0);
  
  const currentHours = timeData.reduce((sum, d) => sum + (d.current || 0), 0);
  const previousHours = timeData.reduce((sum, d) => sum + (d.previous || 0), 0);

  const currentEfficiency = efficiencyData.reduce((sum, d) => sum + (d.current || 0), 0);
  const previousEfficiency = efficiencyData.reduce((sum, d) => sum + (d.previous || 0), 0);

  if (loading) {
    return (
      <div>
        <div className="page-header">
          <h1>Analytics Details</h1>
          <p>Detailed view with period comparison</p>
        </div>
        <div className="loading"></div>
      </div>
    );
  }

  const hasData = trendData.length > 0;

  if (!hasData) {
    return (
      <div>
        <div className="page-header">
          <h1>Analytics Details</h1>
          <p>Detailed view with period comparison</p>
        </div>
        <div className="empty-state-container" style={{ maxWidth: 400, margin: '40px auto' }}>
          <div className="empty-state-illustration">
            <div className="empty-state-icon">
              <TrendingUp size={40} />
            </div>
          </div>
          <h3>No data yet</h3>
          <p>Start tracking your tasks and logging time to see your analytics</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button className="back-button" onClick={() => navigate('/analytics')}>
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1>Analytics Details</h1>
            <p>Detailed view with period comparison</p>
          </div>
        </div>
      </div>

      <div className="details-header">
        <div className="period-tabs">
          {PERIODS.map(p => (
            <button
              key={p.value}
              className={`period-tab ${period === p.value ? 'active' : ''}`}
              onClick={() => setPeriod(p.value)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <button 
          className="toggle-previous-btn"
          onClick={() => setShowPrevious(!showPrevious)}
        >
          {showPrevious ? <Eye size={18} /> : <EyeOff size={18} />}
          <span>{showPrevious ? 'Hide' : 'Show'} Previous</span>
        </button>
      </div>

      <div className="comparison-summary">
        <div className="comparison-item">
          <span className="comparison-label" style={{ position: 'relative', cursor: 'help' }}>
            Points
            <span className="comparison-tooltip">
              Current: {currentPoints.toFixed(0)} pts<br />
              Previous: {previousPoints.toFixed(0)} pts
            </span>
          </span>
          <span className={`comparison-value ${parseFloat(calculateChange(currentPoints, previousPoints) || '0') >= 0 ? 'positive' : 'negative'}`}>
            {calculateChange(currentPoints, previousPoints) !== null
              ? `${parseFloat(calculateChange(currentPoints, previousPoints)!) >= 0 ? '↑' : '↓'} ${Math.abs(parseFloat(calculateChange(currentPoints, previousPoints)!))}%`
              : `${currentPoints.toFixed(0)} pts`}
          </span>
        </div>
        <div className="comparison-item">
          <span className="comparison-label" style={{ position: 'relative', cursor: 'help' }}>
            Hours
            <span className="comparison-tooltip">
              Current: {currentHours.toFixed(1)} hrs<br />
              Previous: {previousHours.toFixed(1)} hrs
            </span>
          </span>
          <span className={`comparison-value ${parseFloat(calculateChange(currentHours, previousHours) || '0') >= 0 ? 'positive' : 'negative'}`}>
            {calculateChange(currentHours, previousHours) !== null
              ? `${parseFloat(calculateChange(currentHours, previousHours)!) >= 0 ? '↑' : '↓'} ${Math.abs(parseFloat(calculateChange(currentHours, previousHours)!))}%`
              : `${currentHours.toFixed(1)} hrs`}
          </span>
        </div>
        <div className="comparison-item">
          <span className="comparison-label" style={{ position: 'relative', cursor: 'help' }}>
            Efficiency
            <span className="comparison-tooltip">
              Current: {currentEfficiency.toFixed(1)} pts/hr<br />
              Previous: {previousEfficiency.toFixed(1)} pts/hr
            </span>
          </span>
          <span className={`comparison-value ${parseFloat(calculateChange(currentEfficiency, previousEfficiency) || '0') >= 0 ? 'positive' : 'negative'}`}>
            {calculateChange(currentEfficiency, previousEfficiency) !== null
              ? `${parseFloat(calculateChange(currentEfficiency, previousEfficiency)!) >= 0 ? '↑' : '↓'} ${Math.abs(parseFloat(calculateChange(currentEfficiency, previousEfficiency)!))}%`
              : `${currentEfficiency.toFixed(1)} pts/hr`}
          </span>
        </div>
      </div>

      <div className="analytics-grid">
        <div className="analytics-card-new full-width" style={{ padding: '32px' }}>
          <div className="card-header">
            <div className="card-icon"><TrendingUp size={24} /></div>
            <div className="card-title-group">
              <h3>Productivity Efficiency</h3>
              <p>Points per hour</p>
            </div>
          </div>
          <div className="card-chart">
            <ResponsiveContainer width="100%" height={400}>
              <LineChart data={getChartData(efficiencyData)} margin={{ top: 20, right: 30, left: 0, bottom: 10 }}>
                <defs>
                  <linearGradient id="efficiencyGradient" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#7dd3fc" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" />
                <XAxis 
                  dataKey="date" 
                  tick={{ fontSize: 11, fill: '#94a3b8' }} 
                  axisLine={false} 
                  tickLine={period !== '7'}
                  tickFormatter={(value) => formatXAxis(value)}
                />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} domain={[0, 'auto']} />
                <Tooltip content={<CustomTooltip showPrevious={showPrevious} type="efficiency" period={period} />} />
                {showPrevious && (
                  <Line 
                    type="monotone" 
                    dataKey="previous" 
                    stroke="#fcd34d" 
                    strokeWidth={2} 
                    strokeDasharray="5 5" 
                    dot={false}
                    connectNulls 
                    isAnimationActive={false}
                  />
                )}
                <Line 
                  type="monotone" 
                  dataKey="current" 
                  stroke="url(#efficiencyGradient)" 
                  strokeWidth={3} 
                  dot={{ fill: '#38bdf8', strokeWidth: 2, r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="analytics-card-new full-width" style={{ padding: '32px' }}>
          <div className="card-header">
            <div className="card-icon"><TrendingUp size={24} /></div>
            <div className="card-title-group">
              <h3>Productivity Trend</h3>
              <p>Points over time</p>
            </div>
          </div>
          <div className="card-chart">
            <ResponsiveContainer width="100%" height={400}>
              <LineChart data={getChartData(trendData)} margin={{ top: 20, right: 30, left: 0, bottom: 10 }}>
                <defs>
                  <linearGradient id="lineGradient" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#6366f1" />
                    <stop offset="100%" stopColor="#8b5cf6" />
                  </linearGradient>
                  <linearGradient id="lineGradientPrev" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#94a3b8" />
                    <stop offset="100%" stopColor="#cbd5e1" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" />
                <XAxis 
                  dataKey="date" 
                  tick={{ fontSize: 11, fill: '#94a3b8' }} 
                  axisLine={false} 
                  tickLine={period !== '7'}
                  tickFormatter={(value) => formatXAxis(value)}
                />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} domain={[0, 'auto']} />
                <Tooltip content={<CustomTooltip showPrevious={showPrevious} period={period} />} />
                {showPrevious && (
                  <Line 
                    type="monotone" 
                    dataKey="previous" 
                    stroke="#fcd34d" 
                    strokeWidth={2} 
                    strokeDasharray="5 5" 
                    dot={false}
                    connectNulls 
                    isAnimationActive={false}
                  />
                )}
                <Line 
                  type="monotone" 
                  dataKey="current" 
                  stroke="url(#lineGradient)" 
                  strokeWidth={3} 
                  dot={{ fill: '#6366f1', strokeWidth: 2, r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="analytics-card-new full-width" style={{ padding: '32px' }}>
          <div className="card-header">
            <div className="card-icon"><Clock size={24} /></div>
            <div className="card-title-group">
              <h3>Time Allocation</h3>
              <p>Hours over time</p>
            </div>
          </div>
          <div className="card-chart">
            <ResponsiveContainer width="100%" height={400}>
              <LineChart data={getChartData(timeData)} margin={{ top: 20, right: 30, left: 0, bottom: 10 }}>
                <defs>
                  <linearGradient id="timeLineGradient" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#10b981" />
                    <stop offset="100%" stopColor="#34d399" />
                  </linearGradient>
                  <linearGradient id="timeLineGradientPrev" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#94a3b8" />
                    <stop offset="100%" stopColor="#cbd5e1" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" />
                <XAxis 
                  dataKey="date" 
                  tick={{ fontSize: 11, fill: '#94a3b8' }} 
                  axisLine={false} 
                  tickLine={period !== '7'}
                  tickFormatter={(value) => formatXAxis(value)}
                />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} domain={[0, 'auto']} />
                <Tooltip content={<CustomTooltip showPrevious={showPrevious} type="hours" period={period} />} />
                {showPrevious && (
                  <Line 
                    type="monotone" 
                    dataKey="previous" 
                    stroke="#fcd34d" 
                    strokeWidth={2} 
                    strokeDasharray="5 5" 
                    dot={false}
                    connectNulls 
                    isAnimationActive={false}
                  />
                )}
                <Line 
                  type="monotone" 
                  dataKey="current" 
                  stroke="url(#timeLineGradient)" 
                  strokeWidth={3} 
                  dot={{ fill: '#10b981', strokeWidth: 2, r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
