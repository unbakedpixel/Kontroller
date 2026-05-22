import { useEffect, useState } from 'react';
import { Dashboard } from './components/Dashboard';
import { Settings } from './components/Settings';
import { LogModal } from './components/LogModal';
import type { ButtonConfig } from './types';

function App() {
  const [buttons, setButtons] = useState<ButtonConfig[]>([]);
  const [currentView, setCurrentView] = useState<'dashboard' | 'settings'>('dashboard');
  const [activeLogButton, setActiveLogButton] = useState<{ id: string; label: string } | null>(null);
  const [runningStatus, setRunningStatus] = useState<Record<string, boolean>>({});

  useEffect(() => {
    // Simple hash-based router
    const handleHashChange = () => {
      if (window.location.hash === '#settings') {
        setCurrentView('settings');
      } else {
        setCurrentView('dashboard');
      }
    };

    handleHashChange(); // Check hash on mount

    window.addEventListener('hashchange', handleHashChange);
    fetchButtons();
    fetchRunningStatus();

    const interval = setInterval(fetchRunningStatus, 3000);

    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      clearInterval(interval);
    };
  }, []);

  const fetchButtons = async () => {
    try {
      const response = await fetch('/api/buttons');
      if (response.ok) {
        const data = await response.json();
        setButtons(data);
      }
    } catch (err) {
      console.error('Error fetching buttons list:', err);
    }
  };

  const fetchRunningStatus = async () => {
    try {
      const response = await fetch('/api/buttons/status');
      if (response.ok) {
        const data = await response.json();
        setRunningStatus(data);
      }
    } catch (err) {
      console.error('Error fetching running status:', err);
    }
  };

  const handleStopProcess = async (id: string) => {
    try {
      const response = await fetch(`/api/buttons/${id}/stop`, { method: 'POST' });
      if (response.ok) {
        fetchRunningStatus();
      }
    } catch (err) {
      console.error('Error stopping process:', err);
    }
  };

  const navigateToSettings = async () => {
    try {
      await fetch('/api/open-settings', { method: 'POST' });
    } catch (err) {
      console.error('Failed to open settings window:', err);
    }
  };

  const navigateToDashboard = () => {
    window.location.hash = '';
  };

  return (
    <>
      {currentView === 'dashboard' ? (
        <Dashboard 
          buttons={buttons} 
          onNavigateToSettings={navigateToSettings} 
          onViewLogs={(id, label) => setActiveLogButton({ id, label })}
          runningStatus={runningStatus}
          onStopProcess={handleStopProcess}
          onLaunchTrigger={() => setTimeout(fetchRunningStatus, 300)}
        />
      ) : (
        <Settings 
          buttons={buttons} 
          setButtons={setButtons} 
          onNavigateToDashboard={navigateToDashboard} 
          onViewLogs={(id, label) => setActiveLogButton({ id, label })}
          runningStatus={runningStatus}
          onStopProcess={handleStopProcess}
        />
      )}
      {activeLogButton && (
        <LogModal
          buttonId={activeLogButton.id}
          buttonLabel={activeLogButton.label}
          onClose={() => setActiveLogButton(null)}
        />
      )}
    </>
  );
}

export default App;
