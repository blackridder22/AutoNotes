import type {
  AppSettings,
  BackupV1,
  JSONContent,
  NoteDocument,
  NoteRevision,
} from "../../src/domain/types";

export function paragraphDocument(text: string): JSONContent {
  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        ...(text
          ? {
              content: [
                {
                  type: "text",
                  text,
                },
              ],
            }
          : {}),
      },
    ],
  };
}

export function createNote(
  overrides: Partial<NoteDocument> = {},
): NoteDocument {
  return {
    id: "note-1",
    title: "First note",
    content: paragraphDocument("Hello"),
    plainTextPreview: "Hello",
    wordCount: 1,
    createdAt: 100,
    updatedAt: 200,
    version: 2,
    ...overrides,
  };
}

export function createRevision(
  overrides: Partial<NoteRevision> = {},
): NoteRevision {
  return {
    id: "revision-1",
    noteId: "note-1",
    title: "First note",
    content: paragraphDocument("Earlier"),
    createdAt: 150,
    noteVersion: 1,
    reason: "idle",
    isSafety: false,
    ...overrides,
  };
}

export function createSettings(
  overrides: Partial<AppSettings> = {},
): AppSettings {
  return {
    version: 1,
    theme: "system",
    ...overrides,
  };
}

export function createBackup(overrides: Partial<BackupV1> = {}): BackupV1 {
  return {
    format: "autonotes",
    schemaVersion: 1,
    appVersion: "0.1.0",
    exportedAt: 1_000,
    notes: [createNote()],
    revisions: [createRevision()],
    settings: createSettings(),
    ...overrides,
  };
}
