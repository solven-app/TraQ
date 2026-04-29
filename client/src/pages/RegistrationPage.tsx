import { useState } from 'react';
import TimezoneModal from '../components/TimezoneModal';

const API_URL = 'http://localhost:3001/api';

const EMOJIS = [
  '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂',
  '🙂', '😉', '😊', '😇', '🥰', '😍', '🤩', '😘',
  '😎', '🤓', '🧐', '😏', '😋', '😛', '🤪', '😜',
  '🥳', '🤗', '🤔', '🫡', '😐', '😑', '🙄', '😬',
];

export default function RegistrationPage() {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    profilePicture: '',
    profileEmoji: '',
  });
  const [error, setError] = useState('');
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 500000) {
      setError('Image must be less than 500KB');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = reader.result as string;
      setFormData({ ...formData, profilePicture: base64, profileEmoji: '' });
      setImagePreview(base64);
      setError('');
    };
    reader.readAsDataURL(file);
  };

  const selectEmoji = (emoji: string) => {
    setFormData({ ...formData, profileEmoji: emoji, profilePicture: '' });
    setImagePreview(null);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!formData.name.trim()) {
      setError('Name is required');
      return;
    }
    if (!formData.email.trim()) {
      setError('Email is required');
      return;
    }
    if (!formData.password) {
      setError('Password is required');
      return;
    }
    if (!formData.profilePicture && !formData.profileEmoji) {
      setError('Please select a profile picture or emoji');
      return;
    }

    setStep(2);
  };

  const completeRegistration = async (timezone: string) => {
    setError('');

    const payload = {
      name: formData.name,
      email: formData.email,
      password: formData.password,
      timezone,
      profile_picture: formData.profilePicture || null,
      profile_emoji: formData.profileEmoji || null,
    };

    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Registration failed');
        setStep(1);
        return;
      }

      window.location.reload();
    } catch (err) {
      console.error('Registration error:', err);
      setError('Failed to connect to server. Please try again.');
      setStep(1);
    }
  };

  if (step === 2) {
    return <TimezoneModal onConfirm={completeRegistration} isRegistration />;
  }

  return (
    <div className="registration-container">
      <div className="registration-card">
        <div className="registration-header">
          <h1>Welcome!</h1>
          <p>Create your account to get started</p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Profile</label>
            <div className="profile-upload-section">
              <div className="profile-preview">
                {imagePreview ? (
                  <img src={imagePreview} alt="Profile preview" className="profile-image-preview" />
                ) : formData.profileEmoji ? (
                  <span className="profile-emoji-preview">{formData.profileEmoji}</span>
                ) : (
                  <div className="profile-placeholder">?</div>
                )}
              </div>
              <div className="profile-upload-controls">
                <label className="upload-btn">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    style={{ display: 'none' }}
                  />
                  Upload Photo
                </label>
                <button
                  type="button"
                  className="clear-btn"
                  onClick={() => {
                    setFormData({ ...formData, profilePicture: '', profileEmoji: '' });
                    setImagePreview(null);
                  }}
                >
                  Clear
                </button>
              </div>
            </div>
          </div>

          <div className="form-group">
            <label>Or choose an emoji</label>
            <div className="emoji-picker">
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className={`emoji-btn ${formData.profileEmoji === emoji ? 'selected' : ''}`}
                  onClick={() => selectEmoji(emoji)}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="name">Name</label>
            <input
              id="name"
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Your name"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              placeholder="your@email.com"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              placeholder="Enter password"
              required
            />
          </div>

          {error && <div className="error-message">{error}</div>}

          <button type="submit" className="btn btn-primary btn-full">
            Continue
          </button>
        </form>
      </div>
    </div>
  );
}
