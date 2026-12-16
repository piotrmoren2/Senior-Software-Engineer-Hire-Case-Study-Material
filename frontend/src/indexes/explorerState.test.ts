import { describe, expect, it } from "vitest";
import { parseRoute } from "../router";
import { dataset } from "./data";
import { defaultState, type ExplorerState, parseState, toAddress, VIEWS } from "./explorerState";

const opening = defaultState(dataset);
/** The address of the opening view with some of it changed. */
const addressWith = (changes: Partial<ExplorerState>) => toAddress(dataset, { ...opening, ...changes });
/** What the screen shows when the text after "#" is opened as a link. */
const open = (address: string) => parseState(dataset, parseRoute(`#${address}`).query);

const everything: ExplorerState = {
  view: "drawdown",
  selected: new Set(["HF-COMP", "HF-EQ"]),
  from: "2020-01",
  to: "2022-12",
  zoom: { from: "2020-03", to: "2020-12" },
  focusId: "HF-EQ",
  picked: "2020-03",
};

describe("the address of a view", () => {
  it("holds everything the screen is showing, and opens on the same view", () => {
    const address = "/?view=drawdown&indexes=HF-COMP,HF-EQ&from=2020-01&to=2022-12&zoom=2020-03,2020-12&focus=HF-EQ&month=2020-03";
    expect(toAddress(dataset, everything)).toBe(address);
    expect(open(address)).toEqual(everything);
  });

  it("is just / for the view the screen opens on", () => {
    expect(toAddress(dataset, opening)).toBe("/");
    expect(open("/")).toEqual(opening);
  });

  it("leaves out whatever is at its default", () => {
    expect(addressWith({ to: "2022-12" })).toBe("/?to=2022-12");
    expect(open("/?to=2022-12")).toEqual({ ...opening, to: "2022-12" });
  });

  it("can name every tab, and needs to say no more than that", () => {
    for (const { id } of VIEWS) expect(open(`/?view=${id}`)).toEqual({ ...opening, view: id });
  });

  it("lists the indexes in the order of the data file, not in the order they were ticked", () => {
    expect(addressWith({ selected: new Set(["HF-EQ-LS", "HF-COMP", "HF-EQ"]) })).toBe("/?indexes=HF-COMP,HF-EQ,HF-EQ-LS");
    expect(addressWith({ selected: new Set(["HF-RV", "HF-MA", "HF-ED", "HF-EQ", "HF-COMP"]) })).toBe("/"); // the default five
  });

  it("says so when nothing is ticked, because saying nothing means the default selection", () => {
    expect(addressWith({ selected: new Set() })).toBe("/?indexes=none");
    expect(open("/?indexes=none")).toEqual({ ...opening, selected: new Set() });
  });

  it("reads the same when a mail or chat program has written its commas as %2C", () => {
    expect(open(toAddress(dataset, everything).replaceAll(",", "%2C"))).toEqual(everything);
  });
});

describe("a link that was cut, edited or has gone stale", () => {
  it("loses the indexes that do not exist and keeps the others", () => {
    expect(open("/?indexes=HF-EQ,HF-GONE,HF-MA").selected).toEqual(new Set(["HF-EQ", "HF-MA"]));
  });

  it("opens on the default selection when none of its indexes exists", () => {
    for (const indexes of ["HF-GONE", "hf-eq", ",", ""]) expect(open(`/?indexes=${indexes}`)).toEqual(opening);
  });

  it("opens on the whole range when a month is not in the data, or the range runs backwards", () => {
    for (const range of ["from=2017-12", "from=2020-01&to=2020-1", "from=&to=2020-01", "from=2022-12&to=2020-01"]) expect(open(`/?${range}`)).toEqual(opening);
  });

  it("is not zoomed when the zoom leaves the range, is too short, or misses an end", () => {
    const year = { ...opening, from: "2020-01", to: "2020-12" };
    for (const zoom of ["2019-11,2020-03", "2020-03,2020-03", "2020-03", "2020-03,", ","]) expect(open(`/?from=2020-01&to=2020-12&zoom=${zoom}`)).toEqual(year);
  });

  it("opens on the default tab, index and month when it names one that does not exist", () => {
    expect(open("/?view=charts&focus=HF-GONE&month=2020-13")).toEqual(opening);
  });

  it("keeps the parts that do make sense", () => {
    expect(open("/?view=risk&indexes=HF-GONE&from=2020-01&zoom=soon")).toEqual({ ...opening, view: "risk", from: "2020-01" });
  });

  it("is never an error, whatever it says", () => {
    for (const address of ["/?", "/?%", "/?view", "/?=&&=", "/?indexes=%E0%A4%A", "/?zoom=1,2,3&zoom=4", "/?view=toString&focus=__proto__", "?from", "nonsense"]) {
      expect(open(address)).toEqual(opening);
    }
  });
});
