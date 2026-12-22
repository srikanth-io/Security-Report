/** Browser and OS names read from a user-agent string (no library; covers the common browsers). */
export function parseAgent(ua: string): { browser: string; os: string } {
  const pick = (pairs: Array<[RegExp, string]>) => {
    for (const [re, name] of pairs) {
      const m = ua.match(re);
      if (m) return m[1] ? `${name} ${m[1].split('.')[0]}` : name;
    }
    return '';
  };
  const browser = pick([
    [/Edg\/([\d.]+)/, 'Edge'],
    [/OPR\/([\d.]+)/, 'Opera'],
    [/Firefox\/([\d.]+)/, 'Firefox'],
    [/Chrome\/([\d.]+)/, 'Chrome'],
    [/Version\/([\d.]+).*Safari/, 'Safari'],
  ]);
  const os = pick([
    [/Windows NT 10/, 'Windows'],
    [/Windows/, 'Windows'],
    [/Android ([\d.]+)/, 'Android'],
    [/(?:iPhone|iPad).*OS ([\d_]+)/, 'iOS'],
    [/Mac OS X/, 'macOS'],
    [/CrOS/, 'ChromeOS'],
    [/Linux/, 'Linux'],
  ]);
  return { browser, os };
}

/** What this browser can tell about the device it runs on. */
export function readDevice() {
  const { browser, os } = parseAgent(navigator.userAgent);
  const dpr = window.devicePixelRatio || 1;
  return {
    browser,
    os,
    screen: `${window.screen.width} × ${window.screen.height}${dpr !== 1 ? ` @${Math.round(dpr * 100) / 100}x` : ''}`,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? '',
    language: navigator.language ?? '',
  };
}

/** "22 Dec 2026, 10:43" in the user's locale. */
export function formatWhen(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
