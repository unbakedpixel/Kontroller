import React, { useEffect, useState, useRef } from 'react';
import * as Icons from 'lucide-react';
import { GlassCard } from './GlassCard';

interface LogModalProps {
  buttonId: string;
  buttonLabel: string;
  onClose: () => void;
}

export const LogModal: React.FC<LogModalProps> = ({ buttonId, buttonLabel, onClose }) => {
  const [logs, setLogs] = useState<string>('Loading logs...');
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const consoleRef = useRef<HTMLDivElement>(null);

  const fetchLogs = async () => {
    try {
      const response = await fetch(`/api/buttons/${buttonId}/logs`);
      if (response.ok) {
        const data = await response.json();
        setLogs(data.logs || 'No logs recorded.');
      } else {
        setLogs('Error fetching logs from server.');
      }
    } catch (err) {
      setLogs(`Failed to connect to backend: ${(err as Error).message}`);
    }
  };

  const clearLogs = async () => {
    if (!window.confirm('Are you sure you want to clear the logs for this command?')) return;
    try {
      const response = await fetch(`/api/buttons/${buttonId}/logs/clear`, { method: 'POST' });
      if (response.ok) {
        setLogs('--- Log Cleared ---');
      } else {
        alert('Failed to clear logs on server.');
      }
    } catch (err) {
      alert(`Error clearing logs: ${(err as Error).message}`);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [buttonId]);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(fetchLogs, 2000);
    return () => clearInterval(interval);
  }, [buttonId, autoRefresh]);

  // Auto scroll to bottom when logs update
  useEffect(() => {
    if (consoleRef.current) {
      consoleRef.current.scrollTop = consoleRef.current.scrollHeight;
    }
  }, [logs]);

  return (
    <div className="modal-overlay" style={{ zIndex: 110 }}>
      <GlassCard className="modal-content" style={{ maxWidth: '640px', width: '95%' }}>
        <div className="modal-header">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.2rem' }}>
            <Icons.Terminal size={20} className="text-purple animate-pulse" />
            Execution Logs: {buttonLabel}
          </h2>
          <button className="icon-btn" onClick={onClose}>
            <Icons.X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '8px 0' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              style={{ accentColor: 'var(--color-purple)' }}
            />
            Auto-refresh (2s)
          </label>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem', gap: '4px' }} onClick={fetchLogs}>
              <Icons.RotateCw size={12} />
              Refresh
            </button>
            <button className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem', gap: '4px', color: '#ef4444' }} onClick={clearLogs}>
              <Icons.Trash2 size={12} />
              Clear
            </button>
          </div>
        </div>

        <div className="log-console" ref={consoleRef}>
          {logs}
        </div>

        <div className="modal-footer" style={{ marginTop: '1rem', paddingBottom: 0 }}>
          <button className="btn btn-primary" onClick={onClose}>
            Close Log Viewer
          </button>
        </div>
      </GlassCard>
    </div>
  );
};
