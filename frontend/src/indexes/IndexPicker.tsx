import { LineKey } from "../components/LineKey";
import type { IndexInfo } from "./data";
import type { SeriesStyle } from "./seriesStyle";

interface Props {
  indexes: IndexInfo[];
  styles: Map<string, SeriesStyle>;
  selected: ReadonlySet<string>;
  onChange: (selected: ReadonlySet<string>) => void;
}

/**
 * Tick boxes for every index, laid out as the hierarchy they form: the composite leads, then one row
 * per strategy with its sub-strategies beside it. Each option shows its line style, so this is also the
 * chart legend, and the columns line the styles up: strategies solid, then dashed, then dotted.
 */
export function IndexPicker({ indexes, styles, selected, onChange }: Props) {
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    onChange(next);
  };
  const option = (index: IndexInfo) => (
    <label key={index.id} className={`index-option ${index.level}`}>
      <input type="checkbox" checked={selected.has(index.id)} onChange={() => toggle(index.id)} />
      <LineKey style={styles.get(index.id)!} />
      <span>{index.name}</span>
    </label>
  );
  const strategies = indexes.filter((index) => index.level === "strategy");

  return (
    <fieldset className="index-picker">
      <legend>Indexes</legend>
      <div className="index-picker-body">
        <div className="index-lead">
          {indexes.filter((index) => index.parentId === null).map(option)}
          <span className="index-tools">
            <span className="hint">
              {selected.size} of {indexes.length} selected
            </span>
            <button type="button" className="quiet" disabled={selected.size === indexes.length} onClick={() => onChange(new Set(indexes.map((index) => index.id)))}>
              All
            </button>
            <button type="button" className="quiet" disabled={selected.size === 0} onClick={() => onChange(new Set())}>
              None
            </button>
          </span>
        </div>
        {strategies.map((strategy) => (
          <div key={strategy.id} className="index-family" role="group" aria-label={`${strategy.name} and its sub-strategies`}>
            {option(strategy)}
            {indexes.filter((index) => index.parentId === strategy.id).map(option)}
          </div>
        ))}
      </div>
    </fieldset>
  );
}
