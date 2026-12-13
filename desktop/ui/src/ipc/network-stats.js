import { app, ipcMain } from 'electron';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import store from '@/store';

const execute = promisify(execFile);
const filename = path.join(app.getPath('userData'), 'tunnel-totals.json');
let totals = {};
try {
  const saved = JSON.parse(fs.readFileSync(filename, 'utf8'));
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) totals = saved;
} catch (error) {
  if (error.code !== 'ENOENT') console.warn('Unable to read usage totals');
}
let dirty = false;
let previous;
function flush() {
  if (!dirty) return;
  try {
    fs.writeFileSync(filename + '.tmp', JSON.stringify(totals), {mode: 0o600});
    fs.renameSync(filename + '.tmp', filename);
    dirty = false;
  } catch { console.warn('Unable to save usage totals'); }
}
function dayKey(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}
function accountKey() {
  const id = store.state.account.session?.AccountID;
  if (!id || !store.state.account.session.Session) return null;
  return createHash('sha256').update(String(id)).digest('hex');
}
store.subscribe(({type, payload}) => {
  if (previous && (previous.connection !== store.state.vpnState.connectionInfo || previous.session !== store.state.account.session?.Session)) {
    previous = null;
    flush();
  }
  if (type !== 'vpnState/trafficSample' || !payload || !store.getters['vpnState/isConnected']) return;
  const key = accountKey();
  const {rx, tx, time} = payload;
  if (!key || ![rx, tx, time].every(Number.isFinite)) return;
  const last = previous;
  if (last && time <= last.time) return;
  previous = {rx, tx, time, connection: store.state.vpnState.connectionInfo, session: store.state.account.session.Session};
  if (!last || rx < last.rx || tx < last.tx) return;
  const daily = totals[key] ||= {};
  const today = dayKey(new Date());
  if (!daily[today]) {
    const oldest = dayKey(new Date(Date.now() - 365 * 86400000));
    for (const day of Object.keys(daily)) if (day < oldest) delete daily[day];
    daily[today] = {rx: 0, tx: 0};
  }
  daily[today].rx += rx - last.rx;
  daily[today].tx += tx - last.tx;
  dirty = true;
});
setInterval(flush, 30000).unref();
app.on('before-quit', flush);
ipcMain.handle('network-totals', () => {
  const key = accountKey();
  if (!key) return [];
  const today = dayKey(new Date());
  const month = today.slice(0,7);
  const rows = Object.entries(totals[key] || {});
  return [today, month].map(period => rows.reduce((sum,[day,entry]) => {
    if (day.startsWith(period)) { sum.rx += entry.rx; sum.tx += entry.tx; }
    return sum;
  }, {rx: 0, tx: 0}));
});

let measuring = false;
ipcMain.handle('measure-tunnel', async () => {
  const state = store.state.vpnState;
  const connection = state.connectionInfo;
  const available = () => connection && connection === state.connectionInfo && store.getters['vpnState/isConnected'] && !connection.IsPaused && !state.splitTunnelling?.IsEnabled;
  if (process.platform !== 'win32' || measuring || !available()) throw Error('Connect in All apps mode');
  measuring = true;
  try {
    const script = `
      $ping = New-Object System.Net.NetworkInformation.Ping
      try {
        1..6 | ForEach-Object {
          try {
            $reply = $ping.Send('1.1.1.1', 1500)
            if ($reply.Status -eq 'Success') { $reply.RoundtripTime } else { -1 }
          } catch { -1 }
          Start-Sleep -Milliseconds 350
        }
      } finally { $ping.Dispose() }`;
    const shell = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');
    const {stdout} = await execute(shell, ['-NoProfile', '-NonInteractive', '-Command', script], {windowsHide:true, timeout:16000});
    const samples = stdout.trim().split(/\s+/).map(Number);
    if (!available() || samples.length !== 6 || !samples.every(Number.isFinite)) throw Error('Measurement interrupted');
    const replies = samples.filter(n => n >= 0);
    const changes = replies.slice(1).map((n,i) => Math.abs(n - replies[i]));
    const average = values => values.length ? Math.round(values.reduce((a,b) => a+b,0) / values.length) : null;
    return { latency: average(replies), jitter: average(changes), lost: samples.length - replies.length };
  } finally { measuring = false; }
});
