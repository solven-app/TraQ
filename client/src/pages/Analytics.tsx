import { useState, useEffect } from 'react';
import {
  LineChart, Line, PieChart, Pie, Cell, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import { TrendingUp, Target, Activity, Clock, Calendar, BarChart3, Zap, ArrowRight } from 'lucide-react';
import { format, parseISO, getDate } from 'date-fns';
import { useNavigate } from 'react-router-dom';
import { useTimezone } from '../context/TimezoneContext';
import { getTodayInUserTimezone } from '../utils/timezone';

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4'];

const PERIODS = [
  { value: '0', label: 'Today' },
  { value: '7', label: '7 Days' },
  { value: '30', label: '30 Days' },
  { value: '90', label: '90 Days' },
  { value: 'all', label: 'Lifetime' },
];

const API_URL = 'http://localhost:3001/api';

interface TrendData {
  date: string;
  total_points: number;
}

interface ContributionData {
  name: string;
  total_points: number;
}

interface CompletionData {
  name: string;
  completion_rate: number;
}

interface DayData {
  day_name: string;
  avg_points: number;
}

interface TimeTrendData {
  date: string;
  total_hours: number;
}

async function fetchJsonArray(url: string): Promise<unknown[]> {
  const r = await fetch(url, { credentials: 'include' });
  const data = await r.json();
  return Array.isArray(data) ? data : [];
}

export default function Analytics() {
  const navigate = useNavigate();
  const { timezone, loading: tzLoading } = useTimezone();
  const [period, setPeriod] = useState('7');
  const [loading, setLoading] = useState(true);
  const [trendData, setTrendData] = useState<TrendData[]>([]);
  const [contributionData, setContributionData] = useState<ContributionData[]>([]);
  const [completionData, setCompletionData] = useState<CompletionData[]>([]);
  const [timeTrendData, setTimeTrendData] = useState<TimeTrendData[]>([]);
  const [dayData, setDayData] = useState<DayData[]>([]);

  const todayString = getTodayInUserTimezone(timezone);

  const formatXAxis = (dateStr: string) => {
    const date = parseISO(dateStr);
    const dayOfMonth = getDate(date);
    
    if (period === '0') {
      return dateStr === todayString ? 'Today' : 'Yesterday';
    }
    if (period === '7') {
      return format(date, 'EEE');
    }
    if (period === '30') {
      if ([1, 5, 10, 15, 20, 25, 30].includes(dayOfMonth)) {
        return dayOfMonth.toString();
      }
      return '';
    }
    if (period === '90') {
      if ([1, 10, 20, 30, 40, 50, 60, 70, 80, 90].includes(dayOfMonth)) {
        return dayOfMonth.toString();
      }
      return '';
    }
    return format(date, 'MMM');
  };

  const fetchAllData = async () => {
    setLoading(true);
    const tz = encodeURIComponent(timezone);
    try {
      const [trend, contribution, completion, timeTrend, day] = await Promise.all([
        fetchJsonArray(`${API_URL}/analytics/productivity-trend?period=${period}&timezone=${tz}`),
        fetchJsonArray(`${API_URL}/analytics/task-contribution?period=${period}&timezone=${tz}`),
        fetchJsonArray(`${API_URL}/analytics/task-completion-rate?period=${period}&timezone=${tz}`),
        fetchJsonArray(`${API_URL}/analytics/time-trend?period=${period}&timezone=${tz}`),
        fetchJsonArray(`${API_URL}/analytics/most-productive-day?period=${period}&timezone=${tz}`),
      ]);
      setTrendData(trend as TrendData[]);
      setContributionData(contribution as ContributionData[]);
      setCompletionData(completion as CompletionData[]);
      setTimeTrendData(timeTrend as TimeTrendData[]);
      setDayData(day as DayData[]);
    } catch (error) {
      console.error('Failed to fetch analytics:', error);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (tzLoading) return;
    fetchAllData();
  }, [period, timezone, tzLoading]);

  const relevantTrendData = period === '0' ? trendData.filter(d => d.date === todayString) : trendData;
  const relevantTimeTrendData = period === '0' ? timeTrendData.filter(d => d.date === todayString) : timeTrendData;
  const totalPoints = relevantTrendData.reduce((sum, d) => sum + (d.total_points || 0), 0);
  const avgPoints = relevantTrendData.length > 0 ? Math.round(totalPoints / relevantTrendData.length) : 0;
  const totalHours = relevantTimeTrendData.reduce((sum, d) => sum + (d.total_hours || 0), 0);
  
  const findBestDay = () => {
    let best = { date: '', points: 0, hours: 0, efficiency: 0 };
    for (const day of trendData) {
      const hoursData = timeTrendData.find(h => h.date === day.date);
      const hours = hoursData?.total_hours || 0;
      const points = day.total_points || 0;
      const efficiency = hours > 0 ? points / hours : 0;
      if (efficiency > best.efficiency) {
        best = { date: day.date, points, hours, efficiency };
      }
    }
    return best;
  };
  const bestDayData = findBestDay();
  
  const efficiencyData = trendData.map(day => {
    const hoursData = timeTrendData.find(h => h.date === day.date);
    const hours = hoursData?.total_hours || 0;
    const points = day.total_points || 0;
    return {
      date: day.date,
      efficiency: hours > 0 ? points / hours : 0
    };
  });

  if (loading) {
    return (
      <div>
        <div className="page-header">
          <h1>Analytics</h1>
          <p>Track your productivity patterns and insights</p>
        </div>
        <div className="loading"></div>
      </div>
    );
  }

  const hasData = trendData.length > 0 || contributionData.length > 0;

  if (!hasData) {
    return (
      <div>
        <div className="page-header">
          <h1>Analytics</h1>
          <p>Track your productivity patterns and insights</p>
        </div>
        <div className="empty-state-container" style={{ maxWidth: 400, margin: '40px auto' }}>
          <div className="empty-state-illustration">
            <div className="empty-state-icon">
              <BarChart3 size={40} />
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
        <div>
          <h1>Analytics</h1>
          <p>Track your productivity patterns and insights</p>
        </div>
      </div>

      <div className="analytics-summary">
        <div className="summary-card total">
          <div className="summary-icon">
            <Target size={24} />
          </div>
          <div className="summary-content">
            <div className="summary-value">{totalPoints.toFixed(1)}</div>
            <div className="summary-label">Total Points</div>
          </div>
        </div>
        <div className="summary-card">
          <div className="summary-icon accent">
            <TrendingUp size={24} />
          </div>
          <div className="summary-content">
            <div className="summary-value">{avgPoints}</div>
            <div className="summary-label">Avg Points/Day</div>
          </div>
        </div>
        <div className="summary-card">
          <div className="summary-icon success">
            <Calendar size={24} />
          </div>
          <div className="summary-content best-day-content">
            <div 
              className="summary-value best-day-value" 
              title={`${bestDayData.points.toFixed(1)} pts | ${bestDayData.hours.toFixed(1)}h | ${bestDayData.efficiency.toFixed(1)} pts/hr`}
            >
              {bestDayData.date ? format(parseISO(bestDayData.date), 'MMM d') : '-'}
            </div>
            <div className="summary-label">Best Day</div>
          </div>
        </div>
        <div className="summary-card">
          <div className="summary-icon info">
            <Clock size={24} />
          </div>
          <div className="summary-content">
            <div className="summary-value">{totalHours.toFixed(1)}h</div>
            <div className="summary-label">Total Hours</div>
          </div>
        </div>
      </div>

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

      <div className="analytics-grid">
        <div className="analytics-card-new full-width" style={{ padding: '32px' }}>
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div className="card-icon"><Zap size={24} /></div>
              <div className="card-title-group">
                <h3>Productivity Efficiency</h3>
                <p>Points per hour</p>
              </div>
            </div>
            <button className="card-see-more-btn" onClick={() => navigate('/analytics/details')}>
              <span>See more</span>
              <ArrowRight size={16} />
            </button>
          </div>
          <div className="card-chart">
            {efficiencyData.length > 0 ? (
              <ResponsiveContainer width="100%" height={400}>
                <LineChart data={efficiencyData} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                  <defs>
                    <linearGradient id="efficiencyGradient" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#f59e0b" />
                      <stop offset="100%" stopColor="#fbbf24" />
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
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} domain={[0, (dataMax: number) => Math.max(dataMax, 5)]} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
                  <Line type="monotone" dataKey="efficiency" stroke="#f59e0b" strokeWidth={3} dot={{ fill: '#f59e0b', strokeWidth: 2, r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="no-data-chart">No efficiency data available</div>
            )}
          </div>
        </div>

        <div className="analytics-card-new">
          <div className="card-header">
            <div className="card-icon"><Target size={20} /></div>
            <div className="card-title-group">
              <h3>Task Contribution</h3>
              <p>Points by task</p>
            </div>
          </div>
          <div className="card-chart">
            {contributionData.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie data={contributionData} dataKey="total_points" nameKey="name" cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={3}>
                    {contributionData.map((_, index) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
                  <Legend verticalAlign="bottom" iconType="circle" iconSize={8} wrapperStyle={{ paddingTop: 20 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="no-data-chart">No contribution data available</div>
            )}
          </div>
        </div>

        <div className="analytics-card-new">
          <div className="card-header">
            <div className="card-icon"><Activity size={20} /></div>
            <div className="card-title-group">
              <h3>Completion Rate</h3>
              <p>Task completion by type</p>
            </div>
          </div>
          <div className="card-chart">
            {completionData.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={completionData} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                  <defs>
                    <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" />
                      <stop offset="100%" stopColor="#34d399" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} unit="%" domain={[0, 100]} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
                  <Bar dataKey="completion_rate" fill="url(#barGradient)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="no-data-chart">No completion data available</div>
            )}
          </div>
        </div>

        <div className="analytics-card-new">
          <div className="card-header">
            <div className="card-icon"><Clock size={20} /></div>
            <div className="card-title-group">
              <h3>Time Allocation</h3>
              <p>Hours spent over time</p>
            </div>
          </div>
          <div className="card-chart">
            {timeTrendData.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={timeTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                  <defs>
                    <linearGradient id="timeLineGradient" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#10b981" />
                      <stop offset="100%" stopColor="#34d399" />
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
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} domain={[0, (dataMax: number) => Math.max(dataMax, 5)]} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
                  <Line type="monotone" dataKey="total_hours" stroke="#10b981" strokeWidth={3} dot={{ fill: '#10b981', strokeWidth: 2, r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="no-data-chart">No time data available</div>
            )}
          </div>
        </div>

        <div className="analytics-card-new">
          <div className="card-header">
            <div className="card-icon"><TrendingUp size={20} /></div>
            <div className="card-title-group">
              <h3>Productivity Trend</h3>
              <p>Your points over time</p>
            </div>
          </div>
          <div className="card-chart">
            {trendData.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                  <defs>
                    <linearGradient id="lineGradient" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#6366f1" />
                      <stop offset="100%" stopColor="#8b5cf6" />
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
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} domain={[0, (dataMax: number) => Math.max(dataMax, 10)]} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
                  <Line type="monotone" dataKey="total_points" stroke="#6366f1" strokeWidth={3} dot={{ fill: '#6366f1', strokeWidth: 2, r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="no-data-chart">No trend data available</div>
            )}
          </div>
        </div>

        <div className="analytics-card-new full-width">
          <div className="card-header">
            <div className="card-icon"><Calendar size={20} /></div>
            <div className="card-title-group">
              <h3>Weekly Performance</h3>
              <p>Average points by day</p>
            </div>
          </div>
          <div className="card-chart">
            {dayData.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={dayData} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                  <defs>
                    <linearGradient id="dayBarGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8b5cf6" />
                      <stop offset="100%" stopColor="#a78bfa" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" vertical={false} />
                  <XAxis dataKey="day_name" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} domain={[0, (dataMax: number) => Math.max(dataMax, 10)]} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
                  <Bar dataKey="avg_points" fill="url(#dayBarGradient)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="no-data-chart">No weekly data available</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
