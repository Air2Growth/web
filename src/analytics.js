// Track links separately so navigation never waits for an analytics request.
// Button and disclosure clicks use Umami's data-umami-event attributes.
export function trackEvent(name, data) {
  try {
    const result = window.umami?.track(name, data);
    if (result && typeof result.catch === "function") result.catch(() => {});
  } catch { /* Analytics must not affect the interaction. */ }
}

export function initLinkAnalytics() {
  const events = new AbortController();
  document.addEventListener("click", (event) => {
    const link = event.target?.closest?.("a[href]");
    if (!link || link.hasAttribute("data-umami-event")) return;
    const href = link.getAttribute("href");
    if (!href) return;
    if (link.hasAttribute("data-locale-link")) {
      trackEvent("language-switch", { language: link.getAttribute("data-locale-link") });
      return;
    }
    if (/^mailto:/i.test(href)) {
      trackEvent("contact-email", {});
      return;
    }
    if (/^tel:/i.test(href)) {
      trackEvent("contact-phone", {});
      return;
    }
    try {
      const destination = new URL(href, window.location.href);
      if (!/^https?:$/.test(destination.protocol)) return;
      if (destination.origin === window.location.origin) {
        const section = destination.hash.match(/^#[a-zA-Z0-9_-]+$/)?.[0];
        trackEvent("internal-link", { path: destination.pathname, ...(section ? { section } : {}) });
      } else {
        trackEvent("external-link", { host: destination.hostname });
      }
    } catch { /* Ignore malformed destinations. */ }
  }, { capture: true, signal: events.signal });
  return () => events.abort();
}
