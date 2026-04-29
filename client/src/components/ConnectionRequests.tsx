import { useState, useEffect } from 'react';
import { Zap, Check, X, ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';

const API_URL = 'http://localhost:3001/api';

interface PendingConnection {
  id: number;
  label: string;
  domain: string;
  created_at: string;
}

export default function ConnectionRequests() {
  const [requests, setRequests] = useState<PendingConnection[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchRequests = async () => {
    try {
      const res = await fetch(`${API_URL}/keys`, { credentials: 'include' });
      const data = await res.json();
      const pending = data.filter((k: any) => k.status === 'pending' && k.domain);
      setRequests(pending);
    } catch (error) {
      console.error('Failed to fetch connection requests:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
    // Refresh every 30 seconds to catch new requests
    const interval = setInterval(fetchRequests, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleApprove = async (id: number) => {
    const loadToast = toast.loading('Approving connection...');
    try {
      const res = await fetch(`${API_URL}/keys/${id}/approve`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({}),
      });
      if (!res.ok) throw new Error('Failed to approve');
      toast.success('Connection approved!', { id: loadToast });
      fetchRequests();
    } catch (error) {
      toast.error('Failed to approve connection', { id: loadToast });
    }
  };

  const handleReject = async (id: number) => {
    if (!confirm('Reject this connection request?')) return;
    const loadToast = toast.loading('Rejecting connection...');
    try {
      const res = await fetch(`${API_URL}/keys/${id}/reject`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to reject');
      toast.success('Connection rejected', { id: loadToast });
      fetchRequests();
    } catch (error) {
      toast.error('Failed to reject connection', { id: loadToast });
    }
  };

  if (loading || requests.length === 0) return null;

  return (
    <div className="card connection-requests-card" style={{ marginBottom: '24px', border: '1px solid var(--accent-color)', background: 'rgba(99, 102, 241, 0.05)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
        <div style={{ background: 'var(--accent-color)', color: 'white', padding: '8px', borderRadius: '12px' }}>
          <Zap size={20} />
        </div>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Connection Requests</h3>
          <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>External applications want to connect to your account</p>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {requests.map(req => (
          <div key={req.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px', background: 'var(--bg-elevated)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>{req.label}</span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <ExternalLink size={12} />
                {req.domain}
              </span>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button 
                onClick={() => handleReject(req.id)}
                className="btn btn-secondary btn-sm"
                style={{ padding: '6px 12px', color: 'var(--danger-color)' }}
              >
                <X size={16} style={{ marginRight: '4px' }} />
                Reject
              </button>
              <button 
                onClick={() => handleApprove(req.id)}
                className="btn btn-primary btn-sm"
                style={{ padding: '6px 12px' }}
              >
                <Check size={16} style={{ marginRight: '4px' }} />
                Approve
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
