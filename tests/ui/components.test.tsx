import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  createEmptyDocument,
  type NoteDocument,
  type NoteRevision,
} from "../../src/domain";
import { HistoryView } from "../../src/features/history/HistoryView";
import { EditorView } from "../../src/features/notes/EditorView";
import { EmptyState } from "../../src/ui/EmptyState";
import { SettingsView } from "../../src/features/settings/SettingsView";
import { BackupImportDialog } from "../../src/features/transfer/BackupImportDialog";
import { AppHeader } from "../../src/ui/AppHeader";
import { StatusBar } from "../../src/ui/StatusBar";

describe("core UI states", () => {
  it("moves from the title to the editor on Enter without interrupting IME composition", async () => {
    render(
      <EditorView
        documentKey="note-1"
        title="Working title"
        document={createEmptyDocument()}
        isPrivateDraft={false}
        isIncognito={false}
        onTitleChange={vi.fn()}
        onDocumentChange={vi.fn()}
        onEditorReady={vi.fn()}
      />,
    );

    const title = screen.getByRole("textbox", { name: "Note title" });
    const editor = screen.getByRole("textbox", { name: "Note content" });
    title.focus();

    fireEvent.keyDown(title, {
      key: "Enter",
      code: "Enter",
      isComposing: true,
    });
    expect(title).toHaveFocus();

    fireEvent.keyDown(title, {
      key: "Enter",
      code: "Enter",
      isComposing: false,
      keyCode: 229,
    });
    expect(title).toHaveFocus();

    fireEvent.keyDown(title, {
      key: "Enter",
      code: "Enter",
      isComposing: false,
    });
    await waitFor(() => expect(editor).toHaveFocus());
  });

  it("restores the latest checkpoint directly from the history heading", async () => {
    const user = userEvent.setup();
    const document = createEmptyDocument();
    const note: NoteDocument = {
      id: "note-1",
      title: "Launch notes",
      content: document,
      plainTextPreview: "",
      wordCount: 0,
      createdAt: 1,
      updatedAt: 3,
      version: 2,
    };
    const latest: NoteRevision = {
      id: "revision-latest",
      noteId: note.id,
      title: note.title,
      content: document,
      createdAt: 3,
      noteVersion: 2,
      reason: "idle",
      isSafety: false,
    };
    const older: NoteRevision = {
      ...latest,
      id: "revision-older",
      createdAt: 2,
      noteVersion: 1,
    };
    const onRestoreRevision = vi.fn();

    render(
      <HistoryView
        surface="popup"
        notes={[note]}
        selectedNoteId={note.id}
        revisions={[latest, older]}
        onSelectNote={vi.fn()}
        onOpenNote={vi.fn()}
        onRestoreRevision={onRestoreRevision}
        onDeleteNote={vi.fn()}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Restore latest checkpoint" }),
    );
    expect(onRestoreRevision).toHaveBeenCalledOnce();
    expect(onRestoreRevision).toHaveBeenCalledWith(latest);
  });

  it("opens a recent note for editing on double-click while preserving single-click selection", async () => {
    const user = userEvent.setup();
    const note: NoteDocument = {
      id: "note-double-click",
      title: "Continue writing",
      content: createEmptyDocument(),
      plainTextPreview: "Draft body",
      wordCount: 2,
      createdAt: 1,
      updatedAt: 2,
      version: 1,
    };
    const onSelectNote = vi.fn();
    const onOpenNote = vi.fn();

    render(
      <HistoryView
        surface="popup"
        notes={[note]}
        selectedNoteId={null}
        revisions={[]}
        onSelectNote={onSelectNote}
        onOpenNote={onOpenNote}
        onRestoreRevision={vi.fn()}
        onDeleteNote={vi.fn()}
      />,
    );

    const noteRow = screen.getByRole("button", {
      name: /Continue writing/u,
    });
    await user.click(noteRow);
    await waitFor(() => {
      expect(onSelectNote).toHaveBeenCalledWith(note.id);
    });
    expect(onOpenNote).not.toHaveBeenCalled();

    onSelectNote.mockClear();
    await user.dblClick(noteRow);
    expect(onOpenNote).toHaveBeenCalledOnce();
    expect(onOpenNote).toHaveBeenCalledWith(note.id);
    await new Promise((resolve) => window.setTimeout(resolve, 300));
    expect(onSelectNote).not.toHaveBeenCalled();
  });

  it("keeps one clear first-run action and exposes imports", async () => {
    const user = userEvent.setup();
    const onNewNote = vi.fn();
    const onImportMarkdown = vi.fn();
    const onImportText = vi.fn();
    const onImportBackup = vi.fn();

    render(
      <EmptyState
        onNewNote={onNewNote}
        onImportMarkdown={onImportMarkdown}
        onImportText={onImportText}
        onImportBackup={onImportBackup}
      />,
    );

    await user.click(screen.getByRole("button", { name: "New note" }));
    await user.click(screen.getByRole("button", { name: "Import Markdown" }));
    await user.click(screen.getByRole("button", { name: "Import text" }));
    await user.click(screen.getByRole("button", { name: "Import backup" }));

    expect(onNewNote).toHaveBeenCalledOnce();
    expect(onImportMarkdown).toHaveBeenCalledOnce();
    expect(onImportText).toHaveBeenCalledOnce();
    expect(onImportBackup).toHaveBeenCalledOnce();
  });

  it("announces a private draft without claiming it was saved", () => {
    render(
      <StatusBar
        saveStatus="saved"
        isIncognito={false}
        isPrivateDraft
        wordCount={4}
        characterCount={23}
        onRetry={vi.fn()}
        onDownload={vi.fn()}
      />,
    );

    expect(screen.getByText("Private draft · not saved")).toBeInTheDocument();
    expect(screen.queryByText(/^Saved$/)).not.toBeInTheDocument();
  });

  it("offers both retry and a live recovery download after save failure", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const onDownload = vi.fn();

    render(
      <StatusBar
        saveStatus="error"
        isIncognito={false}
        isPrivateDraft={false}
        wordCount={4}
        characterCount={23}
        onRetry={onRetry}
        onDownload={onDownload}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Retry" }));
    await user.click(screen.getByRole("button", { name: "Download" }));

    expect(onRetry).toHaveBeenCalledOnce();
    expect(onDownload).toHaveBeenCalledOnce();
  });

  it("changes themes through a labelled radio group", async () => {
    const user = userEvent.setup();
    const onThemeChange = vi.fn();

    render(
      <SettingsView
        settings={{ version: 1, theme: "system" }}
        noteCount={2}
        revisionCount={5}
        approximateBytes={1536}
        isIncognito={false}
        onThemeChange={onThemeChange}
        onExportAll={vi.fn()}
        onImportDocuments={vi.fn()}
        onImportAll={vi.fn()}
        onDeleteAll={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("radio", { name: "Dark" }));
    expect(onThemeChange).toHaveBeenCalledWith("dark");
    expect(screen.getByText(/1\.5 KiB/u)).toBeInTheDocument();
  });

  it("exposes compact secondary actions through the native Popover API", () => {
    const { container } = render(
      <AppHeader
        surface="popup"
        view="editor"
        isPrivateDraft={false}
        onNewNote={vi.fn()}
        onShowEditor={vi.fn()}
        onShowHistory={vi.fn()}
        onShowSettings={vi.fn()}
        onDownload={vi.fn()}
        onTogglePrivateDraft={vi.fn()}
        onOpenWorkspace={vi.fn()}
      />,
    );

    const trigger = screen.getByRole("button", { name: "More actions" });
    const menu = container.querySelector<HTMLDivElement>(
      '[popover="auto"][aria-label="More note actions"]',
    );

    expect(menu).not.toBeNull();
    expect(trigger).toHaveAttribute("popovertarget", menu?.id);
    expect(menu).toHaveAttribute("popover", "auto");
  });

  it("previews incoming settings before a backup import", () => {
    render(
      <BackupImportDialog
        preview={{
          fileName: "portable.autonotes.json",
          noteCount: 3,
          revisionCount: 7,
          identicalCount: 2,
          conflictCount: 1,
          settingsTheme: "dark",
        }}
        busy={false}
        onMerge={vi.fn()}
        onReplace={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByText(/Theme:/u)).toHaveTextContent("Theme: Dark");
  });
});
