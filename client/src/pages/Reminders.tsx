import { useState, useEffect, useRef } from 'react';
import { Plus, Trash2, Clock, Bell, Link2, X, Pencil, ChevronLeft, ChevronRight, ChevronDown, CheckCircle2, Calendar, Search } from 'lucide-react';
import { startOfMonth, endOfMonth, eachDayOfInterval, getDay, addMonths, subMonths } from 'date-fns';
import { useTimezone } from '../context/TimezoneContext';
import { getTodayInUserTimezone, formatDateInTimezone } from '../utils/timezone';

const API_URL = 'http://localhost:3001/api';

interface Reminder {
  id: number;
  title: string;
  description: string | null;
  time: string;
  day_pattern: string;
  scheduled_date: string | null;
  task_id: number | null;
  task_name: string | null;
  is_sent: number;
  last_sent_date: string | null;
}

interface Task {
  id: number;
  name: string;
  day_of_week?: string | null;
  scheduled_date?: string | null;
}

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function Reminders() {
  useTimezone();
  const { timezone } = useTimezone();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    time: '09:00',
    dayPattern: 'all' as 'all' | string,
    scheduledDate: '',
    taskId: null as number | null,
  });
  const [selectedDays, setSelectedDays] = useState<string[]>([]);
  const [telegramIntegrated, setTelegramIntegrated] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [pickerMonth, setPickerMonth] = useState(new Date());
  const [timeFormat, setTimeFormat] = useState<'24h' | '12h'>('24h');
  const [isPM, setIsPM] = useState(false);
  const [linkedTaskSettings, setLinkedTaskSettings] = useState<{
    selectedDays: string[];
    scheduledDate: string;
    dayPattern: string;
  } | null>(null);
  const [taskLinked, setTaskLinked] = useState(false);
  const [taskDropdownOpen, setTaskDropdownOpen] = useState(false);
  const [taskSearch, setTaskSearch] = useState('');
  const datePickerRef = useRef<HTMLDivElement>(null);
  const taskDropdownRef = useRef<HTMLDivElement>(null);

  const todayString = getTodayInUserTimezone(timezone);

  const formatDateStr = (date: Date): string => {
    return formatDateInTimezone(date, timezone, 'yyyy-MM-dd');
  };

  const formatDateDisplay = (date: Date, fmt: string): string => {
    return formatDateInTimezone(date, timezone, fmt);
  };

  const isTodayInTz = (date: Date): boolean => {
    const dateStr = formatDateStr(date);
    return dateStr === todayString;
  };

  useEffect(() => {
    fetchReminders();
    fetchTasks();
    checkTelegram();
    fetchTimeFormat();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (taskDropdownRef.current && !taskDropdownRef.current.contains(event.target as Node)) {
        setTaskDropdownOpen(false);
      }
    };
    if (taskDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [taskDropdownOpen]);

  const fetchTimeFormat = async () => {
    try {
      const res = await fetch(`${API_URL}/user`, { credentials: 'include' });
      const data = await res.json();
      if (data.time_format) {
        setTimeFormat(data.time_format === '12h' ? '12h' : '24h');
      }
    } catch (error) {
      console.error('Failed to fetch time format:', error);
    }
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

  const fetchTasks = async () => {
    try {
      const res = await fetch(`${API_URL}/tasks`, { credentials: 'include' });
      const data = await res.json();
      setTasks(data);
    } catch (error) {
      console.error('Failed to fetch tasks:', error);
    }
  };

  const checkTelegram = async () => {
    try {
      const res = await fetch(`${API_URL}/telegram/status`, { credentials: 'include' });
      const data = await res.json();
      setTelegramIntegrated(data.connected);
    } catch {
      setTelegramIntegrated(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!form.title.trim()) return;
    
    if (!telegramIntegrated) {
      alert('Please integrate Telegram first in Settings to add reminders.');
      return;
    }
    
    const dayPattern = selectedDays.length === 0 || selectedDays.length === 7 || form.scheduledDate
      ? 'all' 
      : selectedDays.join(',');
    
    const payload = {
      title: form.title,
      description: form.description,
      time: form.time,
      day_pattern: dayPattern,
      scheduled_date: form.scheduledDate || null,
      task_id: form.taskId,
    };
    
    try {
      if (editingReminder) {
        await fetch(`${API_URL}/reminders/${editingReminder.id}`, {
        credentials: 'include',
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        await fetch(`${API_URL}/reminders`, {
        credentials: 'include',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }
      fetchReminders();
      resetForm();
    } catch (error) {
      console.error('Failed to save reminder:', error);
    }
  };

  const deleteReminder = async (id: number) => {
    if (!confirm('Delete this reminder?')) return;
    
    try {
      await fetch(`${API_URL}/reminders/${id}`, {
        credentials: 'include', method: 'DELETE' });
      fetchReminders();
    } catch (error) {
      console.error('Failed to delete reminder:', error);
    }
  };

  const openEdit = (reminder: Reminder) => {
    setEditingReminder(reminder);
    const isOneTime = reminder.scheduled_date && !['all', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].includes(reminder.scheduled_date);
    const hour = parseInt(reminder.time.split(':')[0]);
    setIsPM(hour >= 12);
    const savedSelectedDays = isOneTime ? [] : (reminder.day_pattern === 'all' ? [] : reminder.day_pattern.split(','));
    setForm({
      title: reminder.title,
      description: reminder.description || '',
      time: reminder.time,
      dayPattern: isOneTime ? 'all' : (reminder.day_pattern === 'all' ? 'all' : reminder.day_pattern),
      scheduledDate: isOneTime ? reminder.scheduled_date! : '',
      taskId: reminder.task_id,
    });
    setSelectedDays(savedSelectedDays);
    setLinkedTaskSettings({
      selectedDays: savedSelectedDays,
      scheduledDate: isOneTime ? reminder.scheduled_date! : '',
      dayPattern: isOneTime ? 'all' : (reminder.day_pattern === 'all' ? 'all' : reminder.day_pattern),
    });
    setTaskLinked(!!reminder.task_id);
    setShowModal(true);
    setShowDatePicker(!!isOneTime);
  };

  const resetForm = () => {
    setShowModal(false);
    setEditingReminder(null);
    setForm({ title: '', description: '', time: '09:00', dayPattern: 'all', scheduledDate: '', taskId: null });
    setSelectedDays([]);
    setShowDatePicker(false);
    setLinkedTaskSettings(null);
    setTaskLinked(false);
  };

  const handleTaskChange = (taskId: string) => {
    const newTaskId = taskId ? Number(taskId) : null;
    
    if (!newTaskId) {
      if (linkedTaskSettings) {
        setForm(prev => ({ ...prev, taskId: null }));
        setSelectedDays(linkedTaskSettings.selectedDays);
        if (linkedTaskSettings.scheduledDate) {
          setForm(prev => ({ ...prev, dayPattern: linkedTaskSettings.scheduledDate, scheduledDate: linkedTaskSettings.scheduledDate }));
          setShowDatePicker(true);
        } else {
          setForm(prev => ({ ...prev, dayPattern: linkedTaskSettings.dayPattern, scheduledDate: '' }));
          setShowDatePicker(false);
        }
      } else {
        setForm(prev => ({ ...prev, taskId: null }));
      }
      setTaskLinked(false);
      return;
    }
    
    const selectedTask = tasks.find(t => t.id === newTaskId);
    if (selectedTask) {
      const isOneTime = selectedTask.scheduled_date && 
        !['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].includes(selectedTask.scheduled_date);
      
      if (selectedTask.scheduled_date && isOneTime) {
        setForm(prev => ({
          ...prev,
          taskId: newTaskId,
          dayPattern: selectedTask.scheduled_date!,
          scheduledDate: selectedTask.scheduled_date!,
        }));
        setSelectedDays([]);
        setShowDatePicker(true);
      } else if (selectedTask.day_of_week) {
        const taskDays = selectedTask.day_of_week.split(',');
        setForm(prev => ({
          ...prev,
          taskId: newTaskId,
          dayPattern: selectedTask.day_of_week!,
          scheduledDate: '',
        }));
        setSelectedDays(taskDays);
        setShowDatePicker(false);
      } else {
        setForm(prev => ({
          ...prev,
          taskId: newTaskId,
          dayPattern: 'all',
          scheduledDate: '',
        }));
        setSelectedDays([]);
        setShowDatePicker(false);
      }
      
      setLinkedTaskSettings({
        selectedDays: selectedDays,
        scheduledDate: form.scheduledDate,
        dayPattern: form.dayPattern,
      });
      setTaskLinked(true);
    }
  };

  const toggleDay = (day: string) => {
    setSelectedDays(prev => 
      prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]
    );
  };

  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':').map(Number);
    if (timeFormat === '24h') {
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    }
    const period = hours >= 12 ? 'PM' : 'AM';
    const hour12 = hours % 12 || 12;
    return `${hour12}:${String(minutes).padStart(2, '0')} ${period}`;
  };

  const formatDayPattern = (pattern: string) => {
    if (pattern === 'all') return 'Every day';
    const days = pattern.split(',').map(d => d.charAt(0).toUpperCase() + d.slice(1, 3));
    return days.join(', ');
  };

  const isToday = (reminder: Reminder) => {
    if (reminder.scheduled_date) {
      return reminder.scheduled_date === todayString;
    }
    if (reminder.day_pattern === 'all') return true;
    const today = new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
    return reminder.day_pattern.split(',').includes(today);
  };

  const isOneTime = (reminder: Reminder) => {
    return !!reminder.scheduled_date;
  };

  const todayReminders = reminders.filter(r => isToday(r));
  const recurringReminders = reminders.filter(r => !isOneTime(r));
  const oneTimeReminders = reminders.filter(r => isOneTime(r) && !isToday(r));

  return (
    <div className="reminders-page">
      <div className="reminders-header">
        <div className="reminders-header-left">
          <h1>Reminders</h1>
          <p>Stay on track with timely notifications</p>
        </div>
        <button 
          className="btn btn-primary btn-lg" 
          onClick={() => {
            if (!telegramIntegrated) {
              alert('Please integrate Telegram first in Settings to add reminders.');
              return;
            }
            resetForm();
            setShowModal(true);
          }}
        >
          <Plus size={20} />
          Add Reminder
        </button>
      </div>

      <div className="reminders-stats">
        <div className="reminder-stat-card">
          <div className="stat-icon">
            <Bell size={20} />
          </div>
          <div className="stat-content">
            <span className="stat-value">{reminders.length}</span>
            <span className="stat-label">Total</span>
          </div>
        </div>
        <div className="reminder-stat-card accent">
          <div className="stat-icon">
            <Clock size={20} />
          </div>
          <div className="stat-content">
            <span className="stat-value">{todayReminders.length}</span>
            <span className="stat-label">Today</span>
          </div>
        </div>
        <div className="reminder-stat-card">
          <div className="stat-icon">
            <Link2 size={20} />
          </div>
          <div className="stat-content">
            <span className="stat-value">{reminders.filter(r => r.task_id).length}</span>
            <span className="stat-label">Linked</span>
          </div>
        </div>
      </div>

      {reminders.length === 0 ? (
        <div className="reminders-empty">
          <div className="empty-illustration">
            <div className="empty-bell">
              <Bell size={48} />
            </div>
            <div className="empty-rings">
              <div className="ring ring-1"></div>
              <div className="ring ring-2"></div>
              <div className="ring ring-3"></div>
            </div>
          </div>
          <h3>No reminders yet</h3>
          <p>Create your first reminder to get notified via Telegram</p>
          <button 
            className="btn btn-primary"
            onClick={() => {
              if (!telegramIntegrated) {
                alert('Please integrate Telegram first in Settings to add reminders.');
                return;
              }
              resetForm();
              setShowModal(true);
            }}
          >
            <Plus size={18} />
            Create Reminder
          </button>
        </div>
      ) : (
        <>
          {todayReminders.length > 0 && (
            <div className="reminders-section">
              <h2 className="section-title">
                <span className="section-indicator today"></span>
                Today
                <span className="section-count">{todayReminders.length}</span>
              </h2>
              <div className="reminders-grid">
                {todayReminders.map(reminder => (
                  <div key={reminder.id} className="reminder-card today">
                    <div className="card-accent"></div>
                    <div className="card-content">
                      <div className="card-header">
                        <div className="card-time">
                          <Clock size={16} />
                          <span>{formatTime(reminder.time)}</span>
                        </div>
                        <div className="card-actions">
                          <button className="card-action" onClick={() => openEdit(reminder)}>
                            <Pencil size={14} />
                          </button>
                          <button className="card-action danger" onClick={() => deleteReminder(reminder.id)}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                      <h3 className="card-title">{reminder.title}</h3>
                      {reminder.description && (
                        <p className="card-description">{reminder.description}</p>
                      )}
                      <div className="card-footer">
                        <span className="card-schedule">
                          {reminder.scheduled_date 
                            ? formatDateDisplay(new Date(reminder.scheduled_date + 'T12:00:00'), 'MMM d')
                            : formatDayPattern(reminder.day_pattern)}
                        </span>
                        {reminder.task_name && (
                          <span className="card-linked">
                            <Link2 size={10} />
                            {reminder.task_name}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {recurringReminders.filter(r => !isToday(r)).length > 0 && (
            <div className="reminders-section">
              <h2 className="section-title">
                <span className="section-indicator recurring"></span>
                Recurring
                <span className="section-count">{recurringReminders.filter(r => !isToday(r)).length}</span>
              </h2>
              <div className="reminders-grid">
                {recurringReminders.filter(r => !isToday(r)).map(reminder => (
                  <div key={reminder.id} className="reminder-card recurring">
                    <div className="card-accent"></div>
                    <div className="card-content">
                      <div className="card-header">
                        <div className="card-time">
                          <Clock size={16} />
                          <span>{formatTime(reminder.time)}</span>
                        </div>
                        <div className="card-actions">
                          <button className="card-action" onClick={() => openEdit(reminder)}>
                            <Pencil size={14} />
                          </button>
                          <button className="card-action danger" onClick={() => deleteReminder(reminder.id)}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                      <h3 className="card-title">{reminder.title}</h3>
                      {reminder.description && (
                        <p className="card-description">{reminder.description}</p>
                      )}
                      <div className="card-footer">
                        <span className="card-schedule">
                          {formatDayPattern(reminder.day_pattern)}
                        </span>
                        {reminder.task_name && (
                          <span className="card-linked">
                            <Link2 size={10} />
                            {reminder.task_name}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {oneTimeReminders.length > 0 && (
            <div className="reminders-section">
              <h2 className="section-title">
                <span className="section-indicator onetime"></span>
                One-time
                <span className="section-count">{oneTimeReminders.length}</span>
              </h2>
              <div className="reminders-grid">
                {oneTimeReminders.map(reminder => (
                  <div key={reminder.id} className="reminder-card onetime">
                    <div className="card-accent"></div>
                    <div className="card-content">
                      <div className="card-header">
                        <div className="card-time">
                          <Calendar size={16} />
                          <span>{formatDateDisplay(new Date(reminder.scheduled_date! + 'T12:00:00'), 'MMM d')}</span>
                        </div>
                        <div className="card-time secondary">
                          <Clock size={14} />
                          <span>{formatTime(reminder.time)}</span>
                        </div>
                        <div className="card-actions">
                          <button className="card-action" onClick={() => openEdit(reminder)}>
                            <Pencil size={14} />
                          </button>
                          <button className="card-action danger" onClick={() => deleteReminder(reminder.id)}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                      <h3 className="card-title">{reminder.title}</h3>
                      {reminder.description && (
                        <p className="card-description">{reminder.description}</p>
                      )}
                      {reminder.task_name && (
                        <div className="card-footer">
                          <span className="card-linked">
                            <Link2 size={10} />
                            {reminder.task_name}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {showModal && (
        <div className="modal-overlay" onClick={resetForm}>
          <div className={`task-modal ${form.scheduledDate ? 'expanded' : ''}`} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-icon">
                <Bell size={24} />
              </div>
              <div>
                <h2>{editingReminder ? 'Edit Reminder' : 'Add Reminder'}</h2>
                <p>Set a reminder to get notified</p>
              </div>
              <button className="modal-close" onClick={resetForm}>
                <X size={20} />
              </button>
            </div>
            
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Title</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g., Morning meeting"
                  required
                  className="modern-input"
                />
              </div>

              <div className="form-group">
                <label>Description (optional)</label>
                <textarea
                  value={form.description}
                  onChange={e => setForm({ ...form, description: e.target.value })}
                  placeholder="Add more details..."
                  className="modern-input"
                  rows={3}
                />
              </div>

              <div className="form-group">
                <label>
                  <Clock size={16} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                  Reminder Time
                </label>
                <div className="reminder-time-picker">
                  {timeFormat === '24h' ? (
                    <>
                      <input
                        type="number"
                        className="time-select time-number-input"
                        value={form.time.split(':')[0] === '' ? '' : form.time.split(':')[0]}
                        min="0" max="23"
                        onChange={(e) => {
                          if (e.target.value === '') {
                            const m = form.time.split(':')[1];
                            setForm({ ...form, time: `:${m}` });
                            return;
                          }
                          let val = parseInt(e.target.value);
                          if (isNaN(val)) return;
                          if (val > 23) val = 23;
                          if (val < 0) val = 0;
                          const m = form.time.split(':')[1];
                          setForm({ ...form, time: `${String(val).padStart(2, '0')}:${m}` });
                        }}
                        onBlur={(e) => {
                          if (form.time.split(':')[0] === '') {
                            const m = form.time.split(':')[1];
                            setForm({ ...form, time: `00:${m}` });
                          }
                        }}
                      />
                      <span className="time-colon">:</span>
                      <input
                        type="number"
                        className="time-select time-number-input"
                        value={form.time.split(':')[1] === '' ? '' : form.time.split(':')[1]}
                        min="0" max="59"
                        onChange={(e) => {
                          const h = form.time.split(':')[0];
                          if (e.target.value === '') {
                            setForm({ ...form, time: `${h}:` });
                            return;
                          }
                          let val = parseInt(e.target.value);
                          if (isNaN(val)) return;
                          if (val > 59) val = 59;
                          if (val < 0) val = 0;
                          setForm({ ...form, time: `${h}:${String(val).padStart(2, '0')}` });
                        }}
                        onBlur={() => {
                          const [h, m] = form.time.split(':');
                          if (m === '') setForm({ ...form, time: `${h}:00` });
                        }}
                      />
                    </>
                  ) : (
                    <>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="time-select time-number-input"
                        value={(() => {
                          const [rawH] = form.time.split(':');
                          if (rawH === '' || rawH === '0' || rawH === '00' && !isPM) return rawH; // preserves 0
                          const h = parseInt(rawH);
                          if (isNaN(h)) return '';
                          return String(h % 12 || 12).padStart(2, '0');
                        })()}
                        onChange={(e) => {
                          let rawVal = e.target.value;
                          if (rawVal === '') {
                            setForm({ ...form, time: `:${form.time.split(':')[1]}` });
                            return;
                          }
                          // remove non-digits
                          rawVal = rawVal.replace(/\D/g, '');
                          if (rawVal === '0') {
                             setForm({ ...form, time: `0:${form.time.split(':')[1]}` });
                             return;
                          }
                          if (rawVal === '00') {
                             setForm({ ...form, time: `00:${form.time.split(':')[1]}` });
                             return;
                          }
                          
                          let displayH = parseInt(rawVal);
                          if (isNaN(displayH)) return;
                          if (displayH > 12) displayH = 12;
                          if (displayH < 1 && rawVal !== '0') displayH = 1;

                          let finalH = displayH;
                          if (isPM) {
                            finalH = displayH === 12 ? 12 : displayH + 12;
                          } else {
                            finalH = displayH === 12 ? 0 : displayH;
                          }
                          
                          setForm({ ...form, time: `${String(finalH).padStart(2, '0')}:${form.time.split(':')[1]}` });
                        }}
                        onBlur={(e) => {
                          let [rawH, m] = form.time.split(':');
                          if (rawH === '' || rawH === '0' || rawH === '00') {
                             const finalH = isPM ? 12 : 0;
                             setForm({ ...form, time: `${String(finalH).padStart(2, '0')}:${m}` });
                             return;
                          }
                        }}
                      />
                      <span className="time-colon">:</span>
                      <input
                        type="number"
                        className="time-select time-number-input"
                        value={form.time.split(':')[1] === '' ? '' : form.time.split(':')[1]}
                        min="0" max="59"
                        onChange={(e) => {
                          const h = form.time.split(':')[0];
                          if (e.target.value === '') {
                            setForm({ ...form, time: `${h}:` });
                            return;
                          }
                          let val = parseInt(e.target.value);
                          if (isNaN(val)) return;
                          if (val > 59) val = 59;
                          if (val < 0) val = 0;
                          setForm({ ...form, time: `${h}:${String(val).padStart(2, '0')}` });
                        }}
                        onBlur={() => {
                          const [h, m] = form.time.split(':');
                          if (m === '') setForm({ ...form, time: `${h}:00` });
                        }}
                      />
                      <div className="time-ampm-toggle">
                        <button
                          type="button"
                          className={`ampm-btn ${!isPM ? 'active' : ''}`}
                          onClick={() => {
                            if (!isPM) return;
                            const h = parseInt(form.time.split(':')[0]);
                            const newH = h >= 12 ? h - 12 : h;
                            setIsPM(false);
                            setForm({ ...form, time: `${String(newH).padStart(2, '0')}:${form.time.split(':')[1]}` });
                          }}
                        >
                          AM
                        </button>
                        <button
                          type="button"
                          className={`ampm-btn ${isPM ? 'active' : ''}`}
                          onClick={() => {
                            if (isPM) return;
                            const h = parseInt(form.time.split(':')[0]);
                            let newH = h;
                            if (h < 12) newH = h + 12;
                            if (newH === 24) newH = 12; // edge case for 12 AM -> 12 PM
                            setIsPM(true);
                            setForm({ ...form, time: `${String(newH).padStart(2, '0')}:${form.time.split(':')[1]}` });
                          }}
                        >
                          PM
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="form-group">
                <label className={`checkbox-label ${taskLinked ? 'disabled-label' : ''}`}>
                  <input
                    type="checkbox"
                    checked={form.scheduledDate !== ''}
                    disabled={taskLinked}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setForm({ ...form, dayPattern: todayString, scheduledDate: todayString });
                        setShowDatePicker(true);
                      } else {
                        setForm({ ...form, dayPattern: 'all', scheduledDate: '' });
                        setShowDatePicker(false);
                      }
                    }}
                  />
                  Create for one day only
                  {taskLinked && <span className="linked-badge">Inherited from task</span>}
                </label>
                {form.scheduledDate && !taskLinked && (
                  <div className="selected-date-display">
                    Selected: {formatDateDisplay(new Date(form.scheduledDate + 'T12:00:00'), 'MMMM d, yyyy')}
                    <button type="button" className="clear-date" onClick={() => { setForm({ ...form, dayPattern: 'all', scheduledDate: '' }); setShowDatePicker(false); }}>
                      <X size={14} />
                    </button>
                  </div>
                )}
                {form.scheduledDate && taskLinked && (
                  <div className="selected-date-display">
                    Selected: {formatDateDisplay(new Date(form.scheduledDate + 'T12:00:00'), 'MMMM d, yyyy')}
                  </div>
                )}
              </div>

              {!form.scheduledDate && (
              <div className={`form-group ${taskLinked ? 'disabled-field' : ''}`}>
                <label>Repeat on {taskLinked && <span className="linked-badge">Inherited from task</span>}</label>
                <div className="day-selector">
                  {DAYS.map((day, i) => (
                    <button
                      key={day}
                      type="button"
                      className={`day-chip ${selectedDays.includes(day) ? 'active' : ''} ${taskLinked ? 'disabled' : ''}`}
                      onClick={() => !taskLinked && toggleDay(day)}
                      disabled={taskLinked}
                    >
                      {DAY_LABELS[i]}
                    </button>
                  ))}
                </div>
                <small className="day-hint">Leave all unselected for every day</small>
              </div>
              )}

              <div className="form-group">
                <label>
                  <Link2 size={16} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                  Link to Task
                </label>
                <div className="task-dropdown-container" ref={taskDropdownRef}>
                  <button
                    type="button"
                    className={`task-dropdown-trigger ${taskDropdownOpen ? 'open' : ''}`}
                    onClick={() => setTaskDropdownOpen(!taskDropdownOpen)}
                  >
                    <span className="task-dropdown-value">
                      {form.taskId ? (
                        <>
                          <span className="selected-task-name">{tasks.find(t => t.id === form.taskId)?.name}</span>
                        </>
                      ) : (
                        <span className="placeholder">Select a task...</span>
                      )}
                    </span>
                    <ChevronDown size={18} className="dropdown-arrow" />
                  </button>
                  
                    {taskDropdownOpen && (
                      <div className="modal-overlay task-select-overlay" style={{ zIndex: 9999 }} onClick={(e) => { e.stopPropagation(); setTaskDropdownOpen(false); }}>
                        <div className="task-modal" style={{ maxWidth: '400px', display: 'flex', flexDirection: 'column', maxHeight: '80vh' }} onClick={e => e.stopPropagation()}>
                          <div className="modal-header" style={{ marginBottom: '16px', paddingBottom: '16px', borderBottom: '1px solid var(--border-color)' }}>
                             <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Select a Task</h3>
                             <button type="button" className="modal-close" onClick={() => setTaskDropdownOpen(false)}><X size={20}/></button>
                          </div>
                          
                          {tasks.length === 0 ? (
                             <div className="task-dropdown-empty">No tasks available</div>
                          ) : (
                             <>
                               <div className="task-dropdown-search" style={{ position: 'relative', top: 'auto', borderBottom: 'none', background: 'var(--bg-elevated)', borderRadius: 'var(--radius)', border: '1px solid var(--border-color)', marginBottom: '12px' }}>
                                  <Search size={16} className="search-icon" />
                                  <input 
                                     type="text"
                                     placeholder="Search tasks..."
                                     value={taskSearch}
                                     onChange={(e) => setTaskSearch(e.target.value)}
                                  />
                               </div>
                               
                               <div className="task-dropdown-list custom-scroll" style={{ flex: 1, overflowY: 'auto', paddingRight: '8px' }}>
                                  <button
                                    type="button"
                                    className={`task-dropdown-item ${!form.taskId ? 'selected' : ''}`}
                                    style={{ borderRadius: 'var(--radius-sm)', marginBottom: '4px' }}
                                    onClick={() => { handleTaskChange(''); setTaskDropdownOpen(false); setTaskSearch(''); }}
                                  >
                                    <div className="item-content">
                                      <span className="item-name" style={{ color: 'var(--text-muted)' }}>None / Unlink Task</span>
                                    </div>
                                  </button>
                                  
                                  {tasks.filter(t => t.name.toLowerCase().includes(taskSearch.toLowerCase())).map(task => (
                                    <button
                                      key={task.id}
                                      type="button"
                                      className={`task-dropdown-item ${form.taskId === task.id ? 'selected' : ''}`}
                                      style={{ borderRadius: 'var(--radius-sm)', marginBottom: '4px' }}
                                      onClick={() => { handleTaskChange(String(task.id)); setTaskDropdownOpen(false); setTaskSearch(''); }}
                                    >
                                      <div className="item-content">
                                        <span className="item-name">{task.name}</span>
                                        <span className="item-meta">
                                          {task.scheduled_date ? (
                                            <>
                                              <Calendar size={10} />
                                              <span>One day</span>
                                            </>
                                          ) : task.day_of_week ? (
                                            <>
                                              <CheckCircle2 size={10} />
                                              <span>{task.day_of_week.split(',').length} days</span>
                                            </>
                                          ) : (
                                            <>
                                              <Clock size={10} />
                                              <span>All days</span>
                                            </>
                                          )}
                                        </span>
                                      </div>
                                      {form.taskId === task.id && (
                                        <CheckCircle2 size={16} className="item-check" />
                                      )}
                                    </button>
                                  ))}
                                  {tasks.filter(t => t.name.toLowerCase().includes(taskSearch.toLowerCase())).length === 0 && (
                                      <div className="task-dropdown-empty" style={{ padding: '30px 16px', fontSize: '0.9rem' }}>No matches found</div>
                                  )}
                               </div>
                             </>
                          )}
                        </div>
                      </div>
                    )}
                </div>
                {form.taskId && (
                  <div className="linked-task-chip">
                    <Link2 size={12} />
                    <span>{tasks.find(t => t.id === form.taskId)?.name}</span>
                    <button type="button" onClick={() => handleTaskChange('')}>
                      <X size={12} />
                    </button>
                  </div>
                )}
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={resetForm}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingReminder ? 'Update' : 'Add'} Reminder
                </button>
              </div>
            </form>
            
            {form.scheduledDate && showDatePicker && (
              <div className="date-picker-sidebar" ref={datePickerRef}>
                <div className="date-picker-dropdown">
                  <div className="date-picker-header">
                    <button 
                      type="button"
                      className="date-picker-nav"
                      onClick={() => setPickerMonth(subMonths(pickerMonth, 1))}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span>{formatDateDisplay(pickerMonth, 'MMMM yyyy')}</span>
                    <button 
                      type="button"
                      className="date-picker-nav"
                      onClick={() => setPickerMonth(addMonths(pickerMonth, 1))}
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
                    {Array.from({ length: getDay(startOfMonth(pickerMonth)) }).map((_, i) => (
                      <div key={`empty-${i}`} className="date-picker-day empty" />
                    ))}
                    {eachDayOfInterval({ start: startOfMonth(pickerMonth), end: endOfMonth(pickerMonth) }).map(day => {
                      const dayStr = formatDateStr(day);
                      return (
                        <button
                          key={day.toISOString()}
                          type="button"
                          className={`date-picker-day ${isTodayInTz(day) ? 'today' : ''} ${form.scheduledDate === dayStr ? 'selected' : ''}`}
                          onClick={() => { setForm({ ...form, dayPattern: dayStr, scheduledDate: dayStr }); }}
                        >
                          {formatDateDisplay(day, 'd')}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
