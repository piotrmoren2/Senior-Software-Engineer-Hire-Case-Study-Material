// The dataset: read once from the CSV that ships with the app.
import csv from "../../hf-index-assessment-data.csv?raw";

export type Level = "composite" | "strategy" | "sub_strategy";

export interface IndexInfo {
  id: string;
  name: string;
  level: Level;
  parentId: string | null;
}

/** One index's monthly returns keyed by month ("2021-03"). null: the file has no value for that month. */
export type MonthlyReturns = ReadonlyMap<string, number | null>;

export interface Dataset {
  /** The composite first, then each strategy followed by its sub-strategies. */
  indexes: IndexInfo[];
  /** Every month in the file, oldest first. */
  months: string[];
  /** Month -> the month-end date as written in the file. */
  dates: ReadonlyMap<string, string>;
  /** Index id -> its monthly returns. */
  returns: ReadonlyMap<string, MonthlyReturns>;
}

/** Parse the assessment CSV. Its values contain no commas or quotes, so a plain split is enough. */
export function parseDataset(text: string): Dataset {
  const [headerLine, ...lines] = text.trim().split(/\r?\n/);
  const header = headerLine.split(",");
  const column = (name: string) => {
    const at = header.indexOf(name);
    if (at < 0) throw new Error(`The data file has no "${name}" column`);
    return at;
  };
  const [date, id, name, level, parent, monthly] =
    ["date", "index_id", "index_name", "level", "parent_index_id", "monthly_return"].map(column);

  const found = new Map<string, IndexInfo>();
  const returns = new Map<string, Map<string, number | null>>();
  const dates = new Map<string, string>();

  for (const line of lines) {
    const cells = line.split(",");
    const month = cells[date].slice(0, 7);
    dates.set(month, cells[date]);
    if (!found.has(cells[id])) {
      found.set(cells[id], {
        id: cells[id],
        name: cells[name],
        level: cells[level] as Level,
        parentId: cells[parent] || null,
      });
      returns.set(cells[id], new Map());
    }
    const value = cells[monthly].trim();
    returns.get(cells[id])!.set(month, value === "" ? null : Number(value));
  }

  const all = [...found.values()];
  const childrenOf = (parentId: string | null) => all.filter((index) => index.parentId === parentId);
  const inHierarchyOrder = (parentId: string | null): IndexInfo[] =>
    childrenOf(parentId).flatMap((index) => [index, ...inHierarchyOrder(index.id)]);

  return { indexes: inHierarchyOrder(null), months: [...dates.keys()].sort(), dates, returns };
}

export const dataset = parseDataset(csv);
