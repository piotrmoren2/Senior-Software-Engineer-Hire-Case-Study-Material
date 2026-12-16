import type { KeyboardEvent } from "react";

export interface Tab<Id extends string> {
  id: Id;
  label: string;
}

interface Props<Id extends string> {
  /** What the tabs switch between, for screen readers. */
  label: string;
  tabs: readonly Tab<Id>[];
  active: Id;
  onChange: (id: Id) => void;
}

/** The element id of a tab, so its panel can name it with aria-labelledby. */
export const tabId = (id: string) => `tab-${id}`;

/**
 * A row of tabs. Only the active tab is a keyboard stop; the left and right arrow keys move between
 * tabs, and Home and End jump to the first and last. The caller renders the panel for the active tab.
 */
export function Tabs<Id extends string>({ label, tabs, active, onChange }: Props<Id>) {
  // The keys are handled on the tabs, which take focus. The list around them is never a keyboard stop itself.
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const at = tabs.findIndex((tab) => tab.id === active);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length];
    onChange(next.id);
    document.getElementById(tabId(next.id))?.focus();
  };

  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button key={tab.id} id={tabId(tab.id)} type="button" role="tab" aria-selected={tab.id === active} tabIndex={tab.id === active ? 0 : -1} onClick={() => onChange(tab.id)} onKeyDown={onKeyDown}>
          {tab.label}
        </button>
      ))}
    </div>
  );
}
