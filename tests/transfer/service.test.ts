import type { DataSnapshot, SnapshotMode } from "../../src/domain/types";
import {
  TransferService,
  type TransferRepository,
} from "../../src/features/transfer/service";
import { serializeBackup } from "../../src/features/transfer/backup";
import {
  createBackup,
  createNote,
  createRevision,
  createSettings,
} from "./fixtures";

class RepositoryStub implements TransferRepository {
  applied: { snapshot: DataSnapshot; mode: SnapshotMode } | null = null;

  constructor(private snapshot: DataSnapshot) {}

  getSnapshot(): Promise<DataSnapshot> {
    return Promise.resolve(this.snapshot);
  }

  applySnapshot(snapshot: DataSnapshot, mode: SnapshotMode): Promise<void> {
    this.applied = { snapshot, mode };
    this.snapshot = snapshot;
    return Promise.resolve();
  }
}

describe("TransferService", () => {
  it("exports the repository snapshot with app metadata", async () => {
    const repository = new RepositoryStub({
      notes: [createNote()],
      revisions: [createRevision()],
      settings: createSettings(),
      lastOpenNoteId: "note-1",
    });
    const service = new TransferService(repository, {
      appVersion: "2.0.0",
      exportedAt: () => 9_000,
    });

    await expect(service.createBackup()).resolves.toMatchObject({
      appVersion: "2.0.0",
      exportedAt: 9_000,
      notes: [{ id: "note-1" }],
    });
  });

  it("previews parsed input against current local records", async () => {
    const repository = new RepositoryStub({
      notes: [createNote({ updatedAt: 999 })],
      revisions: [createRevision({ createdAt: 999 })],
      settings: createSettings(),
      lastOpenNoteId: "note-1",
    });
    const service = new TransferService(repository, { appVersion: "0.1.0" });

    const prepared = await service.prepareImport(
      serializeBackup(createBackup()),
    );
    expect(prepared.preview.notes.identical).toBe(1);
    expect(prepared.preview.revisions.identical).toBe(1);
  });

  it("keeps the current selection when merging", async () => {
    const repository = new RepositoryStub({
      notes: [createNote({ id: "local" })],
      revisions: [],
      settings: createSettings(),
      lastOpenNoteId: "local",
    });
    const service = new TransferService(repository, { appVersion: "0.1.0" });
    const result = await service.applyImport(createBackup(), "merge");

    expect(result.lastOpenNoteId).toBe("local");
    expect(repository.applied).toMatchObject({
      mode: "merge",
      snapshot: {
        lastOpenNoteId: "local",
      },
    });
  });

  it("selects the newest imported note when replacing", async () => {
    const repository = new RepositoryStub({
      notes: [createNote({ id: "local" })],
      revisions: [],
      settings: createSettings(),
      lastOpenNoteId: "local",
    });
    const service = new TransferService(repository, { appVersion: "0.1.0" });
    const backup = createBackup({
      notes: [
        createNote({ id: "older", updatedAt: 100 }),
        createNote({ id: "newer", updatedAt: 200 }),
      ],
      revisions: [],
    });

    const result = await service.applyImport(backup, "replace");
    expect(result.lastOpenNoteId).toBe("newer");
    expect(repository.applied).toMatchObject({
      mode: "replace",
      snapshot: {
        notes: [{ id: "older" }, { id: "newer" }],
        lastOpenNoteId: "newer",
      },
    });
  });
});
