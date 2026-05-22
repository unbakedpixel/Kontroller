import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

/**
 * Queries Windows screen topology using PowerShell.
 * Returns an array of screens, each with:
 * - DeviceName: string
 * - Primary: boolean
 * - X: number
 * - Y: number
 * - Width: number
 * - Height: number
 */
export async function getScreens() {
  // We escape $ as \`$ in PowerShell cmd if inside cmd, but since we run it in exec,
  // we just write it exactly. Node's exec shell on Windows runs cmd.exe, which runs powershell.
  // We use backticks to escape PowerShell variables so cmd.exe doesn't touch them,
  // or we write it cleanly. Let's use the verified command.
  const psCommand = 'powershell -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Screen]::AllScreens | ForEach-Object { [PSCustomObject]@{ DeviceName = `$_.DeviceName; Primary = `$_.Primary; X = `$_.Bounds.X; Y = `$_.Bounds.Y; Width = `$_.Bounds.Width; Height = `$_.Bounds.Height } } | ConvertTo-Json"';

  try {
    const { stdout } = await execAsync(psCommand);
    if (!stdout || stdout.trim() === '') {
      return [];
    }

    const parsed = JSON.parse(stdout.trim());
    // ConvertTo-Json returns a single object if there's only 1 screen,
    // or an array of objects if there are multiple. Normalize to array.
    if (Array.isArray(parsed)) {
      return parsed;
    } else if (parsed && typeof parsed === 'object') {
      return [parsed];
    }
    return [];
  } catch (error) {
    console.error('Error fetching screens from PowerShell:', error);
    return [];
  }
}
