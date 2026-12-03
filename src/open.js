import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/**
 * Ask the OS to open `target` (a file path) in the default browser.
 * Best-effort: returns false if no opener could be spawned; never throws.
 */
export function openInBrowser(target) {
  const url = /^https?:\/\//i.test(target) ? target : pathToFileURL(target).href;
  let cmd, args;
  if (process.platform === 'darwin') {
    cmd = 'open';
    args = [url];
  } else if (process.platform === 'win32') {
    cmd = 'cmd.exe';
    args = ['/d', '/s', '/c', 'start', '', url];
  } else {
    cmd = 'xdg-open';
    args = [url];
  }
  try {
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore' });
    child.on('error', () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}
