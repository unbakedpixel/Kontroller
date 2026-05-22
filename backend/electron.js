import { app, BrowserWindow, screen, Tray, Menu, nativeImage } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import { startServer, closeServer, openSettingsWindow, loadConfig } from './server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Keep global references to prevent garbage collection
let tray = null;
let dashboardWindow = null;
let manuallyClosed = false;

// Request single instance lock
const instanceLock = app.requestSingleInstanceLock();
if (!instanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    // Focus settings window if someone tries to open another instance
    openSettingsWindow();
  });
}

async function initApp() {
  // 1. Start the Express API server
  await startServer();

  // 2. Create the system tray icon and menu
  createTray();

  // 3. Perform initial display scan
  updateDashboardWindows();

  // 4. Listen to native display topology changes (instant event callbacks!)
  screen.on('display-added', () => {
    console.log('Native Event: Display Added');
    updateDashboardWindows();
  });

  screen.on('display-removed', () => {
    console.log('Native Event: Display Removed');
    updateDashboardWindows();
  });

  screen.on('display-metrics-changed', () => {
    console.log('Native Event: Display Metrics Changed');
    updateDashboardWindows();
  });
}

function createTray() {
  // Base64 encoded 32x32 transparent purple circle PNG
  const base64Data = 'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAACXBIWXMAAAsTAAALEwEAmpwYAAACR0lEQVRYw+2XS0hUURjHf+fceccZfEzNhElWESUtpEWtqLAFaVGLtIjalYu2rYtWrdtWEbVp26KFiFYRtYgWBUlRCEZp5eSjM3PvPTf3tLjTjM44o5OHbga+y+Gc7/z/7zvnfOc7wnK4X7hfuF8UfN/X11dqa2urGhoaCgCJiIgg1nAcx6kURaFUVZWXy+X6xMXFRZfL5VL7+/tLcRyHMv+F5xUu1gBojDEopSClxHEcXNeFlBJSSpx/YwzGGIwxF/6F11VVoaqqklJKKaWUlFLF/z+fzzchv6qq5PP5jM/nK5rL5Sjm8/mKK5WKklLK4/GompoaRVVVKV0qFSwuLpYYY9AYgzEGpRTD4+PjlXh5eRmA9fV1dnd32dvbY2dnh+3tbba3t9ne3mZtbQ2A9fV1/cE0Tf0BYwzT09NVmJ6erpp2d3fZ2dmptHw+3/jFm1dVVcVoNMrMzEylFY1GGY1GFR8fH53P50sArK2tsba2Vmq5XC69uLjIzs4OR0dHFItFNjc3qa+vp7a2lpqaGmpra6mqqqKqql89PDykWq1SLpfZ39/n6OiIarXKcDjECw4ODigWi5/j5eVlAMbX1hgaGqK1tZXOzk46Ozs/x0NDQwwNDTExMVGFiYkJAEbX1hgcHKSpqYm2tjba2tpqa2trGBoaYnBwkImJiSoMDQ3xJ3v+GZ7/M/8Mzz+efzz+j+e/suef4fk/83/mzz/+MzwfDAb/vMHb29ufgG1lZcXa3t52pizL/gTY/H6/3+v1urKystLhcrne1tXVuQCqqqpcVVVVLn8C0/C/WlCjKxQAAAAASUVORK5CYII=';
  const iconBuffer = Buffer.from(base64Data, 'base64');
  const trayIcon = nativeImage.createFromBuffer(iconBuffer);
  tray = new Tray(trayIcon);

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Kontroller Dashboard',
      enabled: false
    },
    { type: 'separator' },
    {
      label: 'Show Dashboard',
      click: () => {
        manuallyClosed = false; // Reset manually closed override
        updateDashboardWindows();
      }
    },
    {
      label: 'Configure Buttons...',
      click: () => {
        openSettingsWindow();
      }
    },
    { type: 'separator' },
    {
      label: 'Exit',
      click: () => {
        app.quit();
      }
    }
  ]);

  tray.setToolTip('Kontroller Launcher');
  tray.setContextMenu(contextMenu);

  // Double-clicking the tray icon opens the button editor
  tray.on('double-click', () => {
    openSettingsWindow();
  });
}

function updateDashboardWindows() {
  const displays = screen.getAllDisplays();
  const activeConfig = loadConfig();
  const config = activeConfig.appConfig;

  let targetDisplay = null;

  if (config.targetScreenDeviceName) {
    // In server.js we format screens as `Display ${d.id}`
    targetDisplay = displays.find(d => `Display ${d.id}` === config.targetScreenDeviceName);
  }

  // If no manually selected display is found (or targeting is on auto-detect), use auto-detect criteria
  if (!targetDisplay && config.autoDetectSmallScreens) {
    targetDisplay = displays.find(d => {
      // Must be a secondary screen (not positioned at origin 0,0)
      const isSecondary = d.bounds.x !== 0 || d.bounds.y !== 0;
      const isSmall = d.bounds.width <= config.widthThreshold || d.bounds.height <= config.heightThreshold;
      return isSecondary && isSmall;
    });
  }

  if (targetDisplay) {
    if (!dashboardWindow) {
      if (manuallyClosed) {
        console.log(`Target display [Display ${targetDisplay.id}] is connected, but window remains closed due to manual user exit.`);
        return;
      }

      console.log(`Target display found: Display ${targetDisplay.id} at X:${targetDisplay.bounds.x}, Y:${targetDisplay.bounds.y}. Creating native frameless window...`);
      
      const isDev = process.env.NODE_ENV === 'development' || process.argv.includes('--dev');
      const url = isDev ? 'http://localhost:5173' : 'http://localhost:5000';

      // Create native frameless borderless window
      dashboardWindow = new BrowserWindow({
        x: targetDisplay.bounds.x,
        y: targetDisplay.bounds.y,
        width: targetDisplay.bounds.width,
        height: targetDisplay.bounds.height,
        frame: false,
        resizable: false,
        alwaysOnTop: false,
        transparent: false,
        backgroundColor: '#0b0914',
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true
        }
      });

      dashboardWindow.loadURL(url);

      dashboardWindow.on('closed', () => {
        dashboardWindow = null;
        manuallyClosed = true;
      });
    } else {
      // Window is already open, make sure it is at correct coordinates in case they shifted
      const currentBounds = dashboardWindow.getBounds();
      if (currentBounds.x !== targetDisplay.bounds.x || currentBounds.y !== targetDisplay.bounds.y) {
        console.log('Updating window coordinates due to display movement.');
        dashboardWindow.setBounds({
          x: targetDisplay.bounds.x,
          y: targetDisplay.bounds.y,
          width: targetDisplay.bounds.width,
          height: targetDisplay.bounds.height
        });
      }
    }
  } else {
    // No target display connected
    if (dashboardWindow) {
      console.log('Target display disconnected. Closing window.');
      dashboardWindow.close();
      dashboardWindow = null;
    }
    // Reset manually closed flag when target monitor is disconnected
    manuallyClosed = false;
  }
}

// Initialize on App ready
app.whenReady().then(initApp);

// Hide to tray rather than quitting when all windows are closed
app.on('window-all-closed', () => {
  // Do nothing. The app runs in the background in system tray.
});

// Shuts down Express when quitting Electron
app.on('will-quit', () => {
  closeServer();
});
