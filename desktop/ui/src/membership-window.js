import { app, BrowserWindow, dialog, ipcMain, nativeTheme, session } from "electron";
import { join } from "path";
import { pathToFileURL } from "url";
import config from "@/config";
import store from "@/store";
import daemonClient from '@/daemon-client';
import { readCatalog, desktopRequest } from "./ipc/panel-data";
import scrollbarStyles from "./components/scss/scrollbars.css?raw";

let membershipWindow;
let sessionNumber = 0;
const watchedOrders = new Map();

function watchPayment(order, token) {
  if (watchedOrders.has(order)) return;
  const started = Date.now();
  let timer, busy = false;
  function stop() {
    clearTimeout(timer);
    watchedOrders.delete(order);
  }
  async function check() {
    if (busy || !watchedOrders.has(order)) return;
    clearTimeout(timer);
    if (Date.now() - started > 1800000 || token !== store.state.account.session.Session) return stop();
    busy = true;
    try {
      const result = await desktopRequest('payment', { order });
      if (result.active) await daemonClient.SessionStatus();
      if (result.active || result.cancelled) return stop();
    } catch { /* Retry delayed fulfilment or transient network errors. */ }
    finally { busy = false; }
    timer = setTimeout(check, Date.now() - started < 60000 ? 3000 : 15000);
  }
  watchedOrders.set(order, check);
  timer = setTimeout(check, 1500);
}

function checkPendingPayments() {
  for (const check of watchedOrders.values()) void check();
}

function membershipEntry() {
  const devURL = process.env.ELECTRON_RENDERER_URL;
  return devURL ? new URL("membership.html", devURL + "/")
    : pathToFileURL(join(__dirname, "../renderer/membership.html"));
}

ipcMain.handle("membership-language", event => {
  if (!isMembershipContents(event.sender) || event.senderFrame !== event.sender.mainFrame ||
      event.senderFrame.url !== membershipEntry().href) throw new Error("Invalid language request");
  return { preference: store.state.settings.displayLanguage, system: app.getSystemLocale(),
    translations: JSON.parse(JSON.stringify(store.state.vpnState.desktopOptions?.translations || {})) };
});

ipcMain.handle("membership-catalog", (event, snapshot) => {
  if (!isMembershipContents(event.sender) || event.senderFrame !== event.sender.mainFrame ||
      event.senderFrame.url !== membershipEntry().href) throw new Error("Invalid catalog request");
  return readCatalog(snapshot);
});

export function isMembershipContents(contents) {
  return Boolean(membershipWindow && !membershipWindow.isDestroyed() && membershipWindow.webContents === contents);
}

export async function showMembership() {
  if (membershipWindow && !membershipWindow.isDestroyed()) {
    if (membershipWindow.isMinimized()) membershipWindow.restore();
    membershipWindow.focus();
    return;
  }

  const entry = membershipEntry();
  void readCatalog().catch(() => {});
  const portal = new URL(config.PanelURL);
  const payments = new Set(["checkout.stripe.com", "pay.stripe.com", "www.paypal.com",
    "paypal.com", "www.sandbox.paypal.com", "sandbox.paypal.com"]);
  function allowed(target) {
    try {
      const url = new URL(target);
      if (url.href === entry.href) return true;
      return url.protocol === "https:" && !url.username && !url.password &&
        (url.origin === portal.origin || (!url.port && payments.has(url.hostname)));
    } catch { return false; }
  }

  // Each purchase window has a separate in-memory sign-in session and no app preload.
  const isolated = session.fromPartition("ovpnplus-membership-" + ++sessionNumber);
  isolated.setPermissionRequestHandler((_contents, _permission, reply) => reply(false));
  isolated.setPermissionCheckHandler(() => false);
  isolated.on("will-download", event => event.preventDefault());
  const win = new BrowserWindow({
    title: "OVPNPlus Premium", width: 990, height: 710, minWidth: 560, minHeight: 450,
    autoHideMenuBar: true, show: false, backgroundColor: nativeTheme.shouldUseDarkColors ? "#101012" : "#f6f6f7",
    webPreferences: {
      session: isolated, sandbox: true, contextIsolation: true, nodeIntegration: false,
      preload: join(__dirname, "../preload/membership-preload.js"),
    },
  });
  membershipWindow = win;
  // Navigation to the panel replaces the local membership document and its styles.
  win.webContents.on("dom-ready", () => {
    if (new URL(win.webContents.getURL()).origin === portal.origin) {
      checkPendingPayments();
      void win.webContents.insertCSS(scrollbarStyles).catch(() => {});
    }
  });
  win.once("ready-to-show", () => win.show());
  const unwatch = store.watch(state => state.account.session.Session, () => win.close());
  win.on("focus", checkPendingPayments);
  win.on("closed", () => {
    checkPendingPayments();
    unwatch();
    if (membershipWindow === win) membershipWindow = null;
    isolated.clearStorageData().catch(() => {});
  });

  let promptOpen = false;
  async function offerReturn(message) {
    if (promptOpen || win.isDestroyed()) return;
    promptOpen = true;
    try {
      const { response } = await dialog.showMessageBox(win, {
        type: "info", message, buttons: ["Return to plans", "Stay here"], cancelId: 1,
      });
      if (response === 0 && !win.isDestroyed()) await win.loadURL(entry.href);
    } finally { promptOpen = false; }
  }
  function guard(event, target, _inPlace, mainFrame) {
    if (mainFrame === false || allowed(target)) return;
    event.preventDefault();
    void offerReturn("This destination is outside the supported checkout.");
  }
  let submitting = false;
  async function startCheckout(target, token) {
    if (submitting) return;
    submitting = true;
    try {
      const response = await isolated.fetch(new URL("api/client/v4/desktop-checkout", portal).href, {
        method: "POST", credentials: "include", cache: "no-store", redirect: "error",
        headers: { Authorization: "Bearer " + token, Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ plan: target.searchParams.get("plan"), method: target.searchParams.get("method") }),
        signal: AbortSignal.timeout(20000),
      });
      if (win.isDestroyed()) return;
      if (!response.ok) {
        const message = response.status === 401 ? "Your app session has expired. Sign in to OVPNPlus again."
          : response.status === 409 ? "This plan is already active or cannot be renewed yet."
          : "Checkout is unavailable for this selection. Return to plans and try again.";
        await offerReturn(message);
        return;
      }
      const { order } = await response.json();
      if (typeof order !== "string" || !/^[a-f0-9]{40}$/.test(order)) throw new Error("Invalid order");
      watchPayment(order, token);
      const next = new URL("user/checkout/" + order, portal);
      next.searchParams.set("method", target.searchParams.get("method"));
      if (!win.isDestroyed() && store.state.account.session.Session === token) await win.loadURL(next.href);
    } catch {
      if (!win.isDestroyed()) await offerReturn("Checkout could not load. Please check your connection.");
    } finally { submitting = false; }
  }
  win.webContents.on("will-navigate", (event, target) => {
    const url = new URL(target);
    if (win.webContents.getURL() === entry.href && portal.protocol === "https:" &&
        url.origin === portal.origin && url.pathname === new URL("user/membership", portal).pathname &&
        store.state.account.session.Session) {
      event.preventDefault();
      void startCheckout(url, store.state.account.session.Session);
      return;
    }
    guard(event, target);
  });
  win.webContents.on("will-redirect", guard);
  win.webContents.setWindowOpenHandler(({ url, postBody }) => {
    if (allowed(url) && !postBody) {
      setImmediate(() => { if (!win.isDestroyed()) win.loadURL(url).catch(() => {}); });
    } else {
      void offerReturn("This payment step cannot open in the purchase window.");
    }
    return { action: "deny" };
  });
  win.webContents.on("did-fail-load", (_event, code, _description, url, isMainFrame) => {
    if (isMainFrame && code !== -3 && url !== entry.href)
      void offerReturn("Checkout could not load. Check your connection and try again.");
  });
  try {
    await win.loadURL(entry.href);
  } catch (error) {
    if (!win.isDestroyed()) win.destroy();
    throw error;
  }
}
