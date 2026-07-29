import { deleteDB, openDB, type IDBPDatabase } from "idb";

import { DEFAULT_SETTINGS } from "../domain/defaults";
import {
  AUTONOTES_DATABASE_NAME,
  AUTONOTES_DATABASE_VERSION,
  type AutoNotesDatabaseSchema,
} from "./schema";

let databasePromise: Promise<IDBPDatabase<AutoNotesDatabaseSchema>> | undefined;

export function openAutoNotesDatabase(): Promise<
  IDBPDatabase<AutoNotesDatabaseSchema>
> {
  databasePromise ??= openDB<AutoNotesDatabaseSchema>(
    AUTONOTES_DATABASE_NAME,
    AUTONOTES_DATABASE_VERSION,
    {
      upgrade(database, oldVersion, _newVersion, transaction) {
        if (oldVersion >= 1) return;

        const notes = database.createObjectStore("notes", {
          keyPath: "id",
        });
        notes.createIndex("by-updated-at", "updatedAt");

        const revisions = database.createObjectStore("revisions", {
          keyPath: "id",
        });
        revisions.createIndex("by-note-id", "noteId");
        revisions.createIndex("by-note-created-at", ["noteId", "createdAt"]);

        const meta = database.createObjectStore("meta", {
          keyPath: "key",
        });
        void meta.put({ key: "schemaVersion", value: 1 });
        void meta.put({ key: "settings", value: DEFAULT_SETTINGS });
        void meta.put({ key: "lastOpenNoteId", value: null });

        transaction.onabort = () => {
          database.close();
        };
      },
      blocking() {
        const activeDatabase = databasePromise;
        databasePromise = undefined;
        void activeDatabase?.then((database) => {
          database.close();
        });
      },
      terminated() {
        databasePromise = undefined;
      },
    },
  );

  return databasePromise;
}

export async function closeAutoNotesDatabase(): Promise<void> {
  const database = await databasePromise;
  database?.close();
  databasePromise = undefined;
}

export async function resetAutoNotesDatabaseForTests(): Promise<void> {
  await closeAutoNotesDatabase();
  await deleteDB(AUTONOTES_DATABASE_NAME);
}
