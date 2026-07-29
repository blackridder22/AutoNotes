import { Clock3, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";
import type { NoteDocument, NoteRevision } from "../../domain/types";
import type { Surface } from "../../app/mount";

interface HistoryViewProps {
  surface: Surface;
  notes: NoteDocument[];
  selectedNoteId: string | null;
  revisions: NoteRevision[];
  onSelectNote: (noteId: string) => void;
  onOpenNote: (noteId: string) => void;
  onRestoreRevision: (revision: NoteRevision) => void;
  onDeleteNote: (note: NoteDocument) => void;
}

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function relativeTime(timestamp: number): string {
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (Math.abs(seconds) < 60) return formatter.format(seconds, "second");
  const minutes = Math.round(seconds / 60);
  if (Math.abs(minutes) < 60) return formatter.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return formatter.format(hours, "hour");
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 7) return formatter.format(days, "day");
  return dateFormatter.format(timestamp);
}

export function HistoryView({
  surface,
  notes,
  selectedNoteId,
  revisions,
  onSelectNote,
  onOpenNote,
  onRestoreRevision,
  onDeleteNote,
}: HistoryViewProps) {
  const selectedNote = notes.find((note) => note.id === selectedNoteId) ?? null;
  const latestRevision = revisions[0];
  const pendingSelectionRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (pendingSelectionRef.current !== null) {
        window.clearTimeout(pendingSelectionRef.current);
      }
    },
    [],
  );

  function selectAfterClick(noteId: string) {
    if (pendingSelectionRef.current !== null) {
      window.clearTimeout(pendingSelectionRef.current);
    }
    pendingSelectionRef.current = window.setTimeout(() => {
      pendingSelectionRef.current = null;
      onSelectNote(noteId);
    }, 250);
  }

  function openAfterDoubleClick(noteId: string) {
    if (pendingSelectionRef.current !== null) {
      window.clearTimeout(pendingSelectionRef.current);
      pendingSelectionRef.current = null;
    }
    onOpenNote(noteId);
  }

  return (
    <section className="history-view view-enter" data-surface={surface}>
      <div className="history-notes">
        <div className="section-heading">
          <div>
            <h1>Recent notes</h1>
            <p>
              {notes.length === 1
                ? "1 local note"
                : `${notes.length} local notes`}
            </p>
          </div>
        </div>

        {notes.length === 0 ? (
          <p className="inline-empty">No saved notes yet.</p>
        ) : (
          <ol className="note-list">
            {notes.map((note) => (
              <li key={note.id}>
                <button
                  type="button"
                  className="note-row"
                  aria-current={note.id === selectedNoteId ? "true" : undefined}
                  onClick={() => selectAfterClick(note.id)}
                  onDoubleClick={() => openAfterDoubleClick(note.id)}
                >
                  <span className="note-row__title">
                    {note.title || "Untitled"}
                  </span>
                  <span className="note-row__preview">
                    {note.plainTextPreview || "Empty note"}
                  </span>
                  <span className="note-row__meta">
                    {relativeTime(note.updatedAt)} · {note.wordCount} words
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="revision-panel">
        <div className="section-heading section-heading--revisions">
          <div>
            <h2>{selectedNote?.title || "Revision history"}</h2>
            <p>
              {selectedNote
                ? "Restore an earlier checkpoint without losing the current note."
                : "Select a note to view its checkpoints."}
            </p>
          </div>
          {selectedNote ? (
            <div className="section-heading__actions">
              {latestRevision ? (
                <button
                  type="button"
                  className="button button--quiet button--small"
                  onClick={() => onRestoreRevision(latestRevision)}
                >
                  <RotateCcw size={14} />
                  Restore latest checkpoint
                </button>
              ) : null}
              <button
                type="button"
                className="icon-button icon-button--danger"
                aria-label={`Delete ${selectedNote.title || "Untitled"}`}
                onClick={() => onDeleteNote(selectedNote)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ) : null}
        </div>

        {selectedNote && revisions.length === 0 ? (
          <div className="inline-empty inline-empty--centered">
            <Clock3 size={18} />
            <span>Checkpoints appear as you edit.</span>
          </div>
        ) : null}

        {selectedNote && revisions.length > 0 ? (
          <ol className="revision-list">
            {revisions.map((revision) => (
              <li className="revision-row" key={revision.id}>
                <div>
                  <strong>{dateFormatter.format(revision.createdAt)}</strong>
                  <span>
                    {revision.reason.replaceAll("-", " ")}
                    {revision.isSafety ? " · protected" : ""}
                  </span>
                </div>
                <button
                  type="button"
                  className="button button--quiet button--small"
                  onClick={() => onRestoreRevision(revision)}
                >
                  <RotateCcw size={14} />
                  Restore
                </button>
              </li>
            ))}
          </ol>
        ) : null}
      </div>
    </section>
  );
}
