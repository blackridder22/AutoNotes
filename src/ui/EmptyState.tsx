import { FilePlus2, FileText, Upload } from "lucide-react";

interface EmptyStateProps {
  onNewNote: () => void;
  onImportMarkdown: () => void;
  onImportText: () => void;
  onImportBackup: () => void;
}

export function EmptyState({
  onNewNote,
  onImportMarkdown,
  onImportText,
  onImportBackup,
}: EmptyStateProps) {
  return (
    <section className="empty-state" aria-labelledby="empty-title">
      <span className="empty-state__icon" aria-hidden="true">
        <FileText size={23} />
      </span>
      <h1 id="empty-title">Your notes, ready when you are.</h1>
      <p>
        Capture an idea here, then keep writing in the workspace when you need
        more room.
      </p>
      <button
        type="button"
        className="button button--primary"
        onClick={onNewNote}
      >
        <FilePlus2 size={16} />
        New note
      </button>
      <div className="empty-state__secondary">
        <button
          type="button"
          className="text-action"
          onClick={onImportMarkdown}
        >
          <Upload size={14} />
          Import Markdown
        </button>
        <button type="button" className="text-action" onClick={onImportText}>
          <Upload size={14} />
          Import text
        </button>
        <button type="button" className="text-action" onClick={onImportBackup}>
          Import backup
        </button>
      </div>
    </section>
  );
}
