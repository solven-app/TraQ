import { BrowserRouter, Routes, Route, NavLink } from 'react-router-dom';
import { LayoutDashboard, ListTodo, Calendar, BarChart3, Settings, RotateCcw, Sun, Moon, Bell, FileText, LogOut } from 'lucide-react';
import { useState, useEffect } from 'react';
import { Toaster } from 'react-hot-toast';
import toast from 'react-hot-toast';
import Dashboard from './pages/Dashboard';
import Tasks from './pages/Tasks';
import CalendarPage from './pages/Calendar';
import Analytics from './pages/Analytics';
import AnalyticsDetails from './pages/AnalyticsDetails';
import SettingsPage from './pages/Settings';
import Reminders from './pages/Reminders';
import Logs from './pages/Logs';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import { TimezoneProvider } from './context/TimezoneContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import './App.css';

const API_URL = 'http://localhost:3001/api';

function SidebarProfile() {
  const { user, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    toast.success('Signed out');
  };

  return (
    <div className="sidebar-profile">
      <NavLink to="/settings" className="profile-link">
        {user?.profile_picture ? (
          <img src={user.profile_picture} alt="Profile" className="profile-avatar-img" />
        ) : user?.profile_emoji ? (
          <span className="profile-avatar-emoji">{user.profile_emoji}</span>
        ) : (
          <span className="profile-avatar-emoji">👤</span>
        )}
        <span className="profile-name">{user?.name || 'User'}</span>
      </NavLink>
      <button className="sidebar-logout-btn" onClick={handleLogout} title="Sign out">
        <LogOut size={16} />
      </button>
    </div>
  );
}

function AppShell() {
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light');
  const { user, loading } = useAuth();
  const [authView, setAuthView] = useState<'login' | 'signup'>('login');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  // Check if there are any registered users to decide default view
  useEffect(() => {
    fetch(`${API_URL}/users/exists`)
      .then(r => r.json())
      .then(d => { if (!d.exists) setAuthView('signup'); })
      .catch(() => {});
  }, []);

  const toggleTheme = () => setTheme(prev => prev === 'light' ? 'dark' : 'light');

  const handleReset = async () => {
    if (confirm('Are you sure you want to reset ALL data? This cannot be undone.')) {
      try {
        const response = await fetch(`${API_URL}/reset`, {
          method: 'POST',
          credentials: 'include',
        });
        if (!response.ok) throw new Error('Reset failed');
        window.location.reload();
      } catch (e) {
        toast.error('Failed to reset database');
      }
    }
  };

  if (loading) {
    return <div className="loading" style={{ minHeight: '100vh' }} />;
  }

  if (!user) {
    return authView === 'login'
      ? <LoginPage onSwitchToSignup={() => setAuthView('signup')} />
      : <SignupPage onSwitchToLogin={() => setAuthView('login')} />;
  }

  return (
    <div className="app-container">
      <aside className="sidebar">
        <SidebarProfile />
        <nav className="nav-menu">
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <LayoutDashboard size={20} />
            <span>Dashboard</span>
          </NavLink>
          <NavLink to="/tasks" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <ListTodo size={20} />
            <span>Tasks</span>
          </NavLink>
          <NavLink to="/calendar" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <Calendar size={20} />
            <span>Calendar</span>
          </NavLink>
          <NavLink to="/analytics" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <BarChart3 size={20} />
            <span>Analytics</span>
          </NavLink>
          <NavLink to="/reminders" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <Bell size={20} />
            <span>Reminders</span>
          </NavLink>
          <NavLink to="/logs" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <FileText size={20} />
            <span>Logs</span>
          </NavLink>
          <NavLink to="/settings" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <Settings size={20} />
            <span>Settings</span>
          </NavLink>
        </nav>
        <div className="sidebar-footer">
          <button className="nav-link reset-btn" onClick={handleReset}>
            <RotateCcw size={18} />
            <span>Reset All Data</span>
          </button>
        </div>
      </aside>

      <button className="theme-toggle-btn" onClick={toggleTheme}>
        {theme === 'light' ? <Moon size={24} /> : <Sun size={24} />}
      </button>

      <main className="main-content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/analytics/details" element={<AnalyticsDetails />} />
          <Route path="/reminders" element={<Reminders />} />
          <Route path="/logs" element={<Logs />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </main>
      <Toaster position="bottom-right" />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <TimezoneProvider>
          <AppShell />
        </TimezoneProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
