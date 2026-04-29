import { useState } from 'react';
import { Mail, Lock, Eye, EyeOff, User, Zap, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import TimezoneModal from '../components/TimezoneModal';
import toast from 'react-hot-toast';

const EMOJIS = [
  '😀','😃','😄','😁','😆','😅','🤣','😂',
  '🙂','😉','😊','😇','🥰','😍','🤩','😘',
  '😎','🤓','🧐','😏','😋','😛','🤪','😜',
  '🥳','🤗','🤔','🫡','😐','😑','🙄','😬',
];

interface Props {
  onSwitchToLogin: () => void;
}

export default function SignupPage({ onSwitchToLogin }: Props) {
  const { signup } = useAuth();
  const [step, setStep] = useState<'form' | 'timezone'>('form');
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    profileEmoji: '😊',
    profilePicture: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500000) { toast.error('Image must be less than 500KB'); return; }
    const reader = new FileReader();
    reader.onloadend = () => {
      const b64 = reader.result as string;
      setForm(f => ({ ...f, profilePicture: b64, profileEmoji: '' }));
      setImagePreview(b64);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleFormNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.password) {
      toast.error('Please fill in all fields');
      return;
    }
    if (form.password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    setStep('timezone');
  };

  const handleComplete = async (timezone: string) => {
    setLoading(true);
    try {
      await signup({
        name: form.name,
        email: form.email,
        password: form.password,
        timezone,
        profile_picture: form.profilePicture || null,
        profile_emoji: form.profileEmoji || null,
      });
      toast.success('Account created! Welcome to traq 🎉');
    } catch (err: any) {
      toast.error(err.message || 'Sign up failed');
      setStep('form');
    } finally {
      setLoading(false);
    }
  };

  if (step === 'timezone') {
    return <TimezoneModal onConfirm={handleComplete} isRegistration />;
  }

  return (
    <div className="auth-page">
      <div className="auth-card auth-card-wide">
        <div className="auth-logo">
          <div className="auth-logo-icon">
            <Zap size={32} />
          </div>
          <span className="auth-logo-text">traq</span>
        </div>

        <div className="auth-header">
          <h1>Create your account</h1>
          <p>Start tracking your productivity today</p>
        </div>

        <form onSubmit={handleFormNext} className="auth-form">
          {/* Avatar picker */}
          <div className="auth-field">
            <label>Profile Avatar</label>
            <div className="auth-avatar-row">
              <div className="auth-avatar-preview">
                {imagePreview ? (
                  <img src={imagePreview} alt="Profile" className="auth-avatar-img" />
                ) : (
                  <span className="auth-avatar-emoji">{form.profileEmoji || <User size={28} />}</span>
                )}
              </div>
              <div className="auth-avatar-emojis">
                {EMOJIS.slice(0, 16).map(emoji => (
                  <button
                    key={emoji}
                    type="button"
                    className={`auth-emoji-btn ${form.profileEmoji === emoji ? 'selected' : ''}`}
                    onClick={() => setForm(f => ({ ...f, profileEmoji: emoji, profilePicture: '' }))}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
            <label className="auth-upload-label">
              <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
              Or upload a photo
            </label>
          </div>

          <div className="auth-field">
            <label htmlFor="name">Full Name</label>
            <div className="auth-input-wrap">
              <User size={18} className="auth-input-icon" />
              <input
                id="name"
                type="text"
                autoComplete="name"
                placeholder="Your name"
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
                required
                className="auth-input"
              />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="su-email">Email</label>
            <div className="auth-input-wrap">
              <Mail size={18} className="auth-input-icon" />
              <input
                id="su-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={form.email}
                onChange={e => setForm({ ...form, email: e.target.value })}
                required
                className="auth-input"
              />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="su-password">Password</label>
            <div className="auth-input-wrap">
              <Lock size={18} className="auth-input-icon" />
              <input
                id="su-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Min. 6 characters"
                value={form.password}
                onChange={e => setForm({ ...form, password: e.target.value })}
                required
                className="auth-input"
              />
              <button
                type="button"
                className="auth-input-suffix"
                onClick={() => setShowPassword(v => !v)}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? <span className="auth-spinner" /> : 'Continue →'}
          </button>
        </form>

        <p className="auth-switch">
          Already have an account?{' '}
          <button onClick={onSwitchToLogin} className="auth-switch-link">
            <ArrowLeft size={14} style={{ verticalAlign: 'middle' }} /> Sign in
          </button>
        </p>
      </div>
    </div>
  );
}
