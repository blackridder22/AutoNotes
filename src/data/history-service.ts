import type { IDBPDatabase } from "idb";

import {
  createPlainTextPreview,
  getPlainText,
  getWordCount,
} from "../domain/content";
import type {
  NoteDocument,
  NoteRevision,
  RevisionReason,
} from "../domain/types";
import { openAutoNotesDatabase } from "./database";
import type { LiveEventPublisher } from "./live-channel";
import type { AutoNotesDatabaseSchema } from "./schema";

export const AUTOMATIC_REVISION_LIMIT = 100;

export interface HistoryServiceOptions {
  database?:
    | IDBPDatabase<AutoNotesDatabaseSchema>
    | Promise<IDBPDatabase<AutoNotesDatabaseSchema>>;
  liveEvents?: LiveEventPublisher;
  now?: () => number;
  createId?: () => string;
}

function isSafetyReason(reason: RevisionReason): boolean {
  return reason === "pre-restore" || reason === "pre-backup-replace";
}

export class HistoryService {
  private readonly database: Promise<IDBPDatabase<AutoNotesDatabaseSchema>>;
  private readonly liveEvents: LiveEventPublisher | undefined;
  private readonly now: () => number;
  private readonly createId: () => string;

  constructor(options: HistoryServiceOptions = {}) {
    this.database = options.database
      ? Promise.resolve(options.database)
      : openAutoNotesDatabase();
    this.liveEvents = options.liveEvents;
    this.now = options.now ?? Date.now;
    this.createId = options.createId ?? (() => crypto.randomUUID());
  }

  async checkpoint(
    noteId: string,
    reason: RevisionReason,
  ): Promise<NoteRevision | undefined> {
    const database = await this.database;
    const transaction = database.transaction(
      ["notes", "revisions"],
      "readwrite",
    );
    const note = await transaction.objectStore("notes").get(noteId);
    if (!note) {
      await transaction.done;
      return undefined;
    }

    const revision = this.createRevision(note, reason);
    const revisions = transaction.objectStore("revisions");
    await revisions.add(revision);
    if (!revision.isSafety) {
      const automaticRevisions = (
        await revisions.index("by-note-id").getAll(noteId)
      )
        .filter((candidate) => !candidate.isSafety)
        .sort(
          (left, right) =>
            right.createdAt - left.createdAt || right.id.localeCompare(left.id),
        );
      for (const stale of automaticRevisions.slice(AUTOMATIC_REVISION_LIMIT)) {
        await revisions.delete(stale.id);
      }
    }
    await transaction.done;
    return revision;
  }

  async list(noteId: string): Promise<NoteRevision[]> {
    const database = await this.database;
    const revisions = await database.getAllFromIndex(
      "revisions",
      "by-note-id",
      noteId,
    );
    return revisions.sort(
      (left, right) =>
        right.createdAt - left.createdAt || right.id.localeCompare(left.id),
    );
  }

  async prune(
    noteId: string,
    limit = AUTOMATIC_REVISION_LIMIT,
  ): Promise<number> {
    if (!Number.isInteger(limit) || limit < 0) {
      throw new RangeError("Revision limit must be a non-negative integer.");
    }

    const database = await this.database;
    const transaction = database.transaction("revisions", "readwrite");
    const revisions = transaction.objectStore("revisions");
    const automaticRevisions = (
      await revisions.index("by-note-id").getAll(noteId)
    )
      .filter((revision) => !revision.isSafety)
      .sort(
        (left, right) =>
          right.createdAt - left.createdAt || right.id.localeCompare(left.id),
      );
    const stale = automaticRevisions.slice(limit);
    for (const revision of stale) {
      await revisions.delete(revision.id);
    }
    await transaction.done;
    return stale.length;
  }

  async restore(
    noteId: string,
    revisionId: string,
  ): Promise<NoteDocument | undefined> {
    const database = await this.database;
    const transaction = database.transaction(
      ["notes", "revisions", "meta"],
      "readwrite",
    );
    const notes = transaction.objectStore("notes");
    const revisions = transaction.objectStore("revisions");
    const [current, target] = await Promise.all([
      notes.get(noteId),
      revisions.get(revisionId),
    ]);

    if (!current || !target || target.noteId !== noteId) {
      await transaction.done;
      return undefined;
    }

    const safetyRevision = this.createRevision(current, "pre-restore");
    const plainText = getPlainText(target.content);
    const restored: NoteDocument = {
      ...current,
      title: target.title,
      content: target.content,
      plainTextPreview: createPlainTextPreview(plainText),
      wordCount: getWordCount(plainText),
      updatedAt: this.now(),
      version: current.version + 1,
    };

    await Promise.all([
      revisions.add(safetyRevision),
      notes.put(restored),
      transaction
        .objectStore("meta")
        .put({ key: "lastOpenNoteId", value: restored.id }),
    ]);
    await transaction.done;
    this.liveEvents?.publish({
      type: "note-changed",
      noteId: restored.id,
      version: restored.version,
    });
    return restored;
  }

  private createRevision(
    note: NoteDocument,
    reason: RevisionReason,
  ): NoteRevision {
    return {
      id: this.createId(),
      noteId: note.id,
      title: note.title,
      content: note.content,
      createdAt: this.now(),
      noteVersion: note.version,
      reason,
      isSafety: isSafetyReason(reason),
    };
  }
}
