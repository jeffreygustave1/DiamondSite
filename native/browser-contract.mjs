// Reference state contract for native browser adapters. Do not use as a webview security boundary.
export function safeHttpURL(input) {
  if (typeof input !== "string" || input.length > 4096 || /[\s\u0000-\u001f\u007f\\]/u.test(input)) return null;
  try {
    const url = new URL(input);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}

export function defaultBrowserCapabilities(platform, { installed = false, eligible = false, roleAvailable = false } = {}) {
  if (!installed || platform === "web") return { canRequest: false, reason: "native-install-required" };
  if (platform === "ios" || platform === "ipados") return { canRequest: eligible, reason: eligible ? "system-settings" : "apple-entitlement-required" };
  if (platform === "android") return { canRequest: roleAvailable && eligible, reason: roleAvailable && eligible ? "user-role-consent" : "role-not-available" };
  if (["windows", "macos", "linux"].includes(platform)) return { canRequest: eligible, reason: eligible ? "system-default-apps" : "native-registration-required" };
  return { canRequest: false, reason: "unsupported-platform" };
}

export function createBrowserState(store) {
  // Inject a regular profile's storage implementation. Private tab URLs must never
  // reach it, analytics, cloud sync, crash-report breadcrumbs, or assistant memory.
  const tabs = new Map();
  let nextId = 0;
  function open({ isPrivate = false } = {}) {
    const id = ++nextId;
    tabs.set(id, { isPrivate: Boolean(isPrivate), url: null });
    return id;
  }
  function navigate(id, value) {
    const tab = tabs.get(id);
    const url = safeHttpURL(value);
    if (!tab || !url) return false;
    tab.url = url;
    // Call only after a successful top-level commit, not during a navigation request.
    if (!tab.isPrivate) store.recordVisit(url);
    return true;
  }
  function close(id) {
    return tabs.delete(id);
  }
  function setTheme(id, value) {
    const tab = tabs.get(id);
    if (!tab || !["automatic", "dark", "white"].includes(value)) return false;
    if (!tab.isPrivate) store.setTheme(value);
    tab.theme = value;
    return true;
  }
  return { open, navigate, close, setTheme, snapshot: id => tabs.has(id) ? {...tabs.get(id)} : null };
}
