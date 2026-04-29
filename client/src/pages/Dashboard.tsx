import { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Trash2, Plus, Calendar, Bell } from 'lucide-react';
import { useTimezone } from '../context/TimezoneContext';
import { addDaysToDateString, getCalendarDays, isTodayInTimezone, getTodayInUserTimezone, getTimeInTimezone } from '../utils/timezone';
import TimezoneModal from '../components/TimezoneModal';
import ConnectionRequests from '../components/ConnectionRequests';
import toast from 'react-hot-toast';

const API_URL = 'http://localhost:3001/api';

type ViewMode = 'tasks' | 'reminders' | 'all';

interface TimeEntry {
  id: number;
  hours: number;
  created_at: string;
}

interface Task {
  id: number;
  name: string;
  type: 'static' | 'dynamic';
  points_per_hour: number;
  static_points: number;
  daily_id: number | null;
  completed: boolean;
  time_logged: number;
  time_entries: TimeEntry[];
  estimated_hours?: number;
  day_of_week?: string | null;
  scheduled_date?: string | null;
  day?: string;
}

interface Reminder {
  id: number;
  title: string;
  time: string;
  day_pattern: string;
  task_id: number | null;
  task_name: string | null;
  is_sent: number;
  last_sent_date: string | null;
}

interface Summary {
  total_points: number;
  completed_tasks: number;
  total_tasks: number;
  total_hours: number;
}

export default function Dashboard() {
  const { timezone, todayString } = useTimezone();
  const [dateStr, setDateStr] = useState<string>('');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState('');
  const [showNameInput, setShowNameInput] = useState(false);
  const [showTimezoneModal, setShowTimezoneModal] = useState(false);
  const [pendingUsername, setPendingUsername] = useState<string | null>(null);
  const [timeDisplay, setTimeDisplay] = useState({ dayName: '', dateFull: '', time: '' });
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [pickerYearMonth, setPickerYearMonth] = useState<string>('');
  const [showTimeModal, setShowTimeModal] = useState(false);
  const [selectedTask, setSelectedTask] = useState<number | null>(null);
  const [timeForm, setTimeForm] = useState({ hours: '', minutes: '' });
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const saved = localStorage.getItem('dashboardViewMode');
    return (saved as ViewMode) || 'tasks';
  });
  const datePickerRef = useRef<HTMLDivElement>(null);

  const fetchUser = async () => {
    try {
      const userRes = await fetch(`${API_URL}/user`, { credentials: 'include' });
      const userData = await userRes.json();
      if (userData.name) {
        setUsername(userData.name);
        setShowNameInput(false);
      } else {
        setShowNameInput(true);
      }
    } catch (error) {
      console.error('Failed to fetch user:', error);
      setShowNameInput(true);
    }
  };

  const fetchData = async (date: string) => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/dashboard/${date}`, { credentials: 'include' });
      const data = await res.json();
      setTasks(data.tasks || []);
      setSummary(data.summary);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    }
    setLoading(false);
  };

  const fetchReminders = async () => {
    try {
      const res = await fetch(`${API_URL}/reminders`, { credentials: 'include' });
      const data = await res.json();
      setReminders(data);
    } catch (error) {
      console.error('Failed to fetch reminders:', error);
    }
  };

  useEffect(() => {
    localStorage.setItem('dashboardViewMode', viewMode);
  }, [viewMode]);

  useEffect(() => {
    const initialDate = getTodayInUserTimezone(timezone);
    setDateStr(initialDate);
    const now = new Date();
    setPickerYearMonth(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
    fetchUser();
  }, [timezone]);

  useEffect(() => {
    fetchUser();
  }, []);

  useEffect(() => {
    fetchReminders();
  }, []);

  useEffect(() => {
    if (dateStr) {
      fetchData(dateStr);
    }
  }, [dateStr]);

  useEffect(() => {
    const updateTime = () => {
      setTimeDisplay(getTimeInTimezone(timezone));
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, [timezone]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (datePickerRef.current && !datePickerRef.current.contains(event.target as Node)) {
        setShowDatePicker(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleDateSelect = (selectedDateStr: string) => {
    setDateStr(selectedDateStr);
    setShowDatePicker(false);
  };

  const navigateDay = (days: number) => {
    if (dateStr) {
      setDateStr(addDaysToDateString(dateStr, days));
    }
  };

  const saveUsername = (name: string) => {
    if (name.trim()) {
      setPendingUsername(name.trim());
      setShowNameInput(false);
      setShowTimezoneModal(true);
    }
  };

  const completeRegistration = async (selectedTimezone: string) => {
    if (!pendingUsername) return;
    
    try {
      const email = `${pendingUsername.toLowerCase().replace(/\s+/g, '.')}@taskapp.local`;
      const response = await fetch(`${API_URL}/auth/register`, {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: pendingUsername, email, password: 'default-password', timezone: selectedTimezone }),
      });
      const userData = await response.json();
      if (userData.id) {
        setUsername(pendingUsername);
      }
    } catch (error) {
      console.error('Failed to save user:', error);
    }
    
    setShowTimezoneModal(false);
    setPendingUsername(null);
    if (dateStr) {
      fetchData(dateStr);
    }
  };

  const toggleComplete = async (taskId: number, completed: boolean) => {
    try {
      await fetch(`${API_URL}/dashboard/complete`, {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId, date: dateStr, completed }),
      });
      if (dateStr) {
        fetchData(dateStr);
      }
      toast.success(completed ? 'Task marked complete' : 'Task marked incomplete');
    } catch (error) {
      console.error('Failed to update task:', error);
      toast.error('Failed to update task');
    }
  };

  const logTime = async (taskId: number, hours: number) => {
    if (hours <= 0) return;
    const loadToast = toast.loading('Logging time...');
    try {
      await fetch(`${API_URL}/dashboard/log-time`, {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId, date: dateStr, hours }),
      });
      // Auto-complete when time is logged
      await fetch(`${API_URL}/dashboard/complete`, {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId, date: dateStr, completed: true }),
      });
      if (dateStr) {
        fetchData(dateStr);
      }
      toast.success('Time logged successfully', { id: loadToast });
    } catch (error) {
      console.error('Failed to log time:', error);
      toast.error('Failed to log time', { id: loadToast });
    }
  };

  const deleteTimeEntry = async (entryId: number) => {
    try {
      await fetch(`${API_URL}/dashboard/time-entry/${entryId}`, {
        credentials: 'include',
        method: 'DELETE',
      });
      if (dateStr) {
        fetchData(dateStr);
      }
    } catch (error) {
      console.error('Failed to delete time entry:', error);
    }
  };

  const getPoints = (task: Task) => {
    if (task.type === 'static') {
      return task.completed ? (task.static_points || 0) : 0;
    }
    return (task.time_logged || 0) * (task.points_per_hour || 0);
  };

  const getDisplayDate = () => {
    if (!dateStr) return '';
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    return formatter.format(date);
  };

  const navigateMonth = (direction: number) => {
    const [year, month] = pickerYearMonth.split('-').map(Number);
    const newDate = new Date(year, month - 1 + direction, 1);
    setPickerYearMonth(`${newDate.getFullYear()}-${String(newDate.getMonth() + 1).padStart(2, '0')}`);
  };

  const getPickerMonthLabel = () => {
    const [year, month] = pickerYearMonth.split('-').map(Number);
    const date = new Date(year, month - 1, 1);
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      month: 'long',
      year: 'numeric',
    });
    return formatter.format(date);
  };

  const getPickerDays = (): string[] => {
    const [year, month] = pickerYearMonth.split('-').map(Number);
    return getCalendarDays(year, month);
  };

  const getDayNumber = (dateStr: string): number => {
    if (!dateStr) return 0;
    const date = new Date(dateStr + 'T12:00:00');
    return date.getDate();
  };

  const getDayOfWeek = (dateStr: string): string => {
    if (!dateStr) return '';
    const date = new Date(dateStr + 'T12:00:00');
    return date.toLocaleDateString('en-US', { weekday: 'long', timeZone: timezone }).toLowerCase();
  };

  const isReminderToday = (reminder: Reminder): boolean => {
    if (reminder.day_pattern === 'all') return true;
    const today = getDayOfWeek(dateStr);
    const days = reminder.day_pattern.split(',').map(d => d.trim().toLowerCase());
    return days.includes(today);
  };

  const isReminderPast = (reminder: Reminder): boolean => {
    if (!isReminderToday(reminder)) return false;
    const now = new Date();
    const [hours, minutes] = reminder.time.split(':').map(Number);
    const reminderTime = new Date();
    reminderTime.setHours(hours, minutes, 0, 0);
    return now > reminderTime;
  };

  const formatReminderTime = (time: string): string => {
    const [hours, minutes] = time.split(':').map(Number);
    const period = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours % 12 || 12;
    return `${displayHours}:${String(minutes).padStart(2, '0')} ${period}`;
  };

  const todayReminders = reminders.filter(r => isReminderToday(r));

  if (loading) {
    return <div className="loading" style={{ minHeight: '60vh' }}></div>;
  }

  if (showTimezoneModal) {
    return <TimezoneModal onConfirm={completeRegistration} />;
  }

  if (showNameInput) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
        <div className="card welcome-card">
          <div className="welcome-icon">👋</div>
          <h2>Welcome!</h2>
          <p>What's your name?</p>
          <form onSubmit={(e) => { e.preventDefault(); saveUsername((e.target as HTMLFormElement).username.value); }}>
            <div className="form-group">
              <input name="username" type="text" placeholder="Enter your name" autoFocus required />
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>Get Started</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="greeting-section">
        <div className="greeting-content">
          <div className="text-content">
            <h1>Welcome back, {username?.split(' ')[0]}!</h1>
            <p className="subtitle">Here's your productivity overview</p>
          </div>
          <div className="datetime-display">
            <span className="day-name">{timeDisplay.dayName}</span>
            <span className="date-large">{timeDisplay.dateFull}</span>
            <span className="time-large">{timeDisplay.time}</span>
          </div>
        </div>
      </div>

      <ConnectionRequests />

      <div className="view-toggle">
        <button
          className={`toggle-btn ${viewMode === 'tasks' ? 'active' : ''}`}
          onClick={() => setViewMode('tasks')}
        >
          Tasks
        </button>
        <button
          className={`toggle-btn ${viewMode === 'reminders' ? 'active' : ''}`}
          onClick={() => setViewMode('reminders')}
        >
          <Bell size={14} />
          Reminders
        </button>
        <button
          className={`toggle-btn ${viewMode === 'all' ? 'active' : ''}`}
          onClick={() => setViewMode('all')}
        >
          All
        </button>
      </div>

      <div className="date-nav" style={{ marginBottom: '24px' }}>
        <button className="btn btn-secondary btn-sm" onClick={() => navigateDay(-1)}>
          <ChevronLeft size={16} />
        </button>
        <div className="date-picker-container" ref={datePickerRef}>
          <button 
            className="btn btn-secondary btn-sm date-display-btn"
            onClick={() => setShowDatePicker(!showDatePicker)}
          >
            <Calendar size={16} />
            <span>{getDisplayDate()}</span>
          </button>
          {showDatePicker && (
            <div className="date-picker-dropdown">
              <div className="date-picker-header">
                <button 
                  className="date-picker-nav"
                  onClick={() => navigateMonth(-1)}
                >
                  <ChevronLeft size={16} />
                </button>
                <span>{getPickerMonthLabel()}</span>
                <button 
                  className="date-picker-nav"
                  onClick={() => navigateMonth(1)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
              <div className="date-picker-weekdays">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                  <div key={day} className="date-picker-weekday">{day}</div>
                ))}
              </div>
              <div className="date-picker-days">
                {getPickerDays().map((dateStrItem, index) => (
                  dateStrItem ? (
                    <button
                      key={index}
                      className={`date-picker-day ${isTodayInTimezone(dateStrItem, timezone) ? 'today' : ''} ${dateStrItem === dateStr ? 'selected' : ''}`}
                      onClick={() => handleDateSelect(dateStrItem)}
                    >
                      {getDayNumber(dateStrItem)}
                    </button>
                  ) : (
                    <div key={index} className="date-picker-day empty" />
                  )
                ))}
              </div>
            </div>
          )}
        </div>
        <button className="btn btn-secondary btn-sm" onClick={() => navigateDay(1)}>
          <ChevronRight size={16} />
        </button>
        {dateStr !== todayString && (
          <button className="btn btn-secondary btn-sm" onClick={() => setDateStr(todayString)}>
            Today
          </button>
        )}
      </div>

      <div className="stats-grid">
        <div className="stat-card" style={{ '--index': 0 } as React.CSSProperties}>
          <div className="stat-label">Total Points</div>
          <div className="stat-value accent">{Number(summary?.total_points || 0).toFixed(1)}</div>
        </div>
        <div className="stat-card success" style={{ '--index': 1 } as React.CSSProperties}>
          <div className="stat-label">Tasks Completed</div>
          <div className="stat-value success">{summary?.completed_tasks || 0} / {summary?.total_tasks || 0}</div>
        </div>
        <div className="stat-card" style={{ '--index': 2 } as React.CSSProperties}>
          <div className="stat-label">Time Logged</div>
          <div className="stat-value">{Number(summary?.total_hours || 0).toFixed(1)}h</div>
        </div>
      </div>

      {(viewMode === 'tasks' || viewMode === 'all') && (
        <div className="card">
          <h2 className="section-title">Today's Tasks</h2>
          {tasks.length === 0 ? (
            <div className="empty-state">
              <p>No tasks yet. Go to Tasks to create some!</p>
            </div>
          ) : (
            <div className="tasks-list">
              {tasks.map((task, index) => (
                <div key={task.id} className="task-item" style={{ '--index': index } as React.CSSProperties}>
                  <input
                    type="checkbox"
                    checked={task.completed || false}
                    onChange={(e) => toggleComplete(task.id, e.target.checked)}
                  />
                  <div className="task-info">
                    <div className="task-name">{task.name}</div>
                    <div className="task-type">
                      {task.type === 'static' 
                        ? `Static (${task.static_points} pts)` 
                        : `${task.points_per_hour} pts/hour${task.time_logged > 0 ? ` • ${task.time_logged.toFixed(1)}h logged` : ''}`}
                    </div>
                    {task.type === 'dynamic' && task.time_entries && task.time_entries.length > 0 && (
                      <div className="time-entries-list">
                        {task.time_entries.map((entry) => (
                          <div key={entry.id} className="time-entry-chip">
                            <span>{entry.hours}h</span>
                            <button 
                              className="time-entry-delete"
                              onClick={() => deleteTimeEntry(entry.id)}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="task-points">{getPoints(task).toFixed(1)} pts</div>
                  {task.type === 'dynamic' && (
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => { setSelectedTask(task.id); setShowTimeModal(true); }}
                    >
                      <Plus size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {(viewMode === 'reminders' || viewMode === 'all') && (
        <div className="card">
          <h2 className="section-title">
            <Bell size={18} style={{ marginRight: '8px', verticalAlign: 'middle' }} />
            {viewMode === 'reminders' ? "Today's Reminders" : 'Reminders'}
          </h2>
          {todayReminders.length === 0 ? (
            <div className="empty-state">
              <p>No reminders for today. Go to Reminders to create some!</p>
            </div>
          ) : (
            <div className="tasks-list">
              {todayReminders.map((reminder, index) => (
                <div 
                  key={reminder.id} 
                  className={`task-item ${isReminderPast(reminder) ? 'reminder-past' : ''}`}
                  style={{ '--index': index } as React.CSSProperties}
                >
                  <Bell size={16} className="reminder-icon" />
                  <div className="task-info">
                    <div className="task-name">{reminder.title}</div>
                    <div className="task-type">
                      {reminder.day_pattern === 'all' ? 'Every day' : reminder.day_pattern}
                      {reminder.task_name && ` • Linked to: ${reminder.task_name}`}
                    </div>
                  </div>
                  <div className={`reminder-time ${isReminderPast(reminder) ? 'past' : ''}`}>
                    {formatReminderTime(reminder.time)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showTimeModal && (
        <div className="modal-overlay" onClick={() => setShowTimeModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Log Time</h2>
            <div className="form-group">
              <label>Hours</label>
              <input
                type="number"
                min="0"
                value={timeForm.hours}
                onChange={(e) => setTimeForm({ ...timeForm, hours: e.target.value })}
                placeholder="0"
                className="modern-input"
                autoFocus
              />
            </div>
            <div className="form-group">
              <label>Minutes</label>
              <input
                type="number"
                min="0"
                max="59"
                value={timeForm.minutes}
                onChange={(e) => setTimeForm({ ...timeForm, minutes: e.target.value })}
                placeholder="0"
                className="modern-input"
              />
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setShowTimeModal(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  const hours = parseFloat(timeForm.hours) || 0;
                  const minutes = parseFloat(timeForm.minutes) || 0;
                  if (hours <= 0 && minutes <= 0) {
                    alert('Please enter hours or minutes');
                    return;
                  }
                  const totalHours = hours + (minutes / 60);
                  if (selectedTask) {
                    await logTime(selectedTask, totalHours);
                    setShowTimeModal(false);
                    setTimeForm({ hours: '', minutes: '' });
                  }
                }}
              >
                <Plus size={18} />
                Add Time
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
