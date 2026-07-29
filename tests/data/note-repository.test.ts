import { afterEach, describe, expect, it } from "vitest";

import { DEFAULT_SETTINGS } from "../../src/domain";
import {
  HistoryService,
  NoteRepository,
  openAutoNotesDatabase,
  resetAutoNotesDatabaseForTests,
} from "../../src/data";
import { paragraphDocument, saveInput } from "./test-helpers";

afterEach(async () => {
  await resetAutoNotesDatabaseForTests();
});

function createHarness() {
  let time = 1_000;
  let id = 0;
  const now = () => ++time;
  const createId = () => `id-${++id}`;
  const database = openAutoNotesDatabase();
  return {
    repository: new NoteRepository({ database, now, createId }),
    history: new HistoryService({ database, now, createId }),
  };
}

describe("NoteRepository", () => {
  it("creates, orders, selects, and updates notes atomically", async () => {
    const { repository } = createHarness();
    const first = await repository.create({
      title: "First",
      content: paragraphDocument("one"),
    });
    const second = await repository.create({
      title: "Second",
      content: paragraphDocument("two"),
    });

    expect((await repository.list()).map((note) => note.id)).toEqual([
      second.id,
      first.id,
    ]);
    expect(await repository.getLastOpenNoteId()).toBe(second.id);

    const saved = await repository.save(saveInput(first, "one updated"));
    expect(saved.status).toBe("saved");
    if (saved.status !== "saved") return;

    expect(saved.note.version).toBe(2);
    expect(saved.note.plainTextPreview).toBe("one updated");
    expect(await repository.getLastOpenNoteId()).toBe(first.id);
    expect((await repository.list())[0]?.id).toBe(first.id);
  });

  it("preserves stale writes as conflict copies", async () => {
    const { repository } = createHarness();
    const original = await repository.create({
      title: "Draft",
      content: paragraphDocument("base"),
    });
    const firstSave = await repository.save(saveInput(original, "winner"));
    expect(firstSave.status).toBe("saved");

    const conflict = await repository.save(saveInput(original, "other edit"));
    expect(conflict.status).toBe("conflict");
    if (conflict.status !== "conflict") return;

    expect(conflict.currentNote.version).toBe(2);
    expect(conflict.currentNote.plainTextPreview).toBe("winner");
    expect(conflict.conflictNote.id).not.toBe(original.id);
    expect(conflict.conflictNote.title).toBe("Draft (conflict copy)");
    expect(conflict.conflictNote.plainTextPreview).toBe("other edit");
    expect(await repository.list()).toHaveLength(2);
  });

  it("deletes a note and all of its revisions in one transaction", async () => {
    const { repository, history } = createHarness();
    const deleted = await repository.create({ title: "Delete me" });
    const retained = await repository.create({ title: "Keep me" });
    await history.checkpoint(deleted.id, "session-start");
    await history.checkpoint(deleted.id, "idle");

    expect(await repository.delete(deleted.id)).toBe(true);
    expect(await repository.get(deleted.id)).toBeUndefined();
    expect(await history.list(deleted.id)).toEqual([]);
    expect(await repository.getLastOpenNoteId()).toBe(retained.id);
  });

  it("replaces all stores atomically and restores default metadata on clear", async () => {
    const { repository, history } = createHarness();
    const local = await repository.create({ title: "Local" });
    await history.checkpoint(local.id, "session-start");

    const imported = {
      ...local,
      id: "imported",
      title: "Imported",
      version: 8,
    };
    await repository.applySnapshot(
      {
        notes: [imported],
        revisions: [],
        settings: { version: 1, theme: "dark" },
        lastOpenNoteId: imported.id,
      },
      "replace",
    );

    expect((await repository.list()).map((note) => note.id)).toEqual([
      imported.id,
    ]);
    expect(await repository.getSettings()).toEqual({
      version: 1,
      theme: "dark",
    });
    expect(await history.list(local.id)).toEqual([]);

    await repository.clearAll();
    expect(await repository.getSnapshot()).toEqual({
      notes: [],
      revisions: [],
      settings: DEFAULT_SETTINGS,
      lastOpenNoteId: null,
    });
  });
});
