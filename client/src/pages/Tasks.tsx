import { useState, useEffect, useRef } from 'react';
import { Plus, Trash2, CheckCircle2, Clock, X, Zap, Target, Pencil, ChevronLeft, ChevronRight } from 'lucide-react';
import { startOfMonth, endOfMonth, eachDayOfInterval, getDay, addMonths, subMonths } from 'date-fns';
import { useTimezone } from '../context/TimezoneContext';
import { getTodayInUserTimezone, formatDateInTimezone } from '../utils/timezone';
import toast from 'react-hot-toast';

interface Task {
  id: number;
  name: string;
  type: 'static' | 'dynamic';
  day: string;
  days?: string[];
  day_of_week?: string | null;
  scheduled_date?: string | null;
  points_per_hour: number;
  static_points: number;
  estimated_hours: number;
}

const API_URL = 'http://localhost:3001/api';
const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export default function Tasks() {
  const { timezone } = useTimezone();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [form, setForm] = useState({
    name: '',
    type: 'static' as 'static' | 'dynamic',
    selectedDays: [] as string[],
    specificDate: '',
    pointsPerHour: '',
    staticPoints: '',
    estimatedHours: '',
    estimatedMinutes: '',
  });
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [pickerMonth, setPickerMonth] = useState(new Date());
  const datePickerRef = useRef<HTMLDivElement>(null);

  const todayString = getTodayInUserTimezone(timezone);

  const isTodayInTz = (date: Date): boolean => {
    const dateStr = formatDateInTimezone(date, timezone, 'yyyy-MM-dd');
    return dateStr === todayString;
  };

  const formatDateStr = (date: Date): string => {
    return formatDateInTimezone(date, timezone, 'yyyy-MM-dd');
  };

  const formatDateDisplay = (date: Date, fmt: string): string => {
    return formatDateInTimezone(date, timezone, fmt);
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

  useEffect(() => {
    fetchTasks();
  }, []);

  useEffect(() => {
    if (editingTask) {
      const hours = Math.floor(editingTask.estimated_hours || 0);
      const minutes = Math.round((editingTask.estimated_hours - hours) * 60);
      const isSpecificDate = editingTask.scheduled_date && 
        !['all', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].includes(editingTask.scheduled_date);
      let selectedDays: string[] = [];
      if (editingTask.day_of_week) {
        selectedDays = editingTask.day_of_week.split(',');
      }
      setForm({
        name: editingTask.name,
        type: editingTask.type,
        selectedDays: selectedDays,
        specificDate: isSpecificDate ? editingTask.scheduled_date! : '',
        pointsPerHour: editingTask.points_per_hour?.toString() || '',
        staticPoints: editingTask.static_points?.toString() || '',
        estimatedHours: hours.toString(),
        estimatedMinutes: minutes.toString(),
      });
    } else {
      setForm({ name: '', type: 'static', selectedDays: [], specificDate: '', pointsPerHour: '', staticPoints: '', estimatedHours: '', estimatedMinutes: '' });
    }
  }, [editingTask]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const hours = parseFloat(form.estimatedHours) || 0;
    const minutes = parseFloat(form.estimatedMinutes) || 0;
    
    if (form.type === 'static' && hours === 0 && minutes === 0) {
      alert('Please enter at least hours or minutes for estimated time');
      return;
    }
    
    const totalHours = hours + (minutes / 60);
    
    const daysPayload = form.specificDate || (form.selectedDays.length === 0 ? 'all' : form.selectedDays);
    
    try {
      if (editingTask) {
        await fetch(`${API_URL}/tasks/${editingTask.id}`, {
        credentials: 'include',
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: form.name,
            type: form.type,
            days: daysPayload,
            pointsPerHour: form.type === 'dynamic' ? parseFloat(form.pointsPerHour) : null,
            staticPoints: form.type === 'static' ? parseFloat(form.staticPoints) : null,
            estimatedHours: form.type === 'static' ? totalHours : 0,
          }),
        });
      } else {
        await fetch(`${API_URL}/tasks`, {
        credentials: 'include',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: form.name,
            type: form.type,
            days: daysPayload,
            pointsPerHour: form.type === 'dynamic' ? parseFloat(form.pointsPerHour) : null,
            staticPoints: form.type === 'static' ? parseFloat(form.staticPoints) : null,
            estimatedHours: form.type === 'static' ? totalHours : 0,
          }),
        });
      }
      setShowModal(false);
      setEditingTask(null);
      setForm({ name: '', type: 'static', selectedDays: [], specificDate: '', pointsPerHour: '', staticPoints: '', estimatedHours: '', estimatedMinutes: '' });
      fetchTasks();
      toast.success(editingTask ? 'Task updated' : 'Task created');
    } catch (error) {
      console.error('Failed to save task:', error);
      toast.error('Failed to save task');
    }
  };

  const toggleDay = (day: string) => {
    setForm(prev => ({
      ...prev,
      selectedDays: prev.selectedDays.includes(day)
        ? prev.selectedDays.filter(d => d !== day)
        : [...prev.selectedDays, day]
    }));
  };

  const staticTasks = tasks.filter(t => t.type === 'static');
  const dynamicTasks = tasks.filter(t => t.type === 'dynamic');

  const getDayDisplay = (task: Task) => {
    if (task.scheduled_date) {
      return formatDateDisplay(new Date(task.scheduled_date), 'MMM d');
    }
    if (task.day_of_week) {
      const days = task.day_of_week.split(',');
      return days.map(d => d.charAt(0).toUpperCase() + d.slice(1, 3)).join(', ');
    }
    return 'All';
  };

  const isAllSelected = form.selectedDays.length === 0 || form.selectedDays.length === 7;

  const deleteTask = async (id: number) => {
    if (confirm('Are you sure you want to delete this task?')) {
      try {
        await fetch(`${API_URL}/tasks/${id}`, {
        credentials: 'include', method: 'DELETE' });
        fetchTasks();
        toast.success('Task deleted');
      } catch (error) {
        console.error('Failed to delete task:', error);
        toast.error('Failed to delete task');
      }
    }
  };

  return (
    <div>
      <div className="tasks-page-header">
        <div className="header-left">
          <h1>Tasks Manager</h1>
          <p>Create and manage your productivity tasks</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          <Plus size={20} />
          Add Task
        </button>
      </div>

      {tasks.length > 0 && (
        <div className="tasks-stats">
          <div className="tasks-stat-card" style={{ '--index': 0 } as React.CSSProperties}>
            <div className="stat-label">Total Tasks</div>
            <div className="stat-value">{tasks.length}</div>
          </div>
          <div className="tasks-stat-card" style={{ '--index': 1 } as React.CSSProperties}>
            <div className="stat-label">Static Tasks</div>
            <div className="stat-value static">{staticTasks.length}</div>
          </div>
          <div className="tasks-stat-card" style={{ '--index': 2 } as React.CSSProperties}>
            <div className="stat-label">Dynamic Tasks</div>
            <div className="stat-value dynamic">{dynamicTasks.length}</div>
          </div>
        </div>
      )}

      {tasks.length === 0 ? (
        <div className="empty-state-container">
          <div className="empty-state-illustration">
            <div className="empty-state-icon">
              <CheckCircle2 size={40} />
            </div>
            <div className="empty-state-rings">
              <div className="ring ring-1"></div>
              <div className="ring ring-2"></div>
              <div className="ring ring-3"></div>
            </div>
          </div>
          <h3>No tasks yet</h3>
          <p>Start building your productivity list by creating your first task</p>
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>
            <Plus size={18} />
            Create Your First Task
          </button>
        </div>
      ) : (
        <div className="tasks-list">
          {tasks.map((task, index) => (
            <div key={task.id} className="task-item" style={{ '--index': index } as React.CSSProperties}>
              <div className={`task-icon ${task.type}`}>
                {task.type === 'static' ? <CheckCircle2 size={22} /> : <Clock size={22} />}
              </div>
              <div className="task-info">
                <div className="task-name">{task.name}</div>
                <div className="task-meta">
                  <span className={`task-type-tag ${task.type}`}>
                    {task.type}
                  </span>
                  <span className="task-day-badge">{getDayDisplay(task)}</span>
                  <span className="task-points-badge">
                    {task.type === 'static' 
                      ? `${task.static_points} pts` 
                      : `${task.points_per_hour}/hr`}
                  </span>
                  {task.type === 'static' && task.estimated_hours > 0 && (
                    <span className="task-day-badge">
                      {task.estimated_hours % 1 === 0 
                        ? `${task.estimated_hours}h` 
                        : `${task.estimated_hours.toFixed(1)}h`}
                    </span>
                  )}
                </div>
              </div>
              <div className="task-actions">
                <button className="task-edit-btn" onClick={() => { setEditingTask(task); setShowModal(true); }}>
                  <Pencil size={18} />
                </button>
                <button className="task-delete-btn" onClick={() => deleteTask(task.id)}>
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="modal-overlay" onClick={() => { setShowModal(false); setEditingTask(null); }}>
          <div className={`task-modal ${form.specificDate ? 'expanded' : ''}`} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-icon">
                {editingTask ? <Pencil size={24} /> : <Plus size={24} />}
              </div>
              <div>
                <h2>{editingTask ? 'Edit Task' : 'Create New Task'}</h2>
                <p>{editingTask ? 'Update your task details' : 'Add a new task to your productivity list'}</p>
              </div>
              <button className="modal-close" onClick={() => { setShowModal(false); setEditingTask(null); }}>
                <X size={20} />
              </button>
            </div>
            
            <div className="form-content">
              <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Task Name</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g., Morning Exercise"
                  required
                  className="modern-input"
                />
              </div>

              <div className="form-group">
                <label>Task Type</label>
                <div className="type-selector">
                  <button
                    type="button"
                    className={`type-option ${form.type === 'static' ? 'active static' : ''}`}
                    onClick={() => setForm({ ...form, type: 'static' })}
                  >
                    <CheckCircle2 size={20} />
                    <span>Static</span>
                    <small>Fixed points</small>
                  </button>
                  <button
                    type="button"
                    className={`type-option ${form.type === 'dynamic' ? 'active dynamic' : ''}`}
                    onClick={() => setForm({ ...form, type: 'dynamic' })}
                  >
                    <Clock size={20} />
                    <span>Dynamic</span>
                    <small>Time-based</small>
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={form.specificDate !== ''}
                    onChange={(e) => {
                      if (e.target.checked) {
                        const today = todayString;
                        setForm({ ...form, selectedDays: [], specificDate: today });
                        setShowDatePicker(true);
                      } else {
                        setForm({ ...form, selectedDays: [], specificDate: '' });
                        setShowDatePicker(false);
                      }
                    }}
                  />
                  Create for one day only
                </label>
                {form.specificDate && (
                  <div className="selected-date-display">
                    Selected: {formatDateDisplay(new Date(form.specificDate + 'T12:00:00'), 'MMMM d, yyyy')}
                    <button type="button" className="clear-date" onClick={() => { setForm({ ...form, selectedDays: [], specificDate: '' }); setShowDatePicker(false); }}>
                      <X size={14} />
                    </button>
                  </div>
                )}
              </div>

              {!form.specificDate && (
              <div className="form-group">
                <label>Days</label>
                <div className="day-selector">
                  {DAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      className={`day-chip ${form.selectedDays.includes(day) ? 'active' : ''}`}
                      onClick={() => toggleDay(day)}
                    >
                      {day.charAt(0).toUpperCase()}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`day-chip all-chip ${isAllSelected ? 'active' : ''}`}
                    onClick={() => setForm({ ...form, selectedDays: [] })}
                  >
                    All
                  </button>
                </div>
              </div>
              )}

              <div className="form-group">
                <label>
                  {form.type === 'static' ? (
                    <>
                      <Zap size={16} /> Points (on completion)
                    </>
                  ) : (
                    <>
                      <Target size={16} /> Points per Hour
                    </>
                  )}
                </label>
                <div className="points-input-wrapper">
                  {form.type === 'static' ? (
                    <input
                      type="number"
                      value={form.staticPoints}
                      onChange={(e) => setForm({ ...form, staticPoints: e.target.value })}
                      placeholder="100"
                      required
                      className="modern-input"
                    />
                  ) : (
                    <input
                      type="number"
                      value={form.pointsPerHour}
                      onChange={(e) => setForm({ ...form, pointsPerHour: e.target.value })}
                      placeholder="50"
                      required
                      className="modern-input"
                    />
                  )}
                  <span className="points-suffix">{form.type === 'static' ? 'pts' : 'pts/hr'}</span>
                </div>
              </div>

              {form.type === 'static' && (
              <div className="form-group">
                <label>
                  <Clock size={16} /> Approx Time to Finish
                </label>
                <div className="estimated-time-inputs">
                  <div className="time-field-group">
                    <input
                      type="number"
                      min="0"
                      value={form.estimatedHours}
                      onChange={(e) => setForm({ ...form, estimatedHours: e.target.value })}
                      placeholder="0"
                      className="modern-input"
                    />
                    <span className="time-suffix">hours</span>
                  </div>
                  <div className="time-field-group">
                    <input
                      type="number"
                      min="0"
                      max="59"
                      value={form.estimatedMinutes}
                      onChange={(e) => setForm({ ...form, estimatedMinutes: e.target.value })}
                      placeholder="0"
                      className="modern-input"
                    />
                    <span className="time-suffix">min</span>
                  </div>
                </div>
              </div>
              )}

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => { setShowModal(false); setEditingTask(null); }}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingTask ? <Pencil size={18} /> : <Plus size={18} />}
                  {editingTask ? 'Update Task' : 'Create Task'}
                </button>
              </div>
            </form>
            </div>
            
            {form.specificDate && showDatePicker && (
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
                          className={`date-picker-day ${isTodayInTz(day) ? 'today' : ''} ${form.specificDate === dayStr ? 'selected' : ''}`}
                          onClick={() => { setForm({ ...form, selectedDays: [], specificDate: dayStr }); }}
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
