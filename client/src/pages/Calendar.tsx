import { useState, useEffect, useMemo } from 'react';
import { startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, startOfWeek, endOfWeek } from 'date-fns';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock, Target, CheckCircle2 } from 'lucide-react';
import { useTimezone } from '../context/TimezoneContext';
import { formatDateInTimezone } from '../utils/timezone';

function formatInTimezone(date: Date, timezone: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: timezone, ...options }).format(date);
}

interface Task {
  id: number;
  name: string;
  type: 'static' | 'dynamic';
  points_per_hour: number;
  static_points: number;
  completed: boolean;
  time_logged: number;
}

interface DailyData {
  total_points: number;
  total_hours: number;
  completed_tasks: number;
  total_tasks: number;
  average_productivity: number;
}

const API_URL = 'http://localhost:3001/api';

export default function CalendarPage() {
  const { timezone, todayString } = useTimezone();
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const isTodayInTimezone = (date: Date): boolean => {
    const dayStr = formatDateInTimezone(date, timezone);
    return dayStr === todayString;
  };
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [tasks, setTasks] = useState<Task[]>([]);
  const [dailyData, setDailyData] = useState<DailyData | null>(null);
  const [dayData, setDayData] = useState<Record<string, { points: number; completed: number }>>({});
  const [intensityFilter, setIntensityFilter] = useState<number | null>(null);

  const fetchDailyData = async () => {
    const dateStr = formatDateInTimezone(selectedDate, timezone);
    try {
      const [tasksRes, analyticsRes] = await Promise.all([
        fetch(`${API_URL}/dashboard/${dateStr}`, { credentials: 'include' }),
        fetch(`${API_URL}/analytics/daily/${dateStr}`, { credentials: 'include' }),
      ]);
      const tasksData = await tasksRes.json();
      const analyticsData = await analyticsRes.json();
      setTasks(tasksData.tasks);
      setDailyData(analyticsData);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    }
  };

  const fetchMonthData = async () => {
    const start = startOfWeek(startOfMonth(currentMonth));
    const end = endOfWeek(endOfMonth(currentMonth));
    const allDays = eachDayOfInterval({ start, end });
    
    try {
      const data: Record<string, { points: number; completed: number }> = {};
      await Promise.all(
        allDays.map(async (day) => {
          const dateStr = formatDateInTimezone(day, timezone);
          try {
            const res = await fetch(`${API_URL}/analytics/daily/${dateStr}`, { credentials: 'include' });
            const json = await res.json();
            data[dateStr] = { 
              points: json.total_points || 0, 
              completed: json.completed_tasks || 0 
            };
          } catch {
            data[dateStr] = { points: 0, completed: 0 };
          }
        })
      );
      setDayData(data);
    } catch (error) {
      console.error('Failed to fetch month data:', error);
    }
  };

  useEffect(() => {
    fetchDailyData();
    fetchMonthData();
  }, [selectedDate]);

  useEffect(() => {
    fetchMonthData();
  }, [currentMonth]);

  const days = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    return eachDayOfInterval({ start: startOfWeek(monthStart), end: endOfWeek(monthEnd) });
  }, [currentMonth]);

  const getDayPoints = (day: Date) => {
    const dateStr = formatDateInTimezone(day, timezone);
    return dayData[dateStr]?.points || 0;
  };

  /** Highest points among days in the displayed month (heatmap is relative to this month). */
  const monthActivityMax = useMemo(() => {
    let max = 0;
    for (const day of days) {
      if (day.getMonth() !== currentMonth.getMonth()) continue;
      const dateStr = formatDateInTimezone(day, timezone);
      const p = dayData[dateStr]?.points || 0;
      if (p > max) max = p;
    }
    return max;
  }, [days, dayData, currentMonth, timezone]);

  const getDayIntensity = (day: Date) => {
    const points = getDayPoints(day);
    if (points <= 0 || monthActivityMax <= 0) return 0;
    const ratio = points / monthActivityMax;
    const level = Math.ceil(ratio * 4);
    return Math.min(4, Math.max(1, level));
  };

  return (
    <div>
      <div className="page-header">
        <h1>Calendar</h1>
        <p>View your productivity history and track your progress</p>
      </div>

      <div className="calendar-container">
        <div className="calendar-main">
          <div className="calendar-card">
            <div className="calendar-nav">
              <button 
                className="calendar-nav-btn"
                onClick={() => {
                  const newDate = new Date(currentMonth);
                  newDate.setMonth(newDate.getMonth() - 1);
                  setCurrentMonth(newDate);
                }}
              >
                <ChevronLeft size={20} />
              </button>
              <h3 className="calendar-month-title">{formatInTimezone(currentMonth, timezone, { month: 'long', year: 'numeric' })}</h3>
              <button 
                className="calendar-nav-btn"
                onClick={() => {
                  const newDate = new Date(currentMonth);
                  newDate.setMonth(newDate.getMonth() + 1);
                  setCurrentMonth(newDate);
                }}
              >
                <ChevronRight size={20} />
              </button>
            </div>
            
            <div className="calendar-weekdays">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                <div key={day} className="calendar-weekday">{day}</div>
              ))}
            </div>
            
            <div className="calendar-grid-new">
              {days.map((day) => {
                const isCurrentMonth = day.getMonth() === currentMonth.getMonth();
                const intensity = getDayIntensity(day);
                return (
                  <button
                    key={day.toISOString()}
                    className={`calendar-day-new ${!isCurrentMonth ? 'other-month' : ''} ${isTodayInTimezone(day) ? 'today' : ''} ${isSameDay(day, selectedDate) ? 'selected' : ''} intensity-${intensity} ${intensityFilter !== null && intensityFilter !== intensity ? 'filtered-out' : ''}`}
                    onClick={() => setSelectedDate(day)}
                  >
                    <span className="day-number">{formatInTimezone(day, timezone, { day: 'numeric' })}</span>
                    {intensity > 0 && (
                      <div className="day-dots">
                        {Array.from({ length: Math.min(intensity, 4) }).map((_, i) => (
                          <span key={i} className="day-dot"></span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <div
              className="calendar-legend"
              role="group"
              aria-label="Day cell colors show relative productivity for this month"
            >
              <div className="calendar-legend-row">
                <span className="legend-label">Less</span>
                <div className="legend-blocks">
                  {[0, 1, 2, 3, 4].map(level => (
                    <button
                      key={level}
                      className={`legend-block intensity-${level} ${intensityFilter === level ? 'active' : ''}`}
                      onClick={() => setIntensityFilter(intensityFilter === level ? null : level)}
                      aria-label={`Filter by intensity ${level}`}
                      title={`Filter by intensity ${level}`}
                    />
                  ))}
                </div>
                <span className="legend-label">More</span>
              </div>
              <p className="legend-hint">
                {monthActivityMax > 0
                  ? `Scale = points this month (max ${Number(monthActivityMax.toFixed(1))} pt${monthActivityMax === 1 ? '' : 's'})`
                  : 'No activity logged yet this month'}
              </p>
            </div>
          </div>
        </div>

        <div className="calendar-sidebar">
          <div className="selected-date-card">
            <div className="selected-date-header">
              <CalendarIcon size={20} />
              <span>{formatInTimezone(selectedDate, timezone, { weekday: 'long' })}</span>
            </div>
            <div className="selected-date-large">{formatInTimezone(selectedDate, timezone, { day: 'numeric' })}</div>
            <div className="selected-date-month">{formatInTimezone(selectedDate, timezone, { month: 'long', year: 'numeric' })}</div>
          </div>

          {dailyData ? (
            <div className="stats-cards-vertical">
              <div className="stat-card-mini accent">
                <div className="stat-icon">
                  <Target size={18} />
                </div>
                <div className="stat-content">
                  <div className="stat-value">{Number(dailyData.total_points || 0).toFixed(1)}</div>
                  <div className="stat-label">Total Points</div>
                </div>
              </div>
              <div className="stat-card-mini">
                <div className="stat-icon">
                  <Clock size={18} />
                </div>
                <div className="stat-content">
                  <div className="stat-value">{Number(dailyData.total_hours || 0).toFixed(1)}h</div>
                  <div className="stat-label">Time Logged</div>
                </div>
              </div>
              <div className="stat-card-mini success">
                <div className="stat-icon">
                  <CheckCircle2 size={18} />
                </div>
                <div className="stat-content">
                  <div className="stat-value">{dailyData.completed_tasks || 0}/{dailyData.total_tasks || 0}</div>
                  <div className="stat-label">Completed</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="stats-placeholder">
              <div className="loading-dots">
                <span></span><span></span><span></span>
              </div>
            </div>
          )}

          <div className="tasks-section">
            <h4>Tasks for this day</h4>
            <div className="tasks-list-calendar">
              {tasks.length === 0 ? (
                <div className="empty-state-calendar">
                  <div className="empty-icon">📋</div>
                  <div className="empty-text">No tasks scheduled</div>
                  <div className="empty-subtext">Add tasks from the Tasks page</div>
                </div>
              ) : (
                tasks.map((task) => (
                  <div key={task.id} className="task-item-calendar">
                    <div className={`task-check ${task.completed ? 'completed' : ''}`}>
                      {task.completed && <CheckCircle2 size={16} />}
                    </div>
                    <div className="task-details">
                      <div className="task-name">{task.name}</div>
                      <div className="task-meta">
                        <span className={`task-type-tag ${task.type}`}>{task.type}</span>
                        <span className="task-points">
                          {task.type === 'static' 
                            ? `${task.static_points} pts` 
                            : `${task.time_logged}h • ${task.points_per_hour}/hr`}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
