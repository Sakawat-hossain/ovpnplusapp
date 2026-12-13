import { createHash } from 'node:crypto';
import { app, ipcMain, session, Notification } from "electron";
import config from "@/config";
import store from "@/store";

// Each entry belongs to one signed-in session. A warm read can paint the
// previous result immediately while all windows share one network request.
function resource(fetchData) {
  let value = null;
  let updated = 0;
  let pending;
  return async function read(snapshot = false) {
    if (snapshot || Date.now() - updated < 15000) return value;
    if (!pending) {
      pending = fetchData().then(result => {
        value = result;
        updated = Date.now();
        return value;
      }).finally(() => { pending = null; });
    }
    return pending;
  };
}

async function request(path, options = {}) {
  const url = new URL(path, config.PanelURL);
  if (url.protocol !== "https:") throw new Error("Secure panel required");
  const response = await session.defaultSession.fetch(url.href, {
    credentials: "omit", redirect: "error", cache: "no-store",
    signal: AbortSignal.timeout(10000), ...options,
  });
  if (!response.ok) throw new Error("Panel request failed");
  return response.json();
}

export const readCatalog = resource(async () => {
  const { plans, methods } = await request("membership?format=catalog");
  if (!Array.isArray(plans) || !Array.isArray(methods)) throw new Error("Invalid plans");
  return { plans, methods };
});

let readNotices;
function noticeReader(token) {
  return resource(async () => {
    const { notices } = await request('api/client/v4/service-inbox', {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    });
    if (!Array.isArray(notices) || store.state.account.session.Session !== token) throw Error('Inbox changed');
    return notices;
  });
}

let preferencesRevision = 0;
async function refreshPreferences() {
  const revision = ++preferencesRevision;
  const token = store.state.account.session.Session;
  if (!token) return;
  try {
    const options = await desktopRequest('preferences');
    if (token !== store.state.account.session.Session || revision !== preferencesRevision) return;
    store.commit('vpnState/desktopOptions', options);
    const current = store.state.account.accountStatus;
    if (typeof options.premium === 'boolean' && (!current ||
        options.premium !== store.getters['account/isPremiumAccount'] ||
        (options.premium && Number(options.expiry) !== Number(current.ActiveUntil)))) {
      app.emit('ovpnplus:refresh-account');
    }
    const identity = createHash('sha256').update(token).digest('hex');
    const sent = store.state.settings.desktopAlerts;
    const last = sent?.identity === identity ? sent : {};
    const next = { ...last, identity };
    const show = (title, body) => {
      if (Notification.isSupported()) new Notification({ title, body }).show();
    };
    if (options.login && options.login.id > (last.login || 0)) {
      next.login = options.login.id;
      show(options.login.unusual ? 'OVPNPlus · Multiple recent sign-ins' : 'OVPNPlus · New device sign-in',
        (options.login.device || 'New device') + ' · Review devices in Settings → Account.');
    }
    const days = Math.ceil((options.expiry * 1000 - Date.now()) / 86400000);
    const reminder = options.expiry + '-' + days;
    if (days > 0 && options.reminders.includes(days) && last.reminder !== reminder) {
      next.reminder = reminder;
      show('OVPNPlus Premium', days === 1 ? 'Your plan expires within 24 hours.' : days + ' days remaining.');
    }
    if (readNotices) {
      const notices = await readNotices();
      if (token !== store.state.account.session.Session) return;
      const hosts = store.state.settings.serverEntry?.hosts || [];
      const latest = notices.find(n => !n.read && (!n.host || hosts.some(h => h.hostname?.replace(/^wg-/, 'server-') === n.host)));
      if (latest && !(last.notices || []).includes(latest.id) && options.notify && last.notices) {
        show('OVPNPlus · Service inbox', latest.title);
      }
      next.notices = notices.map(n => n.id);
    }
    if (JSON.stringify(next) !== JSON.stringify(sent)) store.commit('settings/desktopAlerts', next);
  } catch { /* The next poll retries when the panel is reachable. */ }
}

function referralReader(token) {
  return resource(async () => {
    const data = await request("api/client/v4/referrals", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ session_token: token }),
    });
    if (!data.code || !data.invite_url || !Array.isArray(data.rewards) ||
        !Number.isFinite(data.referred) || !Number.isFinite(data.bonus_seconds)) {
      throw new Error("Invalid referral details");
    }
    return data;
  });
}

async function refreshHealth() {
  const token = store.state.account.session.Session;
  if (!token) return;
  try {
    const { nodes } = await request('api/client/v4/node-health');
    if (nodes && typeof nodes === 'object' && token === store.state.account.session.Session) {
      for (const host of Object.keys(nodes)) {
        if (/^server-\d+\.gw$/.test(host)) nodes[host.replace('server-', 'wg-')] = nodes[host];
      }
      store.commit('vpnState/nodeHealth', nodes);
    }
  } catch {
    if (token === store.state.account.session.Session) store.commit('vpnState/nodeHealth', {});
  }
}

let readReferrals;
if (["win32", "darwin", "linux"].includes(process.platform)) {
  app.whenReady().then(() => {
    setInterval(refreshHealth, 30000);
    setInterval(refreshPreferences, 60000);
    store.watch(state => state.account.session.Session, token => {
      readNotices = token ? noticeReader(token) : null;
      store.commit('vpnState/desktopOptions', {});
      if (token) void refreshPreferences();
      if (token) void refreshHealth();
      else store.commit('vpnState/nodeHealth', {});
      readReferrals = token ? referralReader(token) : null;
      if (token) Promise.allSettled([readCatalog(), readNotices(), readReferrals()]);
    }, { immediate: true, flush: "sync" });
  });
}

ipcMain.handle("renderer-request-referrals", async (_event, snapshot, accountID) => {
  const reader = readReferrals;
  if (!reader || accountID !== store.state.account.session.AccountID) throw new Error("Account changed");
  const data = await reader(snapshot);
  if (reader !== readReferrals) throw new Error("Account changed");
  return data;
});
ipcMain.handle("renderer-request-service-notices", (_event, snapshot) => readNotices?.(snapshot));
export async function desktopRequest(action, data = {}, signal) {
  const token = store.state.account.session.Session;
  if (!token) throw new Error('Sign in again');
  const paths = {
    benefits: 'benefits', preferences: 'preferences', savePreferences: 'preferences',
    devices: 'devices', revoke: 'devices', tickets: 'tickets', send: 'tickets',
    image: 'images/' + Number(data.id), payment: 'payment',
  };
  if (!Object.hasOwn(paths, action)) throw new Error('Unknown action');
  const post = ['benefits', 'revoke', 'send', 'savePreferences'].includes(action);
  const params = post || action === 'image' ? '' : '?' + new URLSearchParams(data);
  const result = await request('api/client/v4/desktop/' + paths[action] + params, {
    ...(signal ? { signal } : {}),
    method: post ? 'POST' : 'GET',
    headers: { Accept: 'application/json', Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: post ? JSON.stringify(data) : undefined,
  });
  if (store.state.account.session.Session !== token) throw new Error('Account changed');
  if (action === 'benefits') await refreshPreferences();
  if (action === 'savePreferences' && typeof data.notify === 'boolean') {
    ++preferencesRevision;
    store.commit('vpnState/desktopOptions', result);
  }
  return result;
}

const chatReads = new WeakMap();
ipcMain.on('cancel-support-read', ({ sender }) => chatReads.get(sender)?.abort());
ipcMain.handle('desktop-services', async ({ sender }, account, action, data) => {
  if (account !== store.state.account.session.AccountID) throw new Error('Account changed');
  if (action !== 'tickets') return desktopRequest(action, data);
  chatReads.get(sender)?.abort();
  const controller = new AbortController();
  const cancel = () => controller.abort();
  chatReads.set(sender, controller);
  sender.once('destroyed', cancel);
  const timeout = setTimeout(cancel, 10000);
  try {
    return await desktopRequest(action, data, controller.signal);
  } finally {
    clearTimeout(timeout);
    sender.removeListener('destroyed', cancel);
    if (chatReads.get(sender) === controller) chatReads.delete(sender);
  }
});
