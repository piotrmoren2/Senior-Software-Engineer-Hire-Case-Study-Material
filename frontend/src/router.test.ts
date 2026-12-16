import { describe, expect, it } from "vitest";
import { parseRoute } from "./router";

describe("parseRoute", () => {
  it("reads the screen from the part of the address after #", () => {
    expect(parseRoute("#/benchmark").path).toBe("/benchmark");
    expect(parseRoute("#/history").path).toBe("/history");
  });

  it("opens the first screen when there is nothing after #", () => {
    expect(parseRoute("").path).toBe("/");
    expect(parseRoute("#").path).toBe("/");
    expect(parseRoute("#/").path).toBe("/");
  });

  it("keeps what follows ? apart from the screen, so a tab can be linked to", () => {
    const route = parseRoute("#/benchmark?view=groups");
    expect(route.path).toBe("/benchmark");
    expect(route.query.get("view")).toBe("groups");
  });

  it("reads a view on the first screen too", () => {
    const route = parseRoute("#/?view=drawdown");
    expect(route.path).toBe("/");
    expect(route.query.get("view")).toBe("drawdown");
  });

  it("has no view when the address names none", () => {
    expect(parseRoute("#/benchmark").query.get("view")).toBeNull();
  });
});
