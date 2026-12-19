import { describe, expect, it } from "vitest";
import { isAutomated } from "./track-filter";

const chrome =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const iphone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

describe("isAutomated", () => {
  it("conta navegadores normais", () => {
    expect(isAutomated({ userAgent: chrome, webdriver: false })).toBe(false);
    expect(isAutomated({ userAgent: iphone })).toBe(false);
  });
  it("ignora navegadores controlados por automação", () => {
    expect(isAutomated({ userAgent: chrome, webdriver: true })).toBe(true);
  });
  it("ignora robôs e navegadores sem janela", () => {
    for (const ua of [
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36",
      "facebookexternalhit/1.1",
      "Mozilla/5.0 (compatible; bingbot/2.0)",
      "vercel-screenshot/1.0",
      "Chrome-Lighthouse",
      "curl/8.5.0",
      "",
    ])
      expect(isAutomated({ userAgent: ua }), ua).toBe(true);
  });
  it("sem navigator não conta", () => {
    expect(isAutomated(undefined)).toBe(true);
  });
});
