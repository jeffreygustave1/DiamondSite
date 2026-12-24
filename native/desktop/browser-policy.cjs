"use strict";
const crypto = require("node:crypto");
const HOME = "https://diamondsite.pages.dev/";
const AI = "https://diamondchat.pages.dev/";
function safeURL(value) {
  if (typeof value !== "string" || value.length > 4096 || /[\s\u0000-\u001f\u007f\\]/u.test(value)) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}
function addressTarget(input) {
  if (typeof input !== "string") return null;
  const text = input.trim();
  if (!text) return null;
  if (/^https?:\/\//i.test(text)) return safeURL(text);
  // Reject explicit non-web schemes, while permitting a bare hostname and port.
  if (/^[a-z][a-z\d+.-]*:/i.test(text) && !/^[\w.-]+:\d+(?:[/?#]|$)/.test(text)) return null;
  if (!/^(?:localhost|(?:[a-z\d-]+\.)+[a-z\d-]+)(?::\d+)?(?:[/?#]|$)/i.test(text)) return null;
  return safeURL("https://" + text);
}
function isolatedPartition(isPrivate) {
  return isPrivate ? "diamond-private-" + crypto.randomUUID() : "persist:diamondsite-pilot-regular";
}
function guestPreferences(partition) {
  return {partition, sandbox:true, contextIsolation:true, nodeIntegration:false,
    nodeIntegrationInSubFrames:false, nodeIntegrationInWorker:false, webSecurity:true,
    allowRunningInsecureContent:false, webviewTag:false, autoplayPolicy:"user-gesture-required"};
}
function defaultSettingsGuide(platform, packaged) {
  if (!packaged) return "The disposable pilot is not installed or registered. Do not uninstall your current browser yet.";
  if (platform === "win32") return "Open Windows Settings > Apps > Default apps and select DiamondSite after its installer registers HTTP and HTTPS.";
  if (platform === "darwin") return "Choose DiamondSite in macOS System Settings > Desktop & Dock > Default web browser.";
  return "Choose DiamondSite using your desktop's Default Applications controls after installation.";
}
module.exports = {HOME,AI,safeURL,addressTarget,isolatedPartition,guestPreferences,defaultSettingsGuide};
