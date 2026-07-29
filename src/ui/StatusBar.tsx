import {
  AlertTriangle,
  Check,
  CloudOff,
  Download,
  LoaderCircle,
} from "lucide-react";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

interface StatusBarProps {
  saveStatus: SaveStatus;
  isIncognito: boolean;
  isPrivateDraft: boolean;
  wordCount: number;
  characterCount: number;
  onRetry: () => void;
  onDownload: () => void;
}

const statusCopy: Record<SaveStatus, string> = {
  idle: "Local",
  saving: "Saving…",
  saved: "Saved",
  error: "Save failed",
};

export function StatusBar({
  saveStatus,
  isIncognito,
  isPrivateDraft,
  wordCount,
  characterCount,
  onRetry,
  onDownload,
}: StatusBarProps) {
  const label = isPrivateDraft
    ? "Private draft · not saved"
    : isIncognito
      ? `Incognito session · ${statusCopy[saveStatus]}`
      : statusCopy[saveStatus];

  const icon = isPrivateDraft ? (
    <CloudOff size={13} />
  ) : saveStatus === "saving" ? (
    <LoaderCircle className="status-spinner" size={13} />
  ) : saveStatus === "error" ? (
    <AlertTriangle size={13} />
  ) : (
    <Check size={13} />
  );

  return (
    <footer
      className="status-bar"
      data-status={isPrivateDraft ? "private" : saveStatus}
      aria-live="polite"
    >
      <span className="status-copy">
        {icon}
        {label}
      </span>
      {saveStatus === "error" && !isPrivateDraft ? (
        <span className="status-actions">
          <button type="button" className="status-retry" onClick={onRetry}>
            Retry
          </button>
          <button type="button" className="status-retry" onClick={onDownload}>
            <Download size={12} />
            Download
          </button>
        </span>
      ) : null}
      <span className="status-metrics">
        {wordCount} {wordCount === 1 ? "word" : "words"}
        <span aria-hidden="true"> · </span>
        {characterCount} characters
      </span>
    </footer>
  );
}
