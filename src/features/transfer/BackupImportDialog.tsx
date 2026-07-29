import { Merge, Replace, ShieldAlert } from "lucide-react";
import { useEffect, useRef } from "react";
import type { ThemePreference } from "../../domain";

export interface BackupPreviewSummary {
  fileName: string;
  noteCount: number;
  revisionCount: number;
  identicalCount: number;
  conflictCount: number;
  settingsTheme: ThemePreference;
}

interface BackupImportDialogProps {
  preview: BackupPreviewSummary | null;
  busy: boolean;
  onMerge: () => void;
  onReplace: () => void;
  onCancel: () => void;
}

const themeLabels: Record<ThemePreference, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};

export function BackupImportDialog({
  preview,
  busy,
  onMerge,
  onReplace,
  onCancel,
}: BackupImportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (preview && !dialog.open) dialog.showModal();
    if (!preview && dialog.open) dialog.close();
  }, [preview]);

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog backup-dialog"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      onClose={() => {
        if (!busy) onCancel();
      }}
    >
      {preview ? (
        <div>
          <h2>Import AutoNotes backup</h2>
          <p className="backup-dialog__file">{preview.fileName}</p>
          <dl className="backup-stats">
            <div>
              <dt>Notes</dt>
              <dd>{preview.noteCount}</dd>
            </div>
            <div>
              <dt>Revisions</dt>
              <dd>{preview.revisionCount}</dd>
            </div>
            <div>
              <dt>Already here</dt>
              <dd>{preview.identicalCount}</dd>
            </div>
            <div>
              <dt>Conflicts</dt>
              <dd>{preview.conflictCount}</dd>
            </div>
          </dl>
          <p className="backup-settings">
            Imported setting · Theme:{" "}
            <strong>{themeLabels[preview.settingsTheme]}</strong>
          </p>
          <div className="backup-dialog__notice">
            <ShieldAlert size={16} />
            <span>
              Merge preserves both divergent notes. Replace removes current
              local data first.
            </span>
          </div>
          <div className="dialog-actions">
            <button
              type="button"
              className="button button--quiet"
              disabled={busy}
              onClick={onCancel}
            >
              Cancel
            </button>
            <button
              type="button"
              className="button button--danger-quiet"
              disabled={busy}
              onClick={onReplace}
            >
              <Replace size={15} />
              Replace
            </button>
            <button
              type="button"
              className="button button--primary"
              disabled={busy}
              onClick={onMerge}
            >
              <Merge size={15} />
              {busy ? "Importing…" : "Merge"}
            </button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
