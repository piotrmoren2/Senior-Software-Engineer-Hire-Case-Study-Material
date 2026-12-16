import { useEffect, useState } from "react";

const READY = "Copy link";
const DONE = "Link copied";
/** How long the button says that it is done, in milliseconds. */
const DONE_FOR = 2000;

/** A button that puts the address on the clipboard. The address holds what is on screen, so whoever opens it sees the same. */
export function CopyLink() {
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), DONE_FOR);
    return () => clearTimeout(timer);
  }, [done]);

  const copy = async () => {
    setDone(false); // A second press starts over: the two seconds, and what a screen reader is told.
    try {
      await navigator.clipboard.writeText(window.location.href);
      setDone(true);
    } catch {
      // The browser refused, or has no clipboard to offer: on plain http it has one for localhost only.
      window.prompt("Copy this link:", window.location.href);
    }
  };

  return (
    <>
      <button type="button" className="quiet" onClick={copy}>
        {/* Both labels are in one grid cell and one of them is hidden, so the button is always as wide as the longer one. */}
        <span style={{ display: "grid" }}>
          {[READY, DONE].map((label) => (
            <span key={label} style={{ gridArea: "1 / 1", visibility: label === (done ? DONE : READY) ? "visible" : "hidden" }}>
              {label}
            </span>
          ))}
        </span>
      </button>
      <span role="status" className="visually-hidden">
        {done && DONE}
      </span>
    </>
  );
}
