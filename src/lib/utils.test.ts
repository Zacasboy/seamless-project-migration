import { describe, expect, it } from "vitest";
import { safeHref } from "./utils";

describe("safeHref", () => {
  it("deixa passar http(s), mailto e tel", () => {
    expect(safeHref("https://a.com/x")).toBe("https://a.com/x");
    expect(safeHref("mailto:a@b.pt")).toBe("mailto:a@b.pt");
    expect(safeHref("tel:+351910000000")).toBe("tel:+351910000000");
  });
  it("bloqueia esquemas que executam código", () => {
    for (const v of [
      "javascript:alert(1)",
      " JaVaScRiPt:alert(1)",
      "data:text/html,<script>",
      "vbscript:x",
      "",
      null,
      3,
    ])
      expect(safeHref(v)).toBe("#");
  });
});
