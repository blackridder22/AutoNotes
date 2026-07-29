import {
  classifyNoteCollision,
  planBackupImport,
  previewBackupImport,
} from "../../src/features/transfer/collisions";
import type { TransferSnapshot } from "../../src/features/transfer/backup";
import {
  createBackup,
  createNote,
  createRevision,
  createSettings,
  paragraphDocument,
} from "./fixtures";

describe("backup collision handling", () => {
  it("treats matching title and content as identical despite local metadata", () => {
    const incoming = createNote();
    const local = createNote({
      createdAt: 999,
      updatedAt: 999,
      version: 20,
    });

    expect(classifyNoteCollision(incoming, local).kind).toBe("identical");
  });

  it("previews additions, identical records, conflicts, and note remaps", () => {
    const backup = createBackup({
      notes: [
        createNote({ id: "same" }),
        createNote({ id: "conflict", title: "Incoming" }),
        createNote({ id: "new" }),
      ],
      revisions: [
        createRevision({ id: "same-revision", noteId: "same" }),
        createRevision({ id: "conflict-revision", noteId: "conflict" }),
        createRevision({ id: "new-revision", noteId: "new" }),
      ],
    });
    const local: TransferSnapshot = {
      notes: [
        createNote({ id: "same", updatedAt: 999 }),
        createNote({ id: "conflict", title: "Local" }),
      ],
      revisions: [
        createRevision({
          id: "same-revision",
          noteId: "same",
          createdAt: 999,
        }),
        createRevision({
          id: "conflict-revision",
          noteId: "conflict",
          content: paragraphDocument("Local revision"),
        }),
      ],
      settings: createSettings({ theme: "dark" }),
    };

    expect(previewBackupImport(backup, local)).toMatchObject({
      notes: { new: 1, identical: 1, conflict: 1 },
      revisions: { new: 1, identical: 1, conflict: 1 },
      revisionCountRemappedWithConflictingNotes: 1,
      settingsWillChange: true,
    });
  });

  it("plans a merge without overwriting divergent note or revision ids", () => {
    const backup = createBackup({
      notes: [
        createNote({ id: "same" }),
        createNote({ id: "conflict", title: "Imported" }),
        createNote({ id: "new" }),
      ],
      revisions: [
        createRevision({ id: "same-revision", noteId: "same" }),
        createRevision({ id: "child-revision", noteId: "conflict" }),
        createRevision({ id: "revision-conflict", noteId: "new" }),
      ],
    });
    const local: TransferSnapshot = {
      notes: [
        createNote({ id: "same", updatedAt: 999 }),
        createNote({ id: "conflict", title: "Local" }),
      ],
      revisions: [
        createRevision({
          id: "same-revision",
          noteId: "same",
          createdAt: 999,
        }),
        createRevision({
          id: "revision-conflict",
          noteId: "new",
          content: paragraphDocument("Local"),
        }),
      ],
      settings: createSettings(),
    };
    const ids = ["remapped-note", "remapped-child", "remapped-revision"];
    const plan = planBackupImport(backup, local, "merge", {
      createId: () => ids.shift() ?? "unexpected",
      now: () => 10_000,
    });

    expect(plan.snapshot.notes).toEqual([
      expect.objectContaining({
        id: "remapped-note",
        title: "Imported (import conflict)",
        updatedAt: 10_000,
        version: 1,
      }),
      expect.objectContaining({ id: "new" }),
    ]);
    expect(plan.snapshot.revisions).toEqual([
      expect.objectContaining({
        id: "remapped-child",
        noteId: "remapped-note",
      }),
      expect.objectContaining({
        id: "remapped-revision",
        noteId: "new",
      }),
    ]);
    expect(plan.noteIdRemaps).toEqual([
      { from: "conflict", to: "remapped-note" },
    ]);
    expect(plan.revisionIdRemaps).toEqual([
      { from: "child-revision", to: "remapped-child" },
      { from: "revision-conflict", to: "remapped-revision" },
    ]);
  });

  it("plans replace as the validated incoming snapshot without remaps", () => {
    const backup = createBackup();
    const local: TransferSnapshot = {
      notes: [createNote({ id: "local" })],
      revisions: [createRevision({ id: "local-revision", noteId: "local" })],
      settings: createSettings({ theme: "dark" }),
    };
    const plan = planBackupImport(backup, local, "replace");

    expect(plan.snapshot).toEqual({
      notes: backup.notes,
      revisions: backup.revisions,
      settings: backup.settings,
    });
    expect(plan.noteIdRemaps).toEqual([]);
    expect(plan.revisionIdRemaps).toEqual([]);
  });
});
