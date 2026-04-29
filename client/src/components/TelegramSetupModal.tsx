import { useState, useEffect } from 'react';
import { X, Send, Check, Copy, ExternalLink, AlertCircle, Loader2 } from 'lucide-react';

const API_URL = 'http://localhost:3001/api';

interface TelegramSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete: () => void;
  initialStep?: number;
}

interface BotInfo {
  id: number;
  username: string;
  first_name: string;
}

export default function TelegramSetupModal({ isOpen, onClose, onComplete, initialStep = 1 }: TelegramSetupModalProps) {
  const [step, setStep] = useState(initialStep);
  const [token, setToken] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [botInfo, setBotInfo] = useState<BotInfo | null>(null);
  const [isValidating, setIsValidating] = useState(false);
  const [isWaitingForMessage, setIsWaitingForMessage] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setStep(initialStep);
      setToken('');
      setWebhookUrl(window.location.origin);
      setBotInfo(null);
      setError(null);
      setIsWaitingForMessage(false);
      setIsConnected(false);
      
      if (initialStep > 1) {
        fetchCurrentStatus();
      }
    }
  }, [isOpen, initialStep]);

  const fetchCurrentStatus = async () => {
    try {
      const userRes = await fetch(`${API_URL}/user`, { credentials: 'include' });
      const user = await userRes.json();
      if (user?.telegram_bot_token) {
        const response = await fetch(`${API_URL}/telegram/validate-token`, {
        credentials: 'include',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: user.telegram_bot_token }),
        });
        const data = await response.json();
        if (data.success && data.bot) {
          setBotInfo(data.bot);
          setToken(user.telegram_bot_token);
        }
      }
      if (user?.telegram_webhook_url) {
        setWebhookUrl(user.telegram_webhook_url);
      }
    } catch (e) {
      console.error('Failed to fetch status:', e);
    }
  };

  const handleValidateAndSaveToken = async () => {
    if (!token.trim()) {
      setError('Please enter your bot token');
      return;
    }

    setIsValidating(true);
    setError(null);

    try {
      const response = await fetch(`${API_URL}/telegram/validate-token`, {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });

      const data = await response.json();

      if (!data.success) {
        setError(data.error || 'Invalid bot token');
        setIsValidating(false);
        return;
      }

      setBotInfo(data.bot);

      // Save token and start the bot (grammY uses long polling)
      const saveResponse = await fetch(`${API_URL}/telegram/save-token`, {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });

      const saveData = await saveResponse.json();
      if (!saveResponse.ok) {
        setError(saveData.error || 'Failed to save token');
        setIsValidating(false);
        return;
      }

      setIsValidating(false);
      setStep(3); // Go directly to waiting for message
      setIsWaitingForMessage(true);
      pollForConnection();
    } catch (e) {
      setError('Failed to validate token');
      setIsValidating(false);
    }
  };

  const pollForConnection = () => {
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${API_URL}/telegram/status`, { credentials: 'include' });
        const data = await res.json();

        if (data.hasChatId) {
          clearInterval(interval);
          setIsWaitingForMessage(false);
          setIsConnected(true);
        }
      } catch (e) {
        console.error('Polling error:', e);
      }
    }, 2000);

    setTimeout(() => {
      clearInterval(interval);
      if (!isConnected) {
        setIsWaitingForMessage(false);
      }
    }, 300000);
  };

  const handleCopyBotUsername = () => {
    if (botInfo?.username) {
      navigator.clipboard.writeText(`@${botInfo.username}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDone = () => {
    onComplete();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="telegram-setup-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close-btn" onClick={onClose}>
          <X size={20} />
        </button>

        <div className="telegram-setup-header">
          <div className="telegram-setup-icon">
            <Send size={32} />
          </div>
          <h2>Connect Telegram</h2>
          <p>Follow the steps below to receive reminders via Telegram</p>
        </div>

        <div className="telegram-setup-steps">
          <div className={`setup-step ${step >= 1 ? 'active' : ''} ${step > 1 ? 'completed' : ''}`}>
            <span className="step-number">1</span>
            <span className="step-label">Bot Token</span>
          </div>
          <div className="step-connector" />
          <div className={`setup-step ${step >= 2 ? 'active' : ''}`}>
            <span className="step-number">2</span>
            <span className="step-label">Link Account</span>
          </div>
        </div>

        {error && (
          <div className="telegram-setup-error">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {step === 1 && (
          <div className="telegram-setup-content">
            <div className="setup-instructions">
              <h3>Get your Bot Token</h3>
              <ol>
                <li>Open Telegram and search for <strong>@BotFather</strong></li>
                <li>Send the command <code>/newbot</code></li>
                <li>Follow the instructions to name your bot</li>
                <li>Copy the token it gives you (looks like: <code>123456789:ABCdef... </code>)</li>
              </ol>
            </div>

            <div className="form-group">
              <label>Bot Token</label>
              <input
                type="text"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="123456789:ABCdefGHIjklMNOpqr..."
                className="modern-input"
                autoFocus
              />
            </div>

            <button
              className="btn btn-primary"
              onClick={handleValidateAndSaveToken}
              disabled={isValidating || !token.trim()}
            >
              {isValidating ? (
                <>
                  <Loader2 size={16} className="spinning" />
                  Validating...
                </>
              ) : (
                <>
                  Save & Next
                  <ExternalLink size={16} />
                </>
              )}
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="telegram-setup-content">
            <div className="setup-instructions">
              <h3>Set Webhook URL (Optional)</h3>
              <p>Enter your domain if you want to use webhooks. Otherwise, long polling will be used automatically.</p>
            </div>

            <div className="form-group">
              <label>Webhook URL (Optional)</label>
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://your-domain.com (optional)"
                className="modern-input"
                autoFocus
              />
            </div>

            <div className="telegram-setup-actions">
              <button
                className="btn btn-primary"
                onClick={async () => {
                  // Save webhook URL if provided
                  if (webhookUrl.trim()) {
                    await fetch(`${API_URL}/telegram/save-webhook`, {
        credentials: 'include',
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ url: webhookUrl }),
                    });
                  }
                  setStep(3);
                  setIsWaitingForMessage(true);
                  pollForConnection();
                }}
              >
                Next
                <ExternalLink size={16} />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="telegram-setup-content">
            {isConnected ? (
              <div className="telegram-setup-success">
                <div className="success-icon">
                  <Check size={48} />
                </div>
                <h3>Connected!</h3>
                <p>Your Telegram is now linked. You'll receive reminders here.</p>
                <button className="btn btn-primary" onClick={handleDone}>
                  Done
                </button>
              </div>
            ) : isWaitingForMessage ? (
              <div className="telegram-setup-waiting">
                <div className="waiting-icon">
                  <Loader2 size={48} className="spinning" />
                </div>
                <h3>Link Your Account</h3>
                <div className="waiting-instructions">
                  <p><strong>1.</strong> Open Telegram</p>
                  <p><strong>2.</strong> Search for your bot: <strong>@{botInfo?.username}</strong></p>
                  <p><strong>3.</strong> Send any message to the bot</p>
                </div>
                <button
                  className="btn btn-secondary copy-bot"
                  onClick={handleCopyBotUsername}
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? 'Copied!' : 'Copy Bot Username'}
                </button>
                <p className="waiting-note">Waiting for message... (This page will update automatically)</p>
              </div>
            ) : (
              <div className="telegram-setup-retry">
                <div className="waiting-icon">
                  <AlertCircle size={48} />
                </div>
                <h3>Waiting for your message</h3>
                <p>If you haven't sent a message to the bot yet, please do so now.</p>
                <button
                  className="btn btn-secondary copy-bot"
                  onClick={handleCopyBotUsername}
                >
                  <Copy size={16} />
                  Copy Bot Username
                </button>
                <button
                  className="btn btn-primary"
                  onClick={() => setIsWaitingForMessage(true)}
                >
                  Start Waiting Again
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
