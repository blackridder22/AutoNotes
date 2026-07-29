import { useRef } from "react";
import { HistoryView } from "../features/history/HistoryView";
import { EditorView } from "../features/notes/EditorView";
import { PrivateDraftDialog } from "../features/privacy/PrivateDraftDialog";
import { SettingsView } from "../features/settings/SettingsView";
import { BackupImportDialog } from "../features/transfer";
import { AppHeader } from "../ui/AppHeader";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { EmptyState } from "../ui/EmptyState";
import { StatusBar } from "../ui/StatusBar";
import type { Surface } from "./mount";
import { useAutoNotesController } from "./useAutoNotesController";

interface AutoNotesAppProps {
  surface: Surface;
}

export function AutoNotesApp({ surface }: AutoNotesAppProps) {
  const controller = useAutoNotesController(surface);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const openDocumentPicker = (accept: string) => {
    const input = documentInputRef.current;
    if (!input) return;
    input.accept = accept;
    input.click();
  };

  if (controller.fatalError) throw controller.fatalError;

  const confirmationCopy =
    controller.confirmation?.kind === "delete-note"
      ? {
          title: "Delete this note?",
          description: `“${controller.confirmation.note.title || "Untitled"}” and its revision history will be permanently removed.`,
          confirmLabel: "Delete note",
          tone: "danger" as const,
        }
      : controller.confirmation?.kind === "delete-all"
        ? {
            title: "Delete all AutoNotes data?",
            description:
              "Every local note, revision, and setting in this browser context will be permanently removed.",
            confirmLabel: "Delete everything",
            tone: "danger" as const,
          }
        : controller.confirmation?.kind === "restore"
          ? {
              title: "Restore this revision?",
              description:
                "The current note will be preserved as a safety revision before the selected checkpoint is restored.",
              confirmLabel: "Restore revision",
              tone: "default" as const,
            }
          : controller.confirmation?.kind === "replace-backup"
            ? {
                title: "Replace all local data?",
                description:
                  "AutoNotes will first download a recovery backup, then atomically replace the current database.",
                confirmLabel: "Download and replace",
                tone: "danger" as const,
              }
            : null;

  return (
    <main className="app-shell" data-surface={surface}>
      <AppHeader
        surface={surface}
        view={controller.view}
        isPrivateDraft={controller.isPrivateDraft}
        onNewNote={controller.handleNewNote}
        onShowEditor={controller.showEditor}
        onShowHistory={controller.showHistory}
        onShowSettings={controller.showSettings}
        onDownload={controller.downloadCurrentNote}
        onTogglePrivateDraft={controller.togglePrivateDraft}
        onOpenWorkspace={controller.openWorkspace}
      />

      <div className="app-content">
        {!controller.ready ? (
          <div className="loading-state" aria-label="Opening local notes">
            <span />
            <span />
            <span />
          </div>
        ) : controller.view === "history" ? (
          <HistoryView
            surface={surface}
            notes={controller.notes}
            selectedNoteId={controller.currentNote?.id ?? null}
            revisions={controller.revisions}
            onSelectNote={(noteId) => {
              void controller.selectNote(noteId);
            }}
            onOpenNote={controller.openNote}
            onRestoreRevision={controller.requestRestoreRevision}
            onDeleteNote={controller.requestDeleteNote}
          />
        ) : controller.view === "settings" ? (
          <SettingsView
            settings={controller.settings}
            noteCount={controller.storageStats.noteCount}
            revisionCount={controller.storageStats.revisionCount}
            approximateBytes={controller.storageStats.approximateBytes}
            isIncognito={controller.isIncognito}
            onThemeChange={controller.setTheme}
            onExportAll={controller.exportAll}
            onImportDocuments={() =>
              openDocumentPicker(
                ".md,.txt,text/markdown,text/x-markdown,text/plain",
              )
            }
            onImportAll={() => backupInputRef.current?.click()}
            onDeleteAll={controller.requestDeleteAll}
          />
        ) : controller.currentNote || controller.isPrivateDraft ? (
          <EditorView
            documentKey={controller.documentKey}
            title={controller.activeTitle}
            document={controller.activeSnapshot.document}
            isPrivateDraft={controller.isPrivateDraft}
            isIncognito={controller.isIncognito}
            onTitleChange={controller.handleTitleChange}
            onDocumentChange={controller.handleDocumentChange}
            onEditorReady={controller.setEditorHandle}
          />
        ) : (
          <EmptyState
            onNewNote={controller.handleNewNote}
            onImportMarkdown={() =>
              openDocumentPicker(".md,text/markdown,text/x-markdown")
            }
            onImportText={() => openDocumentPicker(".txt,text/plain")}
            onImportBackup={() => backupInputRef.current?.click()}
          />
        )}
      </div>

      <StatusBar
        saveStatus={controller.saveStatus}
        isIncognito={controller.isIncognito}
        isPrivateDraft={controller.isPrivateDraft}
        wordCount={controller.activeSnapshot.wordCount}
        characterCount={controller.activeSnapshot.plainText.length}
        onRetry={controller.retrySave}
        onDownload={controller.downloadCurrentNote}
      />

      <input
        ref={documentInputRef}
        className="visually-hidden-input"
        type="file"
        accept=".md,.txt,text/markdown,text/plain"
        multiple
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          if (event.target.files?.length) {
            controller.importDocuments(event.target.files);
          }
          event.target.value = "";
        }}
      />
      <input
        ref={backupInputRef}
        className="visually-hidden-input"
        type="file"
        accept=".autonotes.json,.json,application/json"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) controller.prepareBackupImport(file);
          event.target.value = "";
        }}
      />

      <PrivateDraftDialog
        open={controller.privateExitOpen}
        onDiscard={controller.discardPrivateDraft}
        onDownload={controller.downloadPrivateDraft}
        onSave={controller.savePrivateDraft}
        onCancel={controller.cancelPrivateExit}
      />
      <BackupImportDialog
        preview={controller.backupDialog}
        busy={controller.backupBusy}
        onMerge={controller.mergeBackup}
        onReplace={controller.requestReplaceBackup}
        onCancel={controller.cancelBackupImport}
      />
      {confirmationCopy ? (
        <ConfirmDialog
          open
          title={confirmationCopy.title}
          description={confirmationCopy.description}
          confirmLabel={confirmationCopy.confirmLabel}
          tone={confirmationCopy.tone}
          onConfirm={controller.confirmAction}
          onCancel={controller.cancelConfirmation}
        />
      ) : null}

      {controller.notification ? (
        <div
          className="notification"
          data-tone={controller.notification.tone}
          role="status"
        >
          {controller.notification.message}
        </div>
      ) : null}
    </main>
  );
}
