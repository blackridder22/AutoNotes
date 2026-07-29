import { Download, Save, Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";

interface PrivateDraftDialogProps {
  open: boolean;
  onDiscard: () => void;
  onDownload: () => void;
  onSave: () => void;
  onCancel: () => void;
}

export function PrivateDraftDialog({
  open,
  onDiscard,
  onDownload,
  onSave,
  onCancel,
}: PrivateDraftDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog private-draft-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClose={onCancel}
    >
      <div>
        <h2>Keep this private draft?</h2>
        <p>
          It lives only in this window and will disappear when the surface
          closes.
        </p>
        <div className="private-draft-actions">
          <button
            type="button"
            className="button button--danger-quiet"
            onClick={onDiscard}
          >
            <Trash2 size={15} />
            Discard
          </button>
          <button
            type="button"
            className="button button--quiet"
            onClick={onDownload}
          >
            <Download size={15} />
            Download
          </button>
          <button
            type="button"
            className="button button--primary"
            onClick={onSave}
          >
            <Save size={15} />
            Save as note
          </button>
        </div>
      </div>
    </dialog>
  );
}
