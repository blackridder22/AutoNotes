import { afterEach, describe, expect, it } from "vitest";

import {
  AUTOMATIC_REVISION_LIMIT,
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
  let time = 10_000;
  let id = 0;
  const now = () => ++time;
  const createId = () => `history-${++id}`;
  const database = openAutoNotesDatabase();
  return {
    repository: new NoteRepository({ database, now, createId }),
    history: new HistoryService({ database, now, createId }),
  };
}

describe("HistoryService", () => {
  it("keeps only 100 automatic revisions while protecting safety snapshots", async () => {
    const { repository, history } = createHarness();
    const note = await repository.create({ title: "Long session" });

    for (let index = 0; index < AUTOMATIC_REVISION_LIMIT + 5; index += 1) {
      await history.checkpoint(note.id, "periodic");
    }
    await history.checkpoint(note.id, "pre-backup-replace");

    const revisions = await history.list(note.id);
    expect(revisions.filter((revision) => !revision.isSafety)).toHaveLength(
      AUTOMATIC_REVISION_LIMIT,
    );
    expect(revisions.filter((revision) => revision.isSafety)).toHaveLength(1);

    expect(await history.prune(note.id, 2)).toBe(AUTOMATIC_REVISION_LIMIT - 2);
    const pruned = await history.list(note.id);
    expect(pruned.filter((revision) => !revision.isSafety)).toHaveLength(2);
    expect(pruned.filter((revision) => revision.isSafety)).toHaveLength(1);
  });

  it("restores a revision after first making a reversible safety snapshot", async () => {
    const { repository, history } = createHarness();
    const original = await repository.create({
      title: "Original",
      content: paragraphDocument("first version"),
    });
    const revision = await history.checkpoint(original.id, "session-start");
    expect(revision).toBeDefined();

    const saved = await repository.save(
      saveInput(original, "current unsent thought"),
    );
    expect(saved.status).toBe("saved");

    const restored = await history.restore(original.id, revision!.id);
    expect(restored?.version).toBe(3);
    expect(restored?.plainTextPreview).toBe("first version");
    expect(restored?.wordCount).toBe(2);

    const revisions = await history.list(original.id);
    const safety = revisions.find(
      (candidate) => candidate.reason === "pre-restore",
    );
    expect(safety).toBeDefined();
    expect(safety?.noteVersion).toBe(2);

    const undoRestore = await history.restore(original.id, safety!.id);
    expect(undoRestore?.plainTextPreview).toBe("current unsent thought");
  });
});
