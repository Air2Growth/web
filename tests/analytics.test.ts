import { describe, expect, test } from "bun:test";
import { initLinkAnalytics, trackEvent } from "../src/analytics.js";
import { renderShell } from "../src/render.ts";
import { SEO_PAGES } from "../src/seo.ts";

describe("analytics coverage", () => {
  test("every rendered button and disclosure has a stable event in both locales", async () => {
    for (const shell of Object.keys(SEO_PAGES)) {
      for (const locale of ["de", "en"] as const) {
        const html = await renderShell(shell, locale);
        for (const tag of html.match(/<(?:button|summary)\b[^>]*>/g) ?? []) {
          expect(tag).toMatch(/\bdata-umami-event="[a-z0-9-]+"/);
        }
      }
    }
  });

  test("link clicks send limited data without blocking navigation", () => {
    const originalDocument = globalThis.document;
    const originalWindow = globalThis.window;
    const calls: unknown[][] = [];
    let handler: (event: unknown) => void = () => {};
    let options: AddEventListenerOptions | undefined;
    try {
      globalThis.window = { location: new URL("https://air2growth.com/loesung?private=secret"), umami: { track: (...args: unknown[]) => { calls.push(args); return Promise.resolve(); } } } as any;
      globalThis.document = { addEventListener: (_type: string, listener: typeof handler, value: AddEventListenerOptions) => { handler = listener; options = value; } } as any;
      const cleanup = initLinkAnalytics();
      const click = (href: string, attributes: Record<string, string> = {}) => {
        const link = { getAttribute: (key: string) => key === "href" ? href : attributes[key] ?? null, hasAttribute: (key: string) => key in attributes };
        handler({ target: { closest: () => link } });
      };
      click("mailto:person@example.com?subject=private");
      click("https://external.example/path?secret=value");
      click("/function?secret=value#journey-explained");
      click("/en/solution?secret=value", { "data-locale-link": "en" });
      click("/ignored", { "data-umami-event": "custom" });
      expect(calls).toEqual([
        ["contact-email", {}],
        ["external-link", { host: "external.example" }],
        ["internal-link", { path: "/function", section: "#journey-explained" }],
        ["language-switch", { language: "en" }],
      ]);
      expect(options?.capture).toBe(true);
      cleanup();
      expect(options?.signal?.aborted).toBe(true);
    } finally {
      globalThis.document = originalDocument;
      globalThis.window = originalWindow;
    }
  });

  test("unavailable or failing analytics never throws", async () => {
    const originalWindow = globalThis.window;
    try {
      globalThis.window = {} as any;
      expect(() => trackEvent("test", {})).not.toThrow();
      globalThis.window = { umami: { track: () => { throw new Error("blocked"); } } } as any;
      expect(() => trackEvent("test", {})).not.toThrow();
      globalThis.window = { umami: { track: () => Promise.reject(new Error("blocked")) } } as any;
      expect(() => trackEvent("test", {})).not.toThrow();
      await Promise.resolve();
    } finally {
      globalThis.window = originalWindow;
    }
  });
});
