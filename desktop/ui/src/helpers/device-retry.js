// Renderer memory only. The limit page explicitly authorizes a single retry.
// Never carry a password or verification code through Vue Router or Vuex.
let pending;
let expiryTimer;

export function clearRetry() {
  clearTimeout(expiryTimer);
  pending = undefined;
}

export function prepareRetry(account, password) {
  clearRetry();
  pending = { account, password, approved: false, expires: Date.now() + 120000 };
  expiryTimer = setTimeout(clearRetry, 120000);
}

export function approveRetry(account) {
  if (!pending || pending.account !== account || Date.now() >= pending.expires) {
    clearRetry();
    return false;
  }
  pending.approved = true;
  return true;
}

export function consumeRetry() {
  const retry = pending;
  clearRetry();
  if (retry?.approved && Date.now() < retry.expires) return retry;
  return null;
}
