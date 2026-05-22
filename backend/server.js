import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import { app as electronApp, BrowserWindow, screen, dialog } from 'electron';
import os from 'os';

const execAsync = promisify(exec);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 5000;
let serverInstance = null;

app.use(cors());
app.use(express.json());

// Path to configurations
const CONFIG_FILE = electronApp.isPackaged
  ? path.join(electronApp.getPath('userData'), 'config.json')
  : path.join(__dirname, '..', 'config.json');

function getLogsDir() {
  return electronApp.isPackaged
    ? path.join(electronApp.getPath('userData'), 'logs')
    : path.join(__dirname, '..', 'logs');
}

const DEFAULT_CONFIG = {
  buttons: [
    {
      id: 'default-explorer',
      label: 'Open C:\\ Drive',
      type: 'folder',
      path: 'C:\\',
      icon: 'folder',
      color: 'gradient-blue',
      size: 'normal'
    },
    {
      id: 'default-cmd',
      label: 'Command Prompt',
      type: 'cmd',
      path: 'start cmd',
      icon: 'terminal',
      color: 'gradient-purple',
      size: 'normal'
    }
  ],
  appConfig: {
    targetScreenDeviceName: '',
    autoDetectSmallScreens: true,
    widthThreshold: 1366,
    heightThreshold: 800
  }
};

// Load configurations
export function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const data = fs.readFileSync(CONFIG_FILE, 'utf8');
      return JSON.parse(data);
    }
  } catch (err) {
    console.error('Error loading config, resetting to default:', err);
  }
  
  saveConfig(DEFAULT_CONFIG);
  return DEFAULT_CONFIG;
}

export function saveConfig(config) {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');
  } catch (err) {
    console.error('Error saving config:', err);
  }
}

let activeConfig = loadConfig();

// Serve static assets in production
const frontendDist = path.join(__dirname, '..', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
}

// REST API Endpoints
app.get('/api/screens', async (req, res) => {
  // We can query screen topology natively from Electron instead!
  // This is much faster and doesn't depend on PowerShell
  const displays = screen.getAllDisplays().map(d => ({
    DeviceName: `Display ${d.id}`,
    Primary: d.bounds.x === 0 && d.bounds.y === 0, // Electron's screen coordinate base
    X: d.bounds.x,
    Y: d.bounds.y,
    Width: d.bounds.width,
    Height: d.bounds.height
  }));
  res.json(displays);
});

app.get('/api/buttons', (req, res) => {
  res.json(activeConfig.buttons);
});

app.post('/api/buttons', (req, res) => {
  const { buttons } = req.body;
  if (Array.isArray(buttons)) {
    activeConfig.buttons = buttons;
    saveConfig(activeConfig);
    res.json({ success: true, buttons: activeConfig.buttons });
  } else {
    res.status(400).json({ error: 'Buttons must be an array' });
  }
});

app.get('/api/config', (req, res) => {
  res.json(activeConfig.appConfig);
});

app.post('/api/config', (req, res) => {
  const { appConfig } = req.body;
  if (appConfig) {
    activeConfig.appConfig = { ...activeConfig.appConfig, ...appConfig };
    saveConfig(activeConfig);
    res.json({ success: true, appConfig: activeConfig.appConfig });
  } else {
    res.status(400).json({ error: 'Invalid config payload' });
  }
});

// Settings Window Spawner
app.post('/api/open-settings', (req, res) => {
  openSettingsWindow();
  res.json({ success: true });
});

// Path sanitization helper
function sanitizeLaunchPath(p, type) {
  if (!p) return p;
  let clean = p.trim();
  if (process.platform === 'win32') {
    if (type !== 'cmd') {
      if (clean.startsWith('"') && clean.endsWith('"')) {
        clean = clean.slice(1, -1);
      }
      clean = clean.replace(/^[\\/]+([A-Za-z]:)/, '$1');
    } else {
      // For CMD command lines, replace leading slashes before any drive letters
      clean = clean.replace(/(^|\s)[\\/]+([A-Za-z]:)/g, '$1$2');
    }
  }
  return clean;
}

// Helpers for working directory resolution and screen targeting
function getCwdFromPath(launchPath) {
  if (!launchPath) return undefined;
  let clean = launchPath.trim();
  
  if (clean.startsWith('"')) {
    const nextQuote = clean.indexOf('"', 1);
    if (nextQuote !== -1) {
      clean = clean.slice(1, nextQuote);
    }
  }
  
  try {
    if (fs.existsSync(clean)) {
      const stats = fs.statSync(clean);
      return stats.isDirectory() ? clean : path.dirname(clean);
    }
  } catch (e) {}

  // Try splitting by space to find the longest existing prefix (in case of arguments)
  const parts = clean.split(/\s+/);
  for (let i = parts.length; i > 0; i--) {
    const testPath = parts.slice(0, i).join(' ');
    try {
      if (fs.existsSync(testPath)) {
        const stats = fs.statSync(testPath);
        return stats.isDirectory() ? testPath : path.dirname(testPath);
      }
    } catch (e) {}
  }

  try {
    const dir = path.dirname(clean);
    if (fs.existsSync(dir)) {
      return dir;
    }
  } catch (e) {}
  return undefined;
}

function parseCommandLine(cmdLine) {
  if (!cmdLine) return null;
  let clean = cmdLine.trim();
  
  // Check if it's quoted
  if (clean.startsWith('"')) {
    const nextQuote = clean.indexOf('"', 1);
    if (nextQuote !== -1) {
      const exe = clean.slice(1, nextQuote);
      const argsStr = clean.slice(nextQuote + 1).trim();
      const args = argsStr ? argsStr.split(/\s+/) : [];
      return { exe, args };
    }
  }
  
  // Split by space and find the longest prefix that exists as a file (checking extensions)
  const parts = clean.split(/\s+/);
  for (let i = parts.length; i > 0; i--) {
    const testPath = parts.slice(0, i).join(' ');
    const possibleExtensions = process.platform === 'win32'
      ? ['', '.exe', '.bat', '.cmd']
      : ['', '.sh'];
    for (const ext of possibleExtensions) {
      const fullPath = testPath + ext;
      try {
        if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
          return {
            exe: fullPath,
            args: parts.slice(i)
          };
        }
      } catch (e) {}
    }
  }
  
  return null;
}


function getControllerDisplay(displays, config) {
  let targetDisplay = null;
  if (config.targetScreenDeviceName) {
    targetDisplay = displays.find(d => `Display ${d.id}` === config.targetScreenDeviceName);
  }
  if (!targetDisplay && config.autoDetectSmallScreens) {
    targetDisplay = displays.find(d => {
      const isSecondary = d.bounds.x !== 0 || d.bounds.y !== 0;
      const isSmall = d.bounds.width <= config.widthThreshold || d.bounds.height <= config.heightThreshold;
      return isSecondary && isSmall;
    });
  }
  return targetDisplay;
}

function getLaunchTargetCoords() {
  try {
    const displays = screen.getAllDisplays();
    if (displays.length <= 1) return null;

    const primary = screen.getPrimaryDisplay();
    const activeConfig = loadConfig();
    const config = activeConfig.appConfig;

    const controllerDisplay = getControllerDisplay(displays, config);
    if (!controllerDisplay) return null;

    let targetDisplay = null;
    if (controllerDisplay.id !== primary.id) {
      targetDisplay = primary;
    } else {
      targetDisplay = displays.find(d => d.id !== controllerDisplay.id);
    }

    if (!targetDisplay) return null;

    return {
      x: Math.round(targetDisplay.bounds.x + targetDisplay.bounds.width / 2),
      y: Math.round(targetDisplay.bounds.y + targetDisplay.bounds.height / 2)
    };
  } catch (err) {
    console.error('Error determining target coordinates:', err);
    return null;
  }
}

function prepareCursorMove() {
  if (process.platform !== 'win32') return false;
  const coords = getLaunchTargetCoords();
  if (!coords) return false;

  const psScript = `
    Add-Type -AssemblyName System.Windows.Forms
    Add-Type -AssemblyName System.Drawing
    $old = [System.Windows.Forms.Cursor]::Position
    [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${coords.x}, ${coords.y})
    Start-Sleep -Milliseconds 600
    [System.Windows.Forms.Cursor]::Position = $old
  `;
  
  const encodedScript = Buffer.from(psScript, 'utf16le').toString('base64');
  exec(`powershell -NoProfile -EncodedCommand ${encodedScript}`, (err) => {
    if (err) console.error('Cursor move error:', err);
  });
  return true;
}

let cachedInstalledApps = null;

// Track active running child processes for CMD buttons
const runningProcesses = new Map();


// REST API endpoint to retrieve installed applications list
app.get('/api/installed-apps', async (req, res) => {
  if (cachedInstalledApps) {
    return res.json(cachedInstalledApps);
  }
  
  if (process.platform === 'win32') {
    const psScript = `
      $paths = @(
          "$env:ProgramData\\Microsoft\\Windows\\Start Menu\\Programs",
          "$env:AppData\\Microsoft\\Windows\\Start Menu\\Programs"
      )
      $shortcuts = Get-ChildItem -Path $paths -Filter *.lnk -Recurse -ErrorAction SilentlyContinue
      $shell = New-Object -ComObject WScript.Shell
      $results = @()
      foreach ($lnk in $shortcuts) {
          try {
              $shortcut = $shell.CreateShortcut($lnk.FullName)
              $target = $shortcut.TargetPath
              if ($target -and ($target.EndsWith(".exe") -or $target.EndsWith(".bat") -or $target.EndsWith(".cmd"))) {
                  $results += [PSCustomObject]@{
                      name = $lnk.BaseName
                      path = $target
                  }
              }
          } catch {}
      }
      $results | Sort-Object name -Unique | ConvertTo-Json -Compress
    `;
    
    try {
      const encodedScript = Buffer.from(psScript, 'utf16le').toString('base64');
      const { stdout } = await execAsync(`powershell -NoProfile -EncodedCommand ${encodedScript}`);
      cachedInstalledApps = JSON.parse(stdout.trim());
      res.json(cachedInstalledApps);
    } catch (error) {
      console.error('Error fetching installed apps:', error);
      res.status(500).json({ error: 'Failed to retrieve installed apps list' });
    }
  } else if (process.platform === 'darwin') {
    try {
      const appsDir = '/Applications';
      const userAppsDir = path.join(os.homedir(), 'Applications');
      const searchDirs = [appsDir, userAppsDir];
      const results = [];
      
      for (const dir of searchDirs) {
        if (fs.existsSync(dir)) {
          const files = fs.readdirSync(dir);
          for (const file of files) {
            if (file.endsWith('.app')) {
              results.push({
                name: path.basename(file, '.app'),
                path: path.join(dir, file)
              });
            }
          }
        }
      }
      results.sort((a, b) => a.name.localeCompare(b.name));
      cachedInstalledApps = results;
      res.json(cachedInstalledApps);
    } catch (error) {
      console.error('Error fetching macOS apps:', error);
      res.status(500).json({ error: 'Failed to retrieve installed apps list' });
    }
  } else {
    // Linux
    try {
      const searchDirs = [
        '/usr/share/applications',
        path.join(os.homedir(), '.local/share/applications')
      ];
      const results = [];
      
      for (const dir of searchDirs) {
        if (fs.existsSync(dir)) {
          const files = fs.readdirSync(dir);
          for (const file of files) {
            if (file.endsWith('.desktop')) {
              try {
                const content = fs.readFileSync(path.join(dir, file), 'utf8');
                let name = '';
                let execPath = '';
                const lines = content.split('\n');
                for (const line of lines) {
                  if (line.startsWith('Name=')) {
                    name = line.substring(5).trim();
                  } else if (line.startsWith('Exec=')) {
                    execPath = line.substring(5).replace(/%[fFuUiv]/g, '').trim();
                  }
                  if (name && execPath) break;
                }
                if (name && execPath) {
                  results.push({ name, path: execPath });
                }
              } catch (e) {}
            }
          }
        }
      }
      
      const uniqueResults = [];
      const seenNames = new Set();
      for (const item of results) {
        if (!seenNames.has(item.name)) {
          seenNames.add(item.name);
          uniqueResults.push(item);
        }
      }
      uniqueResults.sort((a, b) => a.name.localeCompare(b.name));
      cachedInstalledApps = uniqueResults;
      res.json(cachedInstalledApps);
    } catch (error) {
      console.error('Error scanning Linux apps:', error);
      res.status(500).json({ error: 'Failed to retrieve installed apps list' });
    }
  }
});

// Launch actions
app.post('/api/buttons/:id/launch', async (req, res) => {
  const { id } = req.params;
  const button = activeConfig.buttons.find(b => b.id === id);
  if (!button) {
    return res.status(404).json({ error: 'Button not found' });
  }

  const { type, path: targetPath } = button;
  const sanitizedPath = sanitizeLaunchPath(targetPath, type);
  const cleanPath = sanitizedPath.replace(/^"(.*)"$/, '$1');
  const launchCwd = getCwdFromPath(cleanPath);

  console.log(`Launching button [${button.label}] (Type: ${type}, Path: ${sanitizedPath}, CWD: ${launchCwd})`);

  // Move the cursor in background to force window generation on the target screen
  const cursorShifted = prepareCursorMove();
  if (cursorShifted) {
    await new Promise(resolve => setTimeout(resolve, 200));
  }

  try {
    if (type === 'folder') {
      let opener;
      if (process.platform === 'win32') {
        opener = 'explorer.exe';
      } else if (process.platform === 'darwin') {
        opener = 'open';
      } else {
        opener = 'xdg-open';
      }
      const proc = spawn(opener, [sanitizedPath], {
        detached: true,
        stdio: 'ignore',
        cwd: launchCwd
      });
      proc.unref();
      return res.json({ success: true });
    } else if (type === 'exe') {
      let spawned = false;
      const parsed = parseCommandLine(sanitizedPath);
      
      if (process.platform === 'darwin' && (sanitizedPath.endsWith('.app') || (fs.existsSync(sanitizedPath) && fs.statSync(sanitizedPath).isDirectory()))) {
        const proc = spawn('open', [sanitizedPath], {
          detached: true,
          stdio: 'ignore',
          cwd: launchCwd
        });
        proc.unref();
        spawned = true;
      } else if (parsed && launchCwd) {
        try {
          const proc = spawn(parsed.exe, parsed.args, {
            detached: true,
            stdio: 'ignore',
            cwd: launchCwd
          });
          proc.unref();
          spawned = true;
        } catch (err) {
          console.warn('Direct execution failed, falling back to shell launch:', err);
        }
      }
      
      if (!spawned) {
        if (process.platform === 'win32') {
          const args = ['/c', 'start', ''];
          if (launchCwd) {
            args.push('/d', launchCwd);
          }
          args.push(sanitizedPath);
          
          const proc = spawn('cmd.exe', args, {
            detached: true,
            stdio: 'ignore',
            cwd: launchCwd
          });
          proc.unref();
        } else {
          const proc = spawn('/bin/sh', ['-c', sanitizedPath], {
            detached: true,
            stdio: 'ignore',
            cwd: launchCwd
          });
          proc.unref();
        }
      }
      return res.json({ success: true });
    } else if (type === 'cmd') {
      const logDir = getLogsDir();
      if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
      }
      const logFile = path.join(logDir, `${button.id}.log`);
      
      // If there is already a running process, do not launch again or stop first
      if (runningProcesses.has(button.id)) {
        return res.status(400).json({ error: 'Process is already running' });
      }

      fs.writeFileSync(
        logFile, 
        `--- Launching: ${button.label} at ${new Date().toLocaleString()} ---\nCommand: ${sanitizedPath}\nCWD: ${launchCwd || 'Default'}\n\n`, 
        'utf8'
      );

      const parsed = parseCommandLine(sanitizedPath);
      let proc;
      if (process.platform === 'win32') {
        if (parsed) {
          const isBatch = parsed.exe.toLowerCase().endsWith('.bat') || parsed.exe.toLowerCase().endsWith('.cmd');
          if (isBatch) {
            proc = spawn('cmd.exe', ['/c', parsed.exe, ...parsed.args], {
              detached: true,
              stdio: ['ignore', 'pipe', 'pipe'],
              cwd: launchCwd
            });
          } else {
            proc = spawn(parsed.exe, parsed.args, {
              detached: true,
              stdio: ['ignore', 'pipe', 'pipe'],
              cwd: launchCwd
            });
          }
        } else {
          proc = spawn('cmd.exe', ['/c', sanitizedPath], {
            detached: true,
            stdio: ['ignore', 'pipe', 'pipe'],
            cwd: launchCwd
          });
        }
      } else {
        if (parsed) {
          const isScript = parsed.exe.toLowerCase().endsWith('.sh');
          if (isScript) {
            proc = spawn('/bin/sh', [parsed.exe, ...parsed.args], {
              detached: true,
              stdio: ['ignore', 'pipe', 'pipe'],
              cwd: launchCwd
            });
          } else {
            proc = spawn(parsed.exe, parsed.args, {
              detached: true,
              stdio: ['ignore', 'pipe', 'pipe'],
              cwd: launchCwd
            });
          }
        } else {
          proc = spawn('/bin/sh', ['-c', sanitizedPath], {
            detached: true,
            stdio: ['ignore', 'pipe', 'pipe'],
            cwd: launchCwd
          });
        }
      }

      runningProcesses.set(button.id, proc);

      proc.stdout.on('data', (data) => {
        try {
          fs.appendFileSync(logFile, data);
        } catch (e) {}
      });

      proc.stderr.on('data', (data) => {
        try {
          fs.appendFileSync(logFile, data);
        } catch (e) {}
      });

      proc.on('exit', (code) => {
        console.log(`Process ${button.id} exited with code ${code}`);
        runningProcesses.delete(button.id);
        try {
          fs.appendFileSync(logFile, `\n--- Process exited with code ${code} at ${new Date().toLocaleString()} ---\n`);
        } catch (e) {}
      });

      proc.on('error', (err) => {
        console.error(`Process ${button.id} error:`, err);
        runningProcesses.delete(button.id);
        try {
          fs.appendFileSync(logFile, `\n--- Process error: ${err.message} ---\n`);
        } catch (e) {}
      });

      proc.unref();
      return res.json({ success: true });
    }
    res.status(400).json({ error: 'Unknown launch type' });
  } catch (err) {
    console.error('Launch error:', err);
    res.status(500).json({ error: 'Failed to launch application', details: err.message });
  }
});

// Log Endpoints
app.get('/api/buttons/:id/logs', (req, res) => {
  const { id } = req.params;
  const logFile = path.join(getLogsDir(), `${id}.log`);
  if (fs.existsSync(logFile)) {
    try {
      const content = fs.readFileSync(logFile, 'utf8');
      res.json({ logs: content });
    } catch (err) {
      console.error('Error reading log file:', err);
      res.status(500).json({ error: 'Failed to read log file' });
    }
  } else {
    res.json({ logs: 'No logs found. Launch the command first.' });
  }
});

// Active Process Status Endpoint
app.get('/api/buttons/status', (req, res) => {
  const status = {};
  for (const [id, proc] of runningProcesses.entries()) {
    status[id] = true;
  }
  res.json(status);
});

// Stop Running Process Endpoint
app.post('/api/buttons/:id/stop', (req, res) => {
  const { id } = req.params;
  const proc = runningProcesses.get(id);
  if (proc) {
    console.log(`Stopping button process [${id}] (PID: ${proc.pid})`);
    if (process.platform === 'win32') {
      // Kill the process tree on Windows using taskkill
      exec(`taskkill /pid ${proc.pid} /t /f`, (err) => {
        if (err) {
          console.warn(`taskkill failed for PID ${proc.pid}, calling proc.kill():`, err);
          proc.kill();
        }
        runningProcesses.delete(id);
        res.json({ success: true, stopped: true });
      });
    } else {
      // Kill the process group on Unix
      try {
        process.kill(-proc.pid, 'SIGKILL');
      } catch (err) {
        console.warn(`process.kill(-${proc.pid}) failed, calling proc.kill():`, err);
        try {
          proc.kill('SIGKILL');
        } catch (e) {}
      }
      runningProcesses.delete(id);
      res.json({ success: true, stopped: true });
    }
  } else {
    res.json({ success: true, stopped: false, message: 'Process not running' });
  }
});

app.post('/api/buttons/:id/logs/clear', (req, res) => {
  const { id } = req.params;
  const logFile = path.join(getLogsDir(), `${id}.log`);
  try {
    if (fs.existsSync(logFile)) {
      fs.writeFileSync(logFile, '--- Log Cleared ---\n', 'utf8');
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Error clearing log:', err);
    res.status(500).json({ error: 'Failed to clear log file' });
  }
});

// File dialog wrapper using Electron native dialog
app.post('/api/select-file', async (req, res) => {
  try {
    const settingsWin = BrowserWindow.getAllWindows().find(w => w.getTitle() === 'Launcher Settings');
    const result = await dialog.showOpenDialog(settingsWin || null, {
      title: 'Select Application to Launch',
      properties: ['openFile'],
      filters: [
        { name: 'Executable/Batch/Shell Files', extensions: ['exe', 'bat', 'cmd', 'sh', 'app'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });

    if (!result.canceled && result.filePaths.length > 0) {
      const selectedPath = result.filePaths[0];
      const sanitized = sanitizeLaunchPath(selectedPath, 'exe');
      res.json({ path: sanitized });
    } else {
      res.json({ path: null });
    }
  } catch (error) {
    console.error('Error opening file dialog:', error);
    res.status(500).json({ error: 'Failed to open file dialog' });
  }
});

// Folder dialog wrapper using Electron native dialog
app.post('/api/select-folder', async (req, res) => {
  try {
    const settingsWin = BrowserWindow.getAllWindows().find(w => w.getTitle() === 'Launcher Settings');
    const result = await dialog.showOpenDialog(settingsWin || null, {
      title: 'Select Folder to Open',
      properties: ['openDirectory']
    });

    if (!result.canceled && result.filePaths.length > 0) {
      const selectedPath = result.filePaths[0];
      const sanitized = sanitizeLaunchPath(selectedPath, 'folder');
      res.json({ path: sanitized });
    } else {
      res.json({ path: null });
    }
  } catch (error) {
    console.error('Error opening folder dialog:', error);
    res.status(500).json({ error: 'Failed to open folder dialog' });
  }
});

// Extract icon API endpoint using native app.getFileIcon API
app.post('/api/extract-icon', async (req, res) => {
  const { path: targetPath } = req.body;
  if (!targetPath) {
    return res.status(400).json({ error: 'Path is required' });
  }

  const parsed = parseCommandLine(targetPath);
  const fileToExtract = parsed ? parsed.exe : targetPath.trim().replace(/^"(.*)"$/, '$1');

  try {
    if (!fs.existsSync(fileToExtract)) {
      return res.status(400).json({ error: 'File or folder not found' });
    }
    
    // Electron's app.getFileIcon handles files, folders, executables and packages natively
    const iconImage = await electronApp.getFileIcon(fileToExtract, { size: 'large' });
    const base64Icon = iconImage.toDataURL();
    res.json({ success: true, icon: base64Icon });
  } catch (error) {
    console.error('Error extracting icon via app.getFileIcon:', error);
    res.status(500).json({ error: 'Failed to extract icon', details: error.message });
  }
});

// Catch-all
if (fs.existsSync(frontendDist)) {
  app.get('*all', (req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// Settings window spawner utility
export function openSettingsWindow() {
  const windows = BrowserWindow.getAllWindows();
  // Find any existing Settings window
  const existing = windows.find(w => w.getTitle() === 'Launcher Settings');
  if (existing) {
    existing.focus();
    return;
  }

  // Open settings on primary screen
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;

  const settingsWin = new BrowserWindow({
    width: Math.min(960, width - 100),
    height: Math.min(720, height - 100),
    title: 'Launcher Settings',
    backgroundColor: '#0b0914',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  // Check if running in development mode
  const isDev = process.env.NODE_ENV === 'development' || process.argv.includes('--dev');
  const url = isDev ? 'http://localhost:5173/#settings' : `http://localhost:${PORT}/#settings`;

  settingsWin.loadURL(url);
  settingsWin.setMenuBarVisibility(false);
}

// Server lifecycles
export function startServer() {
  return new Promise((resolve) => {
    serverInstance = app.listen(PORT, () => {
      console.log(`Express API server running on http://localhost:${PORT}`);
      resolve(serverInstance);
    });
  });
}

export function closeServer() {
  // Clean up all background server processes spawned
  for (const [id, proc] of runningProcesses.entries()) {
    try {
      console.log(`Cleaning up background process: ${id} (PID: ${proc.pid})`);
      if (process.platform === 'win32') {
        exec(`taskkill /pid ${proc.pid} /t /f`);
      } else {
        process.kill(-proc.pid, 'SIGKILL');
      }
    } catch (e) {
      try {
        proc.kill('SIGKILL');
      } catch (err) {}
    }
  }
  runningProcesses.clear();

  if (serverInstance) {
    serverInstance.close(() => {
      console.log('Express API server closed.');
    });
  }
}
