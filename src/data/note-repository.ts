import type { IDBPDatabase } from "idb";

import {
  createEmptyDocument,
  createPlainTextPreview,
  DEFAULT_SETTINGS,
  getPlainText,
  getWordCount,
} from "../domain";
import type {
  AppSettings,
  DataSnapshot,
  JSONContent,
  NoteDocument,
  NoteRevision,
  SnapshotMode,
} from "../domain/types";
import { openAutoNotesDatabase } from "./database";
import type { LiveEventPublisher } from "./live-channel";
import type { AutoNotesDatabaseSchema, MetaRecord } from "./schema";

export interface CreateNoteInput {
  title?: string;
  content?: JSONContent;
  plainTextPreview?: string;
  wordCount?: number;
}

export interface SaveNoteInput {
  id: string;
  baseVersion: number;
  title: string;
  content: JSONContent;
  plainTextPreview: string;
  wordCount: number;
}

export type SaveResult =
  | {
      status: "saved";
      note: NoteDocument;
    }
  | {
      status: "conflict";
      currentNote: NoteDocument;
      conflictNote: NoteDocument;
    }
  | {
      status: "missing";
      noteId: string;
    };

export interface StorageStats {
  noteCount: number;
  revisionCount: number;
  approximateBytes: number;
}

export interface NoteRepositoryOptions {
  database?:
    | IDBPDatabase<AutoNotesDatabaseSchema>
    | Promise<IDBPDatabase<AutoNotesDatabaseSchema>>;
  liveEvents?: LiveEventPublisher;
  now?: () => number;
  createId?: () => string;
}

function normalizeTitle(title: string): string {
  return title.trim() || "Untitled";
}

export class NoteRepository {
  private readonly database: Promise<IDBPDatabase<AutoNotesDatabaseSchema>>;
  private readonly liveEvents: LiveEventPublisher | undefined;
  private readonly now: () => number;
  private readonly createId: () => string;

  constructor(options: NoteRepositoryOptions = {}) {
    this.database = options.database
      ? Promise.resolve(options.database)
      : openAutoNotesDatabase();
    this.liveEvents = options.liveEvents;
    this.now = options.now ?? Date.now;
    this.createId = options.createId ?? (() => crypto.randomUUID());
  }

  async create(input: CreateNoteInput = {}): Promise<NoteDocument> {
    const database = await this.database;
    const createdAt = this.now();
    const content = input.content ?? createEmptyDocument();
    const fullText = getPlainText(content);
    const note: NoteDocument = {
      id: this.createId(),
      title: normalizeTitle(input.title ?? "Untitled"),
      content,
      plainTextPreview:
        input.plainTextPreview ?? createPlainTextPreview(fullText),
      wordCount: input.wordCount ?? getWordCount(fullText),
      createdAt,
      updatedAt: createdAt,
      version: 1,
    };

    const transaction = database.transaction(["notes", "meta"], "readwrite");
    await Promise.all([
      transaction.objectStore("notes").add(note),
      transaction
        .objectStore("meta")
        .put({ key: "lastOpenNoteId", value: note.id }),
    ]);
    await transaction.done;

    this.liveEvents?.publish({
      type: "note-changed",
      noteId: note.id,
      version: note.version,
    });
    return note;
  }

  async get(noteId: string): Promise<NoteDocument | undefined> {
    const database = await this.database;
    return database.get("notes", noteId);
  }

  async list(): Promise<NoteDocument[]> {
    const database = await this.database;
    const notes = await database.getAllFromIndex("notes", "by-updated-at");
    notes.reverse();
    return notes;
  }

  async save(input: SaveNoteInput): Promise<SaveResult> {
    const database = await this.database;
    const transaction = database.transaction(["notes", "meta"], "readwrite");
    const notes = transaction.objectStore("notes");
    const current = await notes.get(input.id);

    if (!current) {
      await transaction.done;
      return { status: "missing", noteId: input.id };
    }

    const updatedAt = this.now();
    if (current.version !== input.baseVersion) {
      const conflictNote: NoteDocument = {
        id: this.createId(),
        title: `${normalizeTitle(input.title)} (conflict copy)`,
        content: input.content,
        plainTextPreview: input.plainTextPreview,
        wordCount: input.wordCount,
        createdAt: updatedAt,
        updatedAt,
        version: 1,
      };

      await notes.add(conflictNote);
      await transaction.done;
      this.liveEvents?.publish({
        type: "conflict-created",
        originalNoteId: input.id,
        conflictNoteId: conflictNote.id,
      });
      this.liveEvents?.publish({
        type: "note-changed",
        noteId: conflictNote.id,
        version: conflictNote.version,
      });
      return {
        status: "conflict",
        currentNote: current,
        conflictNote,
      };
    }

    const note: NoteDocument = {
      ...current,
      title: normalizeTitle(input.title),
      content: input.content,
      plainTextPreview: input.plainTextPreview,
      wordCount: input.wordCount,
      updatedAt,
      version: current.version + 1,
    };

    await Promise.all([
      notes.put(note),
      transaction
        .objectStore("meta")
        .put({ key: "lastOpenNoteId", value: note.id }),
    ]);
    await transaction.done;
    this.liveEvents?.publish({
      type: "note-changed",
      noteId: note.id,
      version: note.version,
    });
    return { status: "saved", note };
  }

  async delete(noteId: string): Promise<boolean> {
    const database = await this.database;
    const transaction = database.transaction(
      ["notes", "revisions", "meta"],
      "readwrite",
    );
    const notes = transaction.objectStore("notes");
    const existing = await notes.get(noteId);
    if (!existing) {
      await transaction.done;
      return false;
    }

    await notes.delete(noteId);

    const revisions = transaction.objectStore("revisions");
    const revisionIndex = revisions.index("by-note-id");
    let revisionCursor = await revisionIndex.openKeyCursor(noteId);
    while (revisionCursor) {
      await revisions.delete(revisionCursor.primaryKey);
      revisionCursor = await revisionCursor.continue();
    }

    const meta = transaction.objectStore("meta");
    const lastOpenRecord = await meta.get("lastOpenNoteId");
    if (lastOpenRecord?.value === noteId) {
      const nextNote = await notes
        .index("by-updated-at")
        .openCursor(null, "prev");
      await meta.put({
        key: "lastOpenNoteId",
        value: nextNote?.value.id ?? null,
      });
    }

    await transaction.done;
    this.liveEvents?.publish({ type: "note-deleted", noteId });
    return true;
  }

  async getSettings(): Promise<AppSettings> {
    const database = await this.database;
    const record = await database.get("meta", "settings");
    if (record?.key !== "settings") return { ...DEFAULT_SETTINGS };
    return record.value;
  }

  async setSettings(settings: AppSettings): Promise<void> {
    const database = await this.database;
    await database.put("meta", { key: "settings", value: settings });
    this.liveEvents?.publish({ type: "settings-changed" });
  }

  async getLastOpenNoteId(): Promise<string | null> {
    const database = await this.database;
    const record = await database.get("meta", "lastOpenNoteId");
    if (record?.key !== "lastOpenNoteId") return null;
    return record.value;
  }

  async setLastOpenNoteId(noteId: string | null): Promise<void> {
    const database = await this.database;
    const transaction = database.transaction(["notes", "meta"], "readwrite");

    if (noteId && !(await transaction.objectStore("notes").get(noteId))) {
      transaction.abort();
      try {
        await transaction.done;
      } catch {
        // The deliberate abort keeps a stale note id out of metadata.
      }
      throw new Error(`Cannot select missing note "${noteId}".`);
    }

    await transaction
      .objectStore("meta")
      .put({ key: "lastOpenNoteId", value: noteId });
    await transaction.done;
  }

  async getSnapshot(): Promise<DataSnapshot> {
    const database = await this.database;
    const transaction = database.transaction(
      ["notes", "revisions", "meta"],
      "readonly",
    );
    const [notes, revisions, settingsRecord, lastOpenRecord] =
      await Promise.all([
        transaction.objectStore("notes").getAll(),
        transaction.objectStore("revisions").getAll(),
        transaction.objectStore("meta").get("settings"),
        transaction.objectStore("meta").get("lastOpenNoteId"),
      ]);
    await transaction.done;

    return {
      notes,
      revisions,
      settings:
        settingsRecord?.key === "settings"
          ? settingsRecord.value
          : { ...DEFAULT_SETTINGS },
      lastOpenNoteId:
        lastOpenRecord?.key === "lastOpenNoteId" ? lastOpenRecord.value : null,
    };
  }

  async applySnapshot(
    snapshot: DataSnapshot,
    mode: SnapshotMode,
  ): Promise<void> {
    const database = await this.database;
    const transaction = database.transaction(
      ["notes", "revisions", "meta"],
      "readwrite",
    );
    const notes = transaction.objectStore("notes");
    const revisions = transaction.objectStore("revisions");
    const meta = transaction.objectStore("meta");

    if (mode === "replace") {
      await Promise.all([notes.clear(), revisions.clear(), meta.clear()]);
    }

    for (const note of snapshot.notes) {
      await notes.put(note);
    }
    for (const revision of snapshot.revisions) {
      await revisions.put(revision);
    }

    await Promise.all([
      meta.put({ key: "schemaVersion", value: 1 }),
      meta.put({ key: "settings", value: snapshot.settings }),
      meta.put({
        key: "lastOpenNoteId",
        value: snapshot.lastOpenNoteId,
      }),
    ]);
    await transaction.done;
    this.liveEvents?.publish({ type: "data-reset" });
  }

  async clearAll(): Promise<void> {
    const database = await this.database;
    const transaction = database.transaction(
      ["notes", "revisions", "meta"],
      "readwrite",
    );
    const notes = transaction.objectStore("notes");
    const revisions = transaction.objectStore("revisions");
    const meta = transaction.objectStore("meta");

    await Promise.all([notes.clear(), revisions.clear(), meta.clear()]);
    await Promise.all([
      meta.put({ key: "schemaVersion", value: 1 }),
      meta.put({ key: "settings", value: { ...DEFAULT_SETTINGS } }),
      meta.put({ key: "lastOpenNoteId", value: null }),
    ]);
    await transaction.done;
    this.liveEvents?.publish({ type: "data-reset" });
  }

  async getStorageStats(): Promise<StorageStats> {
    const snapshot = await this.getSnapshot();
    return {
      noteCount: snapshot.notes.length,
      revisionCount: snapshot.revisions.length,
      approximateBytes: JSON.stringify(snapshot).length * 2,
    };
  }

  async putRevision(revision: NoteRevision): Promise<void> {
    const database = await this.database;
    await database.put("revisions", revision);
  }
}

export function isMetaRecord<Key extends MetaRecord["key"]>(
  record: MetaRecord | undefined,
  key: Key,
): record is Extract<MetaRecord, { key: Key }> {
  return record?.key === key;
}
