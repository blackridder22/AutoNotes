import type { DBSchema } from "idb";

import type { AppSettings, NoteDocument, NoteRevision } from "../domain/types";

export const AUTONOTES_DATABASE_NAME = "autonotes";
export const AUTONOTES_DATABASE_VERSION = 1;

export type MetaRecord =
  | { key: "settings"; value: AppSettings }
  | { key: "schemaVersion"; value: 1 }
  | { key: "lastOpenNoteId"; value: string | null };

export interface AutoNotesDatabaseSchema extends DBSchema {
  notes: {
    key: string;
    value: NoteDocument;
    indexes: {
      "by-updated-at": number;
    };
  };
  revisions: {
    key: string;
    value: NoteRevision;
    indexes: {
      "by-note-id": string;
      "by-note-created-at": [string, number];
    };
  };
  meta: {
    key: MetaRecord["key"];
    value: MetaRecord;
  };
}
