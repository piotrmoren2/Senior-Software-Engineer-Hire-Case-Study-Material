import { describe, expect, it } from "vitest";
import { isShown, windowBetween } from "./zoom";

const months = ["2020-01", "2020-02", "2020-03", "2020-04", "2020-05"];

describe("windowBetween", () => {
  it("is the same window whichever end comes first, so a chart can be dragged over in either direction", () => {
    expect(windowBetween(months, "2020-02", "2020-04")).toEqual({ from: "2020-02", to: "2020-04" });
    expect(windowBetween(months, "2020-04", "2020-02")).toEqual({ from: "2020-02", to: "2020-04" });
  });

  it("is no zoom when it would hold a single month: a line takes two", () => {
    expect(windowBetween(months, "2020-03", "2020-03")).toBeNull();
    expect(windowBetween(months, "2020-03", "2020-04")).toEqual({ from: "2020-03", to: "2020-04" });
  });

  it("is no zoom when it is the whole range, and is one as soon as a month is left out at either end", () => {
    expect(windowBetween(months, "2020-01", "2020-05")).toBeNull();
    expect(windowBetween(months, "2020-05", "2020-01")).toBeNull();
    expect(windowBetween(months, "2020-01", "2020-04")).toEqual({ from: "2020-01", to: "2020-04" });
    expect(windowBetween(months, "2020-02", "2020-05")).toEqual({ from: "2020-02", to: "2020-05" });
  });

  it("is no zoom when an end is outside the range: it is not moved to the nearest month", () => {
    expect(windowBetween(months, "2019-12", "2020-03")).toBeNull();
    expect(windowBetween(months, "2020-03", "2020-06")).toBeNull();
    expect(windowBetween([], "2020-03", "2020-04")).toBeNull();
  });
});

describe("isShown", () => {
  it("shows both ends of the window and the months between them, and nothing else", () => {
    expect(months.filter((month) => isShown(month, { from: "2020-02", to: "2020-04" }))).toEqual(["2020-02", "2020-03", "2020-04"]);
  });

  it("shows every month when there is no zoom", () => {
    expect(months.filter((month) => isShown(month, null))).toEqual(months);
  });
});
