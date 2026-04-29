import { useState, useEffect } from 'react';
import { Globe, Edit3, Check, Monitor, User, Image, Smile, Database, Info, BookOpen, Bell, Send, Settings as SettingsIcon, Clock } from 'lucide-react';
import { useTimezone } from '../context/TimezoneContext';
import { getTimezoneById, getDeviceTimezone } from '../utils/timezone';
import TimezonePickerModal from '../components/TimezonePickerModal';
import TelegramSetupModal from '../components/TelegramSetupModal';

const API_URL = 'http://localhost:3001/api';

const EMOJIS = [
  '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂',
  '🙂', '😉', '😊', '😇', '🥰', '😍', '🤩', '😘',
  '😎', '🤓', '🧐', '😏', '😋', '😛', '🤪', '😜',
  '🥳', '🤗', '🤔', '🫡', '😐', '😑', '🙄', '😬',
];

export default function Settings() {
  const { timezone, saveTimezone } = useTimezone();
  const [showTimezonePicker, setShowTimezonePicker] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showTelegramSetup, setShowTelegramSetup] = useState(false);
  const [user, setUser] = useState<{
    name: string;
    email: string;
    profile_picture?: string;
    profile_emoji?: string;
    telegram_bot_token?: string;
    telegram_webhook_url?: string;
    time_format?: string;
  } | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [telegramStatus, setTelegramStatus] = useState<{ hasToken: boolean; hasWebhook: boolean; hasChatId: boolean; connected: boolean; chatId: string | null }>({
    hasToken: false,
    hasWebhook: false,
    hasChatId: false,
    connected: false,
    chatId: null,
  });
  const [testMessage, setTestMessage] = useState('');
  const [testStatus, setTestStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');
  const [timeFormat, setTimeFormat] = useState<'24h' | '12h'>('24h');
  
  const deviceTimezone = getDeviceTimezone();
  const deviceTzInfo = getTimezoneById(deviceTimezone);
  const currentTzInfo = getTimezoneById(timezone);

  useEffect(() => {
    fetch(`${API_URL}/user`, { credentials: 'include' })
      .then(res => res.json())
      .then(data => {
        if (data.id) {
          setUser(data);
          setImagePreview(data.profile_picture || null);
          setTimeFormat(data.time_format === '12h' ? '12h' : '24h');
        }
      })
      .catch(console.error);
    
    fetch(`${API_URL}/telegram/status`, { credentials: 'include' })
      .then(res => res.json())
      .then(data => {
        setTelegramStatus({
          hasToken: data.hasToken || false,
          hasWebhook: data.hasWebhook || false,
          hasChatId: data.hasChatId || false,
          connected: data.connected || false,
          chatId: data.chatId || null,
        });
      })
      .catch(console.error);
  }, []);

  const handleTimezoneSelect = async (newTimezone: string) => {
    try {
      await saveTimezone(newTimezone);
      setSaved(true);
      setShowTimezonePicker(false);
      setTimeout(() => setSaved(false), 2000);
    } catch (error) {
      console.error('Failed to save timezone:', error);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 500000) {
      alert('Image must be less than 500KB');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = reader.result as string;
      updateProfile(base64, '');
      setImagePreview(base64);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const selectEmoji = (emoji: string) => {
    updateProfile('', emoji);
    setImagePreview(null);
    setShowEmojiPicker(false);
  };

  const updateProfile = async (profilePicture: string, profileEmoji: string) => {
    if (!user) return;

    try {
      const response = await fetch(`${API_URL}/user/profile`, {
        credentials: 'include',
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile_picture: profilePicture || user.profile_picture,
          profile_emoji: profileEmoji || user.profile_emoji,
        }),
      });

      if (response.ok) {
        setUser({
          ...user,
          profile_picture: profilePicture || user.profile_picture,
          profile_emoji: profileEmoji || user.profile_emoji,
        });
      }
    } catch (error) {
      console.error('Failed to update profile:', error);
    }
  };

  const clearProfile = () => {
    updateProfile('', '');
    setImagePreview(null);
    setShowEmojiPicker(false);
  };

  const handleTimeFormatChange = async (newFormat: '24h' | '12h') => {
    try {
      const response = await fetch(`${API_URL}/user/time-format`, {
        credentials: 'include',
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ time_format: newFormat }),
      });
      
      if (response.ok) {
        setTimeFormat(newFormat);
        if (user) {
          setUser({ ...user, time_format: newFormat });
        }
      }
    } catch (error) {
      console.error('Failed to update time format:', error);
    }
  };

  const handleTelegramSetupComplete = () => {
    fetch(`${API_URL}/telegram/status`)
      .then(res => res.json())
      .then(data => {
        setTelegramStatus({
          hasToken: data.hasToken || false,
          hasWebhook: data.hasWebhook || false,
          hasChatId: data.hasChatId || false,
          connected: data.connected || false,
          chatId: data.chatId || null,
        });
      })
      .catch(console.error);
  };

  const handleTelegramTest = async () => {
    if (!telegramStatus.chatId) {
      setTestStatus('error');
      setTestMessage('No Chat ID configured');
      return;
    }
    
    setTestStatus('sending');
    setTestMessage('');
    
    try {
      const response = await fetch(`${API_URL}/telegram/test`, {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: telegramStatus.chatId }),
      });
      
      const data = await response.json();
      
      if (response.ok) {
        setTestStatus('success');
        setTestMessage('Test message sent! Check your Telegram.');
      } else {
        setTestStatus('error');
        setTestMessage(data.error || 'Failed to send test message');
      }
    } catch (error) {
      setTestStatus('error');
      setTestMessage('Failed to connect to server');
    }
  };

  const handleTelegramDisconnect = async () => {
    try {
      await fetch(`${API_URL}/telegram/disconnect`, {
        credentials: 'include', method: 'POST' });
      handleTelegramSetupComplete();
    } catch (error) {
      console.error('Failed to disconnect Telegram:', error);
    }
  };

  return (
    <div className="settings-page">
      <div className="page-header">
        <h1>Settings</h1>
        <p>Manage your account and preferences</p>
      </div>

      {/* Profile Card */}
      <div className="settings-profile-card">
        <div className="profile-avatar-section">
          <div className="profile-avatar-large">
            {imagePreview ? (
              <img src={imagePreview} alt="Profile" className="profile-avatar-img" />
            ) : user?.profile_emoji ? (
              <span className="profile-avatar-emoji">{user.profile_emoji}</span>
            ) : (
              <User size={48} className="profile-avatar-default" />
            )}
          </div>
          <div className="profile-info-section">
            <h2 className="profile-name">{user?.name || 'User'}</h2>
            <p className="profile-email">{user?.email || 'No email'}</p>
          </div>
        </div>
      </div>

      {/* Settings Sections */}
      <div className="settings-grid">
        {/* Profile Section */}
        <div className="settings-card">
          <div className="settings-card-header">
            <div className="settings-card-icon">
              <User size={20} />
            </div>
            <h3>Profile Picture</h3>
          </div>
          <div className="settings-card-content">
            <p className="settings-card-description">
              Choose a photo or emoji to represent you
            </p>
            
            <div className="avatar-options">
              <label className="avatar-option-btn">
                <Image size={18} />
                <span>Upload Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  style={{ display: 'none' }}
                />
              </label>
              
              <button
                className="avatar-option-btn"
                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
              >
                <Smile size={18} />
                <span>Choose Emoji</span>
              </button>
              
              {(user?.profile_picture || user?.profile_emoji) && (
                <button
                  className="avatar-option-btn danger"
                  onClick={clearProfile}
                >
                  <span>Remove</span>
                </button>
              )}
            </div>

            {showEmojiPicker && (
              <div className="emoji-picker-grid">
                {EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className={`emoji-grid-btn ${user?.profile_emoji === emoji ? 'selected' : ''}`}
                    onClick={() => selectEmoji(emoji)}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Timezone Section */}
        <div className="settings-card">
          <div className="settings-card-header">
            <div className="settings-card-icon">
              <Globe size={20} />
            </div>
            <h3>Timezone</h3>
          </div>
          <div className="settings-card-content">
            <button
              className="settings-row-btn"
              onClick={() => setShowTimezonePicker(true)}
            >
              <div className="settings-row-info">
                <span className="settings-row-label">Current Timezone</span>
                <span className="settings-row-value">
                  {currentTzInfo?.label || timezone}
                </span>
              </div>
              <div className="settings-row-action">
                <Edit3 size={16} />
              </div>
            </button>
            
            <div className="device-timezone-info">
              <Monitor size={14} />
              <span>Device: <strong>{deviceTzInfo?.label || deviceTimezone}</strong></span>
            </div>

            {saved && (
              <div className="saved-indicator">
                <Check size={14} />
                <span>Saved!</span>
              </div>
            )}
          </div>
        </div>

        {/* Time Format Section */}
        <div className="settings-card">
          <div className="settings-card-header">
            <div className="settings-card-icon">
              <Clock size={20} />
            </div>
            <h3>Time Format</h3>
          </div>
          <div className="settings-card-content">
            <p className="settings-card-description">
              Choose how times are displayed throughout the app
            </p>
            
            <div className="time-format-options">
              <button
                className={`time-format-option ${timeFormat === '24h' ? 'active' : ''}`}
                onClick={() => handleTimeFormatChange('24h')}
              >
                <div className="time-format-preview">14:30</div>
                <div className="time-format-label">24-hour</div>
                {timeFormat === '24h' && <Check size={16} className="time-format-check" />}
              </button>
              
              <button
                className={`time-format-option ${timeFormat === '12h' ? 'active' : ''}`}
                onClick={() => handleTimeFormatChange('12h')}
              >
                <div className="time-format-preview">2:30 PM</div>
                <div className="time-format-label">12-hour (AM/PM)</div>
                {timeFormat === '12h' && <Check size={16} className="time-format-check" />}
              </button>
            </div>
          </div>
        </div>

        {/* Integrations Section */}
        <div className="settings-card full-width">
          <div className="settings-card-header">
            <div className="settings-card-icon">
              <Bell size={20} />
            </div>
            <h3>Integrations</h3>
          </div>
          <div className="settings-card-content">
            <div className="integration-item">
              <div className="integration-header">
                <div className="integration-icon telegram">
                  <Send size={18} />
                </div>
                <div className="integration-info">
                  <span className="integration-name">Telegram</span>
                  <span className="integration-desc">Get reminder notifications via Telegram bot</span>
                </div>
                <div className="integration-status">
                  {telegramStatus.connected ? (
                    <span className="status-badge connected">Connected</span>
                  ) : telegramStatus.hasToken || telegramStatus.hasWebhook ? (
                    <span className="status-badge not-connected">In Progress</span>
                  ) : (
                    <span className="status-badge configured">Not Connected</span>
                  )}
                </div>
              </div>
              
              {telegramStatus.connected ? (
                <div className="integration-setup telegram-connected">
                  <div className="telegram-info-row">
                    <span className="telegram-info-label">Webhook:</span>
                    <span className="telegram-info-value">{user?.telegram_webhook_url || 'Not set'}</span>
                  </div>
                  <div className="telegram-info-row">
                    <span className="telegram-info-label">Chat ID:</span>
                    <span className="telegram-info-value">{telegramStatus.chatId}</span>
                  </div>
                  <div className="telegram-actions">
                    <button
                      className="btn btn-secondary"
                      onClick={handleTelegramTest}
                      disabled={testStatus === 'sending'}
                    >
                      <Send size={16} />
                      {testStatus === 'sending' ? 'Sending...' : 'Test Connection'}
                    </button>
                    <button
                      className="btn btn-danger"
                      onClick={handleTelegramDisconnect}
                    >
                      Disconnect
                    </button>
                  </div>
                  <button
                    className="btn btn-link"
                    onClick={() => setShowTelegramSetup(true)}
                  >
                    <SettingsIcon size={14} />
                    Edit / Change Webhook
                  </button>
                  
                  {testStatus === 'success' && (
                    <div className="test-result success">
                      <Check size={14} />
                      <span>{testMessage}</span>
                    </div>
                  )}
                  {testStatus === 'error' && (
                    <div className="test-result error">
                      <span>{testMessage}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="integration-setup">
                  <p className="integration-help">
                    Connect your Telegram account to receive reminder notifications directly in Telegram.
                  </p>
                  <button
                    className="btn btn-primary"
                    onClick={() => setShowTelegramSetup(true)}
                  >
                    <Send size={16} />
                    Connect Telegram
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* App Info Section */}
        <div className="settings-card full-width">
          <div className="settings-card-header">
            <div className="settings-card-icon">
              <Info size={20} />
            </div>
            <h3>About</h3>
          </div>
          <div className="settings-card-content">
            <div className="about-grid">
              <div className="about-item">
                <Database size={16} />
                <div>
                  <span className="about-label">Database</span>
                  <span className="about-value">SQLite (data.db)</span>
                </div>
              </div>
              <div className="about-item">
                <BookOpen size={16} />
                <div>
                  <span className="about-label">Version</span>
                  <span className="about-value">1.0.0</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Start Guide */}
        <div className="settings-card full-width">
          <div className="settings-card-header">
            <div className="settings-card-icon">
              <BookOpen size={20} />
            </div>
            <h3>Quick Start</h3>
          </div>
          <div className="settings-card-content">
            <div className="quick-start-steps">
              <div className="step-item">
                <span className="step-number">1</span>
                <span className="step-text">Go to <strong>Tasks</strong> to create your first task</span>
              </div>
              <div className="step-item">
                <span className="step-number">2</span>
                <span className="step-text">Track your progress on the <strong>Dashboard</strong></span>
              </div>
              <div className="step-item">
                <span className="step-number">3</span>
                <span className="step-text">View analytics in <strong>Analytics</strong></span>
              </div>
            </div>
          </div>
        </div>

        {/* Task Types Info */}
        <div className="settings-card full-width">
          <div className="settings-card-header">
            <div className="settings-card-icon">
              <Info size={20} />
            </div>
            <h3>Task Types</h3>
          </div>
          <div className="settings-card-content">
            <div className="task-types-info">
              <div className="task-type-item">
                <div className="task-type-badge static">S</div>
                <div>
                  <span className="task-type-name">Static</span>
                  <span className="task-type-desc">Earn fixed points when completed</span>
                </div>
              </div>
              <div className="task-type-item">
                <div className="task-type-badge dynamic">D</div>
                <div>
                  <span className="task-type-name">Dynamic</span>
                  <span className="task-type-desc">Earn points based on time logged</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <TimezonePickerModal
        isOpen={showTimezonePicker}
        currentTimezone={timezone}
        onSelect={handleTimezoneSelect}
        onClose={() => setShowTimezonePicker(false)}
      />

      <TelegramSetupModal
        isOpen={showTelegramSetup}
        onClose={() => setShowTelegramSetup(false)}
        onComplete={handleTelegramSetupComplete}
        initialStep={telegramStatus.hasToken ? 2 : 1}
      />
    </div>
  );
}
