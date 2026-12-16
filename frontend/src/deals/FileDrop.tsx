import { type DragEvent, useState } from "react";

interface Props {
  /** The file on screen now, if any. */
  current: File | null;
  /** True while that file is being scored. */
  busy: boolean;
  onFile: (file: File) => void;
}

/** Where a CSV is handed over: drop it on the area, or click the area to browse. The file is passed on at once. */
export function FileDrop({ current, busy, onFile }: Props) {
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const take = (file: File | undefined) => {
    if (!file) return;
    if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") {
      setProblem(`"${file.name}" is not a CSV file.`);
      return;
    }
    setProblem(null);
    onFile(file);
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    take(event.dataTransfer.files[0]);
  };

  return (
    <>
      {/* The label is also where a file is dropped. Dropping is an extra for the mouse: the file input inside does the same for everyone. */}
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <label
        className={`file-drop${dragging ? " dragging" : ""}`}
        onDragOver={(event) => (event.preventDefault(), setDragging(true))}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        {/* The real file input stays in the page for keyboards and screen readers; it is only hidden from sight.
            Clearing its value afterwards lets the same file be chosen again. */}
        <input
          type="file"
          accept=".csv,text/csv"
          className="visually-hidden"
          aria-label="CSV file of deals"
          onChange={(event) => (take(event.target.files?.[0]), (event.target.value = ""))}
        />
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 15V4" />
          <path d="m7.5 8.5 4.5-4.5 4.5 4.5" />
          <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
        </svg>
        {current ? (
          <>
            <strong>{current.name}</strong>
            <span className="hint">
              {formatBytes(current.size)}, {busy ? "scoring..." : "scored below"}
            </span>
            <span className="file-drop-action">Choose another file</span>
          </>
        ) : (
          <>
            <strong>Drop a CSV file here</strong>
            <span className="file-drop-action">or choose a file</span>
          </>
        )}
      </label>
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
    </>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
