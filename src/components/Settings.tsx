import React, { useEffect, useState } from 'react';
import * as Icons from 'lucide-react';
import type { ButtonConfig, ScreenInfo, AppConfig } from '../types';
import { GlassCard } from './GlassCard';

interface SettingsProps {
  buttons: ButtonConfig[];
  setButtons: React.Dispatch<React.SetStateAction<ButtonConfig[]>>;
  onNavigateToDashboard: () => void;
  onViewLogs?: (id: string, label: string) => void;
  runningStatus?: Record<string, boolean>;
  onStopProcess?: (id: string) => void;
}

// Icon list options for button configuration
const ICON_OPTIONS = [
  'Play', 'Terminal', 'Folder', 'Monitor', 'Chrome', 'Cpu', 'Gamepad', 'Music',
  'Code', 'Image', 'Video', 'Sparkles', 'Globe', 'Database', 'Activity',
  'FileText', 'Layers', 'ExternalLink', 'HardDrive', 'Layers3', 'Shield', 'Zap'
];

// Color preset options
const COLOR_PRESETS = [
  { class: 'gradient-blue', name: 'Blue Glow' },
  { class: 'gradient-purple', name: 'Purple Neon' },
  { class: 'gradient-crimson', name: 'Crimson Eclipse' },
  { class: 'gradient-emerald', name: 'Emerald Wave' },
  { class: 'gradient-gold', name: 'Cyber Gold' },
  { class: 'gradient-pink', name: 'Hot Pink' },
  { class: 'gradient-dark', name: 'Slate Dark' }
];

const DynamicIcon = ({ name, size = 18, className }: { name: string; size?: number; className?: string }) => {
  if (name && (name.startsWith('data:image/') || name.startsWith('http://') || name.startsWith('https://'))) {
    return <img src={name} alt="Icon" className={className} style={{ width: size, height: size, objectFit: 'contain', borderRadius: '4px' }} />;
  }
  const IconComponent = (Icons as any)[name] || Icons.HelpCircle;
  return <IconComponent className={className} size={size} />;
};

export const Settings: React.FC<SettingsProps> = ({ 
  buttons, 
  setButtons, 
  onNavigateToDashboard, 
  onViewLogs,
  runningStatus = {},
  onStopProcess
}) => {
  const [screens, setScreens] = useState<ScreenInfo[]>([]);
  const [config, setConfig] = useState<AppConfig>({
    targetScreenDeviceName: '',
    autoDetectSmallScreens: true,
    widthThreshold: 1366,
    heightThreshold: 800
  });

  const [loading, setLoading] = useState(true);
  const [screensLoading, setScreensLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingButton, setEditingButton] = useState<ButtonConfig | null>(null);
  const [browsingPath, setBrowsingPath] = useState(false);

  // Modal Form State
  const [formLabel, setFormLabel] = useState('');
  const [formType, setFormType] = useState<'exe' | 'folder' | 'cmd'>('exe');
  const [formPath, setFormPath] = useState('');
  const [formIcon, setFormIcon] = useState('Play');
  const [formColor, setFormColor] = useState('gradient-blue');
  const [formSize, setFormSize] = useState<'normal' | 'large'>('normal');

  // Installed Apps Autocomplete State
  const [installedApps, setInstalledApps] = useState<{ name: string; path: string }[]>([]);
  const [installedAppsLoading, setInstalledAppsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAppDropdown, setShowAppDropdown] = useState(false);

  // App Logo Extraction State
  const [extractedIcon, setExtractedIcon] = useState<string | null>(null);
  const [extractingIcon, setExtractingIcon] = useState(false);

  const handleExtractIcon = async (pathStr: string, shouldAutoSelect: boolean = true) => {
    if (!pathStr) return;
    const clean = pathStr.trim().replace(/^"(.*)"$/, '$1');
    const isExe = clean.toLowerCase().endsWith('.exe') || clean.includes('.exe ') || clean.includes('.exe"');
    if (!isExe) {
      setExtractedIcon(null);
      return;
    }

    setExtractingIcon(true);
    try {
      const response = await fetch('/api/extract-icon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: pathStr }),
      });
      if (response.ok) {
        const data = await response.json();
        if (data.success && data.icon) {
          setExtractedIcon(data.icon);
          if (shouldAutoSelect) {
            setFormIcon(data.icon);
          }
        } else {
          setExtractedIcon(null);
        }
      } else {
        setExtractedIcon(null);
      }
    } catch (err) {
      console.error('Error extracting icon:', err);
      setExtractedIcon(null);
    } finally {
      setExtractingIcon(false);
    }
  };

  useEffect(() => {
    if (!isModalOpen || !formPath || formType !== 'exe') {
      if (editingButton && editingButton.icon.startsWith('data:image/')) {
        setExtractedIcon(editingButton.icon);
      } else {
        setExtractedIcon(null);
      }
      return;
    }

    const timer = setTimeout(() => {
      if (editingButton && formPath === editingButton.path) {
        if (editingButton.icon.startsWith('data:image/')) {
          setExtractedIcon(editingButton.icon);
        } else {
          handleExtractIcon(formPath, false);
        }
        return;
      }

      const shouldAutoSelect = !editingButton || formIcon.startsWith('data:image/');
      handleExtractIcon(formPath, shouldAutoSelect);
    }, 500);

    return () => clearTimeout(timer);
  }, [formPath, formType, isModalOpen]);

  // Load screens and config on mount
  useEffect(() => {
    fetchConfig();
    fetchScreens();
  }, []);

  const fetchInstalledApps = async () => {
    if (installedApps.length > 0) return;
    setInstalledAppsLoading(true);
    try {
      const response = await fetch('/api/installed-apps');
      if (response.ok) {
        const data = await response.json();
        setInstalledApps(data);
      }
    } catch (err) {
      console.error('Error fetching installed apps:', err);
    } finally {
      setInstalledAppsLoading(false);
    }
  };

  useEffect(() => {
    if (isModalOpen && formType === 'exe') {
      fetchInstalledApps();
    }
  }, [isModalOpen, formType]);

  const fetchConfig = async () => {
    try {
      const response = await fetch('/api/config');
      if (response.ok) {
        const data = await response.json();
        setConfig(data);
      }
    } catch (err) {
      console.error('Error fetching config:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchScreens = async () => {
    setScreensLoading(true);
    try {
      const response = await fetch('/api/screens');
      if (response.ok) {
        const data = await response.json();
        setScreens(data);
      }
    } catch (err) {
      console.error('Error fetching screens:', err);
    } finally {
      setScreensLoading(false);
    }
  };

  const saveGlobalConfig = async (newConfig: AppConfig) => {
    setConfig(newConfig);
    try {
      await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appConfig: newConfig }),
      });
    } catch (err) {
      console.error('Error saving global config:', err);
    }
  };

  // Open modal to add a new button
  const handleAddButtonClick = () => {
    setEditingButton(null);
    setFormLabel('');
    setFormType('exe');
    setFormPath('');
    setFormIcon('Play');
    setFormColor('gradient-blue');
    setFormSize('normal');
    setExtractedIcon(null);
    setIsModalOpen(true);
  };

  // Open modal to edit a button
  const handleEditButtonClick = (btn: ButtonConfig) => {
    setEditingButton(btn);
    setFormLabel(btn.label);
    setFormType(btn.type);
    setFormPath(btn.path);
    setFormIcon(btn.icon);
    setFormColor(btn.color);
    setFormSize(btn.size);
    if (btn.icon && btn.icon.startsWith('data:image/')) {
      setExtractedIcon(btn.icon);
    } else {
      setExtractedIcon(null);
    }
    setIsModalOpen(true);
  };

  // Delete button
  const handleDeleteButton = async (id: string) => {
    const updated = buttons.filter(b => b.id !== id);
    setButtons(updated);
    try {
      await fetch('/api/buttons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buttons: updated }),
      });
    } catch (err) {
      console.error('Error deleting button:', err);
    }
  };

  // Test launch button
  const handleTestLaunch = async (id: string) => {
    try {
      const response = await fetch(`/api/buttons/${id}/launch`, { method: 'POST' });
      if (!response.ok) {
        alert('Test launch failed. Please verify the target path.');
      }
    } catch (err) {
      console.error('Test launch error:', err);
    }
  };

  // Move button layout order
  const handleMoveButton = async (index: number, direction: 'up' | 'down') => {
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= buttons.length) return;

    const updated = [...buttons];
    const temp = updated[index];
    updated[index] = updated[newIndex];
    updated[newIndex] = temp;

    setButtons(updated);
    try {
      await fetch('/api/buttons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buttons: updated }),
      });
    } catch (err) {
      console.error('Error moving button:', err);
    }
  };

  // Browse file path using PowerShell backend dialog
  const handleBrowseFile = async () => {
    setBrowsingPath(true);
    try {
      const response = await fetch('/api/select-file', { method: 'POST' });
      if (response.ok) {
        const data = await response.json();
        if (data.path) {
          setFormPath(data.path);
          // Set label if empty
          if (!formLabel) {
            const parts = data.path.split(/[\\/]/);
            const fileName = parts[parts.length - 1];
            // remove extension
            setFormLabel(fileName.replace(/\.[^/.]+$/, ''));
          }
        }
      }
    } catch (err) {
      console.error('Error browsing file:', err);
    } finally {
      setBrowsingPath(false);
    }
  };

  // Browse folder path using PowerShell backend dialog
  const handleBrowseFolder = async () => {
    setBrowsingPath(true);
    try {
      const response = await fetch('/api/select-folder', { method: 'POST' });
      if (response.ok) {
        const data = await response.json();
        if (data.path) {
          setFormPath(data.path);
          // Set label if empty
          if (!formLabel) {
            const parts = data.path.split(/[\\/]/);
            setFormLabel(parts[parts.length - 1] || 'Folder');
          }
        }
      }
    } catch (err) {
      console.error('Error browsing folder:', err);
    } finally {
      setBrowsingPath(false);
    }
  };

  // Save button form
  const handleSaveButton = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formLabel || !formPath) {
      alert('Please fill out all fields.');
      return;
    }

    let updatedButtons: ButtonConfig[];

    if (editingButton) {
      // Modify existing
      updatedButtons = buttons.map(b => b.id === editingButton.id ? {
        ...b,
        label: formLabel,
        type: formType,
        path: formPath,
        icon: formIcon,
        color: formColor,
        size: formSize
      } : b);
    } else {
      // Create new
      const newBtn: ButtonConfig = {
        id: `btn-${Date.now()}`,
        label: formLabel,
        type: formType,
        path: formPath,
        icon: formIcon,
        color: formColor,
        size: formSize
      };
      updatedButtons = [...buttons, newBtn];
    }

    setButtons(updatedButtons);
    setIsModalOpen(false);

    try {
      await fetch('/api/buttons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buttons: updatedButtons }),
      });
    } catch (err) {
      console.error('Error saving buttons list:', err);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center' }}>
        <Icons.Loader size={36} className="animate-spin text-purple" />
      </div>
    );
  }

  return (
    <div className="app-container animate-fade-in">
      <header>
        <div className="logo-section">
          <h1>
            <Icons.Settings size={24} className="text-purple animate-spin" style={{ animationDuration: '8s' }} />
            Launcher Settings
          </h1>
        </div>
        <button className="btn btn-primary" onClick={onNavigateToDashboard}>
          <Icons.LayoutDashboard size={18} />
          Go to Dashboard
        </button>
      </header>

      <div className="settings-container">
        {/* Sidebar: Global Config & Display Management */}
        <div className="settings-sidebar animate-slide-up">
          <GlassCard className="setting-card">
            <h2>
              <Icons.Monitor size={18} />
              Connected Displays
              <button 
                onClick={fetchScreens} 
                disabled={screensLoading}
                className="icon-btn" 
                style={{ marginLeft: 'auto' }}
                title="Refresh Screens"
              >
                <Icons.RotateCw size={14} className={screensLoading ? 'animate-spin' : ''} />
              </button>
            </h2>

            <div style={{ marginBottom: '1.25rem' }}>
              {screens.map(scr => {
                const isTargeted = config.targetScreenDeviceName === scr.DeviceName || 
                  (config.autoDetectSmallScreens && !scr.Primary && (scr.Width <= config.widthThreshold || scr.Height <= config.heightThreshold));
                
                return (
                  <div 
                    key={scr.DeviceName}
                    onClick={() => saveGlobalConfig({ ...config, targetScreenDeviceName: scr.DeviceName, autoDetectSmallScreens: false })}
                    className={`screen-item ${isTargeted ? 'targeted' : ''}`}
                  >
                    <div className="screen-meta">
                      <span className="screen-name">
                        {scr.DeviceName}
                        {scr.Primary && <span className="badge badge-purple">Primary</span>}
                        {isTargeted && <span className="badge badge-blue">Target</span>}
                      </span>
                      <span className="screen-res">{scr.Width}x{scr.Height} (Offset: {scr.X},{scr.Y})</span>
                    </div>
                    {isTargeted && <Icons.Check size={16} className="text-blue" />}
                  </div>
                );
              })}
            </div>

            <div className="setting-row">
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input 
                  type="checkbox"
                  checked={config.autoDetectSmallScreens}
                  onChange={(e) => saveGlobalConfig({ ...config, autoDetectSmallScreens: e.target.checked })}
                  style={{ accentColor: 'var(--color-purple)' }}
                />
                Auto-detect Small Screens
              </label>
            </div>

            {config.autoDetectSmallScreens && (
              <>
                <div className="setting-row">
                  <label>Max Width Threshold (px)</label>
                  <input 
                    type="number" 
                    value={config.widthThreshold}
                    onChange={(e) => saveGlobalConfig({ ...config, widthThreshold: parseInt(e.target.value) || 1280 })}
                  />
                </div>
                <div className="setting-row">
                  <label>Max Height Threshold (px)</label>
                  <input 
                    type="number" 
                    value={config.heightThreshold}
                    onChange={(e) => saveGlobalConfig({ ...config, heightThreshold: parseInt(e.target.value) || 800 })}
                  />
                </div>
              </>
            )}

            {!config.autoDetectSmallScreens && config.targetScreenDeviceName && (
              <button 
                className="btn btn-secondary" 
                style={{ width: '100%', marginTop: '10px', fontSize: '0.8rem' }}
                onClick={() => saveGlobalConfig({ ...config, targetScreenDeviceName: '', autoDetectSmallScreens: true })}
              >
                Reset to Auto-Detect
              </button>
            )}
          </GlassCard>
        </div>

        {/* Main Content: Programmable Buttons Manager */}
        <div className="settings-main animate-slide-up" style={{ animationDelay: '0.1s' }}>
          <GlassCard className="setting-card" style={{ flex: 1 }}>
            <div className="buttons-list-header">
              <h2>
                <Icons.Layers size={18} />
                Button Configuration
              </h2>
              <button className="btn btn-primary btn-secondary" onClick={handleAddButtonClick}>
                <Icons.Plus size={16} /> Add Button
              </button>
            </div>

            {buttons.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-muted)' }}>
                <Icons.Sparkles size={32} style={{ marginBottom: '10px', opacity: 0.5 }} />
                <p>No buttons configured yet. Click "Add Button" to populate your dashboard.</p>
              </div>
            ) : (
              <div className="config-buttons-grid">
                {buttons.map((btn, index) => (
                  <GlassCard key={btn.id} className="config-button-card">
                    {/* Action buttons (hover state) */}
                    <div className="btn-actions">
                      <button 
                        onClick={() => handleMoveButton(index, 'up')}
                        disabled={index === 0}
                        className="icon-btn"
                        title="Move Up"
                      >
                        <Icons.ArrowUp size={14} />
                      </button>
                      <button 
                        onClick={() => handleMoveButton(index, 'down')}
                        disabled={index === buttons.length - 1}
                        className="icon-btn"
                        title="Move Down"
                      >
                        <Icons.ArrowDown size={14} />
                      </button>
                      <button 
                        onClick={() => handleEditButtonClick(btn)}
                        className="icon-btn"
                        title="Edit Button"
                      >
                        <Icons.Edit2 size={14} />
                      </button>
                      <button 
                        onClick={() => handleDeleteButton(btn.id)}
                        className="icon-btn icon-btn-danger"
                        title="Delete Button"
                      >
                        <Icons.Trash2 size={14} />
                      </button>
                    </div>

                    <div className={`card-icon-wrapper ${btn.color}`} style={{ marginBottom: 0, width: '40px', height: '40px', borderRadius: '10px', position: 'relative' }}>
                      <DynamicIcon name={btn.icon} size={20} />
                      {runningStatus[btn.id] && (
                        <span 
                          style={{
                            position: 'absolute',
                            top: '-2px',
                            right: '-2px',
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            backgroundColor: 'var(--color-emerald)',
                            boxShadow: '0 0 6px var(--color-emerald)',
                            animation: 'pulseGlow 2s infinite'
                          }}
                        />
                      )}
                    </div>

                    <div className="card-details">
                      <span className="card-details-title">{btn.label}</span>
                      <span className="card-details-path">{btn.path}</span>
                      
                      <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                        <span className="badge badge-purple" style={{ fontSize: '0.65rem' }}>
                          {btn.type === 'exe' ? 'App' : btn.type === 'folder' ? 'Folder' : 'CMD'}
                        </span>
                        <span className="badge badge-blue" style={{ fontSize: '0.65rem' }}>
                          {btn.size === 'large' ? 'Large' : 'Normal'}
                        </span>
                        {!runningStatus[btn.id] && (
                          <button 
                            onClick={() => handleTestLaunch(btn.id)}
                            style={{ 
                              background: 'transparent', 
                              border: 'none', 
                              color: 'var(--color-blue)', 
                              fontSize: '0.65rem', 
                              cursor: 'pointer',
                              padding: '0 4px',
                              fontWeight: 600
                            }}
                          >
                            Test Launch
                          </button>
                        )}
                        {btn.type === 'cmd' && (
                          <button 
                            onClick={() => onViewLogs?.(btn.id, btn.label)}
                            style={{ 
                              background: 'transparent', 
                              border: 'none', 
                              color: 'var(--color-purple)', 
                              fontSize: '0.65rem', 
                              cursor: 'pointer',
                              padding: '0 4px',
                              fontWeight: 600
                            }}
                          >
                            View Logs
                          </button>
                        )}
                        {btn.type === 'cmd' && runningStatus[btn.id] && (
                          <button 
                            onClick={() => onStopProcess?.(btn.id)}
                            style={{ 
                              background: 'transparent', 
                              border: 'none', 
                              color: 'var(--color-crimson)', 
                              fontSize: '0.65rem', 
                              cursor: 'pointer',
                              padding: '0 4px',
                              fontWeight: 600
                            }}
                          >
                            Stop Process
                          </button>
                        )}
                      </div>
                    </div>
                  </GlassCard>
                ))}
              </div>
            )}
          </GlassCard>
        </div>
      </div>

      {/* Add / Edit Button Modal dialog */}
      {isModalOpen && (
        <div className="modal-overlay">
          <GlassCard className="modal-content">
            <div className="modal-header">
              <h2>{editingButton ? 'Edit Button' : 'Add Custom Button'}</h2>
              <button className="icon-btn" onClick={() => setIsModalOpen(false)}>
                <Icons.X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveButton}>
              <div className="setting-row">
                <label>Action Type</label>
                <div className="type-selector">
                  <div 
                    onClick={() => setFormType('exe')}
                    className={`type-option ${formType === 'exe' ? 'active' : ''}`}
                  >
                    Launch App (.exe)
                  </div>
                  <div 
                    onClick={() => setFormType('folder')}
                    className={`type-option ${formType === 'folder' ? 'active' : ''}`}
                  >
                    Open Folder
                  </div>
                  <div 
                    onClick={() => setFormType('cmd')}
                    className={`type-option ${formType === 'cmd' ? 'active' : ''}`}
                  >
                    Run CMD
                  </div>
                </div>
              </div>

              <div className="setting-row">
                <label>Target Path / Command</label>
                {formType === 'exe' ? (
                  <div style={{ position: 'relative' }}>
                    <div className="input-with-action">
                      <input 
                        type="text" 
                        placeholder="C:\Program Files\...\app.exe or start typing to search installed..."
                        value={formPath}
                        onChange={(e) => {
                          setFormPath(e.target.value);
                          setSearchQuery(e.target.value);
                          setShowAppDropdown(true);
                        }}
                        onFocus={() => {
                          setSearchQuery(formPath);
                          setShowAppDropdown(true);
                        }}
                        onBlur={() => {
                          setTimeout(() => setShowAppDropdown(false), 200);
                        }}
                        required
                      />
                      <button 
                        type="button" 
                        onClick={handleBrowseFile} 
                        disabled={browsingPath}
                        className="btn btn-secondary"
                        style={{ padding: '0 12px' }}
                        title="Browse computer for file"
                      >
                        {browsingPath ? <Icons.Loader size={16} className="animate-spin" /> : <Icons.FileSearch size={16} />}
                      </button>
                    </div>
                    
                    {showAppDropdown && (
                      <div 
                        className="glass"
                        style={{
                          position: 'absolute',
                          top: '100%',
                          left: 0,
                          right: 0,
                          maxHeight: '220px',
                          overflowY: 'auto',
                          zIndex: 1000,
                          marginTop: '4px',
                          background: 'rgba(15, 12, 28, 0.98)',
                          border: '1px solid var(--glass-border-hover)',
                          boxShadow: '0 10px 30px rgba(0,0,0,0.6)',
                          borderRadius: '8px'
                        }}
                      >
                        {installedAppsLoading ? (
                          <div style={{ padding: '12px', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)' }}>
                            <Icons.Loader size={14} className="animate-spin text-purple" />
                            <span>Scanning installed apps...</span>
                          </div>
                        ) : (() => {
                          const filteredApps = installedApps.filter(app => 
                            app.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            app.path.toLowerCase().includes(searchQuery.toLowerCase())
                          );
                          
                          if (filteredApps.length === 0) {
                            return (
                              <div style={{ padding: '12px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                                No matching installed apps found. Paste path or browse.
                              </div>
                            );
                          }
                          
                          return filteredApps.map(app => (
                            <div
                              key={app.name + app.path}
                              onClick={() => {
                                setFormPath(app.path);
                                setFormLabel(app.name);
                                const nameLower = app.name.toLowerCase();
                                if (nameLower.includes('game') || nameLower.includes('steam')) setFormIcon('Gamepad');
                                else if (nameLower.includes('code') || nameLower.includes('visual studio')) setFormIcon('Code');
                                else if (nameLower.includes('chrome') || nameLower.includes('browser') || nameLower.includes('firefox')) setFormIcon('Chrome');
                                else if (nameLower.includes('music') || nameLower.includes('spotify')) setFormIcon('Music');
                                else if (nameLower.includes('terminal') || nameLower.includes('cmd') || nameLower.includes('powershell')) setFormIcon('Terminal');
                                else if (nameLower.includes('photoshop') || nameLower.includes('paint') || nameLower.includes('design')) setFormIcon('Image');
                                else setFormIcon('Play');
                                setShowAppDropdown(false);
                              }}
                              className="dropdown-item"
                              style={{
                                padding: '10px 12px',
                                cursor: 'pointer',
                                borderBottom: '1px solid rgba(255,255,255,0.03)',
                                textAlign: 'left'
                              }}
                            >
                              <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-main)' }}>{app.name}</div>
                              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{app.path}</div>
                            </div>
                          ));
                        })()}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="input-with-action">
                    <input 
                      type="text" 
                      placeholder={
                        formType === 'folder' ? 'C:\\Users\\...\\Documents' :
                        'cmd.exe command here'
                      }
                      value={formPath}
                      onChange={(e) => setFormPath(e.target.value)}
                      required
                    />
                    {formType === 'folder' && (
                      <button 
                        type="button" 
                        onClick={handleBrowseFolder} 
                        disabled={browsingPath}
                        className="btn btn-secondary"
                        style={{ padding: '0 12px' }}
                      >
                        {browsingPath ? <Icons.Loader size={16} className="animate-spin" /> : <Icons.FolderOpen size={16} />}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="setting-row">
                <label>Button Label</label>
                <input 
                  type="text" 
                  placeholder="e.g. Photoshop" 
                  value={formLabel}
                  onChange={(e) => setFormLabel(e.target.value)}
                  required
                />
              </div>

              <div className="setting-row">
                <label>Select Icon</label>
                <div className="icon-catalog">
                  {extractingIcon && (
                    <div 
                      className="catalog-icon-item" 
                      style={{ background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      title="Extracting App Logo..."
                    >
                      <Icons.Loader size={16} className="animate-spin text-purple" />
                    </div>
                  )}
                  {!extractingIcon && extractedIcon && (
                    <button
                      type="button"
                      onClick={() => setFormIcon(extractedIcon)}
                      className={`catalog-icon-item ${formIcon === extractedIcon ? 'active' : ''}`}
                      title="Use App Logo"
                      style={{ background: 'transparent', padding: 0, overflow: 'hidden' }}
                    >
                      <img 
                        src={extractedIcon} 
                        alt="App Logo" 
                        style={{ 
                          width: 22, 
                          height: 22, 
                          objectFit: 'contain', 
                          borderRadius: '4px',
                          filter: formIcon === extractedIcon ? 'none' : 'grayscale(30%) opacity(80%)'
                        }} 
                      />
                    </button>
                  )}
                  {ICON_OPTIONS.map(iconName => (
                    <button 
                      key={iconName}
                      type="button"
                      onClick={() => setFormIcon(iconName)}
                      className={`catalog-icon-item ${formIcon === iconName ? 'active' : ''}`}
                      title={iconName}
                      style={{ background: 'transparent' }}
                    >
                      <DynamicIcon name={iconName} size={18} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="setting-row">
                <label>Color Theme</label>
                <div className="presets-grid">
                  {COLOR_PRESETS.map(preset => (
                    <div 
                      key={preset.class}
                      onClick={() => setFormColor(preset.class)}
                      className={`preset-item ${preset.class} ${formColor === preset.class ? 'active' : ''}`}
                      title={preset.name}
                    />
                  ))}
                </div>
              </div>

              <div className="setting-row">
                <label>Grid Button Size</label>
                <select 
                  value={formSize} 
                  onChange={(e) => setFormSize(e.target.value as 'normal' | 'large')}
                >
                  <option value="normal">Normal (Grid Cell)</option>
                  <option value="large">Large (Spans 2 Columns)</option>
                </select>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  <Icons.Save size={16} /> Save Button
                </button>
              </div>
            </form>
          </GlassCard>
        </div>
      )}
    </div>
  );
};
