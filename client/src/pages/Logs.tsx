import { useState, useEffect, useMemo } from 'react';
import { AlertCircle, AlertTriangle, Info, CheckCircle, Trash2 } from 'lucide-react';

const API_URL = 'http://localhost:3001/api';

interface Log {
  id: number;
  user_id: number;
  source: string;
  level: 'error' | 'warning' | 'info' | 'success';
  message: string;
  details: string | null;
  created_at: string;
}

const LEVEL_ICONS = {
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
  success: CheckCircle,
};

const LEVEL_COLORS = {
  error: '#ef4444',
  warning: '#f59e0b',
  info: '#3b82f6',
  success: '#10b981',
};

export default function Logs() {
  const [logs, setLogs] = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);
  const [sourceFilter, setSourceFilter] = useState<string>('');
  const [levelFilter, setLevelFilter] = useState<string>('');

  useEffect(() => {
    fetchLogs();
  }, []);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (sourceFilter) params.append('source', sourceFilter);
      if (levelFilter) params.append('level', levelFilter);
      params.append('limit', '200');

      const res = await fetch(`${API_URL}/logs?${params.toString()}`, { credentials: 'include' });
      const data = await res.json();
      setLogs(data);
    } catch (error) {
      console.error('Failed to fetch logs:', error);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchLogs();
  }, [sourceFilter, levelFilter]);

  const clearLogs = async () => {
    try {
      const params = new URLSearchParams();
      if (sourceFilter) params.append('source', sourceFilter);

      await fetch(`${API_URL}/logs?${params.toString()}`, {
        credentials: 'include', method: 'DELETE' });
      fetchLogs();
    } catch (error) {
      console.error('Failed to clear logs:', error);
    }
  };

  const groupedLogs = useMemo(() => {
    const groups: Record<string, Log[]> = {};
    logs.forEach(log => {
      if (!groups[log.source]) {
        groups[log.source] = [];
      }
      groups[log.source].push(log);
    });
    return groups;
  }, [logs]);

  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const uniqueSources = useMemo(() => {
    const sources = new Set(logs.map(log => log.source));
    return Array.from(sources);
  }, [logs]);

  const LogIcon = ({ level }: { level: string }) => {
    const Icon = LEVEL_ICONS[level as keyof typeof LEVEL_ICONS] || Info;
    return <Icon size={16} />;
  };

  return (
    <div className="logs-page">
      <div className="page-header">
        <h1>Logs</h1>
        <p>View system events and errors</p>
      </div>

      <div className="logs-filters">
        <div className="logs-filter">
          <label>Source:</label>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
          >
            <option value="">All Sources</option>
            {uniqueSources.map(source => (
              <option key={source} value={source}>{source}</option>
            ))}
          </select>
        </div>

        <div className="logs-filter">
          <label>Level:</label>
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
          >
            <option value="">All Levels</option>
            <option value="error">Errors</option>
            <option value="warning">Warnings</option>
            <option value="info">Info</option>
            <option value="success">Success</option>
          </select>
        </div>

        <button
          className="btn btn-secondary logs-clear-btn"
          onClick={clearLogs}
          disabled={logs.length === 0}
        >
          <Trash2 size={16} />
          Clear Logs
        </button>
      </div>

      {loading ? (
        <div className="loading" style={{ minHeight: '40vh' }}></div>
      ) : logs.length === 0 ? (
        <div className="logs-empty">
          <div className="logs-empty-icon">📋</div>
          <h3>No logs found</h3>
          <p>System events and errors will appear here</p>
        </div>
      ) : (
        <div className="logs-list">
          {Object.entries(groupedLogs).map(([source, sourceLogs]) => (
            <div key={source} className="logs-source-group">
              <div className="logs-source-header">{source}</div>
              {sourceLogs.map(log => (
                <div key={log.id} className="log-item">
                  <div
                    className={`log-icon ${log.level}`}
                    style={{ color: LEVEL_COLORS[log.level] }}
                  >
                    <LogIcon level={log.level} />
                  </div>
                  <div className="log-content">
                    <div className="log-header">
                      <span className="log-source">{source}</span>
                      <span className="log-time">{formatTime(log.created_at)}</span>
                    </div>
                    <div className="log-message">{log.message}</div>
                    {log.details && (
                      <div className="log-details">
                        {typeof log.details === 'string' ? log.details : JSON.stringify(log.details, null, 2)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
