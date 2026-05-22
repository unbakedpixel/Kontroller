import React, { useEffect, useState } from 'react';
import * as Icons from 'lucide-react';
import type { ButtonConfig } from '../types';
import { GlassCard } from './GlassCard';

interface DashboardProps {
  buttons: ButtonConfig[];
  onNavigateToSettings: () => void;
  onViewLogs?: (id: string, label: string) => void;
  runningStatus?: Record<string, boolean>;
  onStopProcess?: (id: string) => void;
  onLaunchTrigger?: () => void;
}

// Helper to render Lucide icons dynamically
const DynamicIcon = ({ name, className }: { name: string; className?: string }) => {
  if (name && (name.startsWith('data:image/') || name.startsWith('http://') || name.startsWith('https://'))) {
    return <img src={name} alt="Icon" className={className} style={{ width: '24px', height: '24px', objectFit: 'contain', borderRadius: '4px' }} />;
  }
  const IconComponent = (Icons as any)[name];
  if (!IconComponent) {
    // Fallback icon list if the specific one is missing
    const Fallback = Icons.Play || Icons.HelpCircle;
    return <Fallback className={className} size={24} />;
  }
  return <IconComponent className={className} size={24} />;
};

export const Dashboard: React.FC<DashboardProps> = ({ 
  buttons, 
  onNavigateToSettings, 
  onViewLogs,
  runningStatus = {},
  onStopProcess,
  onLaunchTrigger
}) => {
  const [time, setTime] = useState(new Date());
  const [launchingId, setLaunchingId] = useState<string | null>(null);

  // Digital Clock update loop
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  };

  const formatDate = (date: Date) => {
    return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: '2-digit' });
  };

  // Follow-mouse spotlight glow effect handler
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    card.style.setProperty('--mouse-x', `${x}px`);
    card.style.setProperty('--mouse-y', `${y}px`);
  };

  const handleLaunch = async (button: ButtonConfig) => {
    // If it's already running, don't re-launch it (especially for CMD)
    if (button.type === 'cmd' && runningStatus[button.id]) {
      return;
    }

    setLaunchingId(button.id);
    try {
      const response = await fetch(`/api/buttons/${button.id}/launch`, {
        method: 'POST',
      });
      if (!response.ok) {
        console.error('Launch failed');
      } else {
        onLaunchTrigger?.();
      }
    } catch (err) {
      console.error('Error launching app:', err);
    } finally {
      // Clear glow effect after launch feedback
      setTimeout(() => setLaunchingId(null), 800);
    }
  };

  return (
    <div className="app-container animate-fade-in">
      <header>
        <div className="logo-section">
          <h1>
            <Icons.Cpu size={24} className="text-purple" />
            KONTROLLER <span>active</span>
          </h1>
        </div>
        
        {/* System Time and Settings Link */}
        <div className="header-actions">
          <GlassCard className="btn btn-secondary" style={{ cursor: 'default', gap: '16px' }}>
            <span style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--text-main)', letterSpacing: '0.5px' }}>
              {formatTime(time)}
            </span>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              {formatDate(time)}
            </span>
          </GlassCard>
          
          <button className="btn btn-secondary" onClick={onNavigateToSettings}>
            <Icons.Settings size={18} />
            Settings
          </button>
        </div>
      </header>

      {/* Launcher Grid */}
      {buttons.length === 0 ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <GlassCard style={{ padding: '3rem', textAlign: 'center', maxWidth: '400px' }}>
            <Icons.Layers size={48} style={{ color: 'var(--text-muted)', marginBottom: '1rem' }} />
            <h3>No Buttons Configured</h3>
            <p style={{ color: 'var(--text-muted)', margin: '0.5rem 0 1.5rem 0', fontSize: '0.9rem' }}>
              Click Settings above to add custom executables, directories, or scripts.
            </p>
            <button className="btn btn-primary" style={{ margin: '0 auto' }} onClick={onNavigateToSettings}>
              <Icons.Plus size={18} /> Add Your First Button
            </button>
          </GlassCard>
        </div>
      ) : (
        <div className="dashboard-grid animate-slide-up">
          {buttons.map((btn) => {
            const isLarge = btn.size === 'large';
            const isLaunching = launchingId === btn.id;
            const isRunning = runningStatus[btn.id];
            
            return (
              <GlassCard
                key={btn.id}
                interactive={!isRunning}
                glowPreset={btn.color.replace('gradient-', '')}
                className={`dashboard-btn-card ${isLarge ? 'large' : ''} ${btn.color} ${isLaunching ? 'launch-active' : ''}`}
                onMouseMove={handleMouseMove}
                onClick={() => handleLaunch(btn)}
                style={{
                  '--glow-color': `var(--color-${btn.color.replace('gradient-', '')}-glow)`,
                  transform: isLaunching ? 'scale(0.95)' : undefined,
                  boxShadow: isLaunching ? '0 0 30px var(--color-purple)' : undefined,
                  cursor: isRunning ? 'default' : 'pointer'
                } as React.CSSProperties}
              >
                {btn.type === 'cmd' && (
                  <div style={{ position: 'absolute', top: '10px', right: '10px', display: 'flex', gap: '6px', zIndex: 10 }}>
                    {isRunning && (
                      <button
                        className="card-action-btn"
                        title="Stop Running Process"
                        style={{ position: 'static', color: 'var(--color-crimson)', borderColor: 'rgba(239, 68, 68, 0.4)' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onStopProcess?.(btn.id);
                        }}
                      >
                        <Icons.Square size={14} />
                      </button>
                    )}
                    <button
                      className="card-action-btn"
                      title="View Execution Logs"
                      style={{ position: 'static' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onViewLogs?.(btn.id, btn.label);
                      }}
                    >
                      <Icons.FileText size={14} />
                    </button>
                  </div>
                )}
                <div className="card-icon-wrapper" style={{ background: 'rgba(0, 0, 0, 0.25)', position: 'relative' }}>
                  <DynamicIcon name={btn.icon} className="animate-pulse-subtle" />
                  {isRunning && (
                    <span 
                      style={{
                        position: 'absolute',
                        top: '-2px',
                        right: '-2px',
                        width: '10px',
                        height: '10px',
                        borderRadius: '50%',
                        backgroundColor: 'var(--color-emerald)',
                        boxShadow: '0 0 8px var(--color-emerald)',
                        animation: 'pulseGlow 2s infinite'
                      }}
                      title="Running"
                    />
                  )}
                </div>
                <div className="card-info">
                  <div className="card-label">{btn.label}</div>
                  <div className="card-subtext">
                    {btn.type === 'exe' && 'Application'}
                    {btn.type === 'folder' && 'Folder'}
                    {btn.type === 'cmd' && 'Command'}
                  </div>
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}
    </div>
  );
};
