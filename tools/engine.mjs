// Shared by the browser checks: WEIRDMODE_ENGINE = chromium (default) | firefox | webkit.
// WEIRDMODE_CHANNEL (e.g. "chrome") applies to chromium only.
export const ENGINE = process.env.WEIRDMODE_ENGINE || "chromium";
export function pickEngine(pw) {
  const t = pw[ENGINE];
  if (!t) { console.error("WEIRDMODE_ENGINE must be chromium, firefox or webkit (got " + ENGINE + ")"); process.exit(2); }
  return t;
}
export function launchOptions() {
  return ENGINE === "chromium" && process.env.WEIRDMODE_CHANNEL ? { channel: process.env.WEIRDMODE_CHANNEL } : {};
}
// The browser's own console line for a request that failed (404, blocked, offline): not a console.error by the page.
// Chromium: "Failed to load resource: ..."; Firefox: '[JavaScript Error: "Cross-Origin Request Blocked ...'.
export function netLine(text) {
  return /^Failed to load resource:/.test(text) || /^\[JavaScript Error: "(Cross-Origin Request Blocked|NetworkError)/.test(text);
}
// The key that moves focus along buttons and links. Safari (WebKit) skips them with a plain Tab unless the user turns
// on "Press Tab to highlight each item"; Option+Tab always reaches them there.
export const TAB = ENGINE === "webkit" ? "Alt+Tab" : "Tab";
export const SHIFT_TAB = ENGINE === "webkit" ? "Alt+Shift+Tab" : "Shift+Tab";
