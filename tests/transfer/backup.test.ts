import {
  BackupValidationError,
  backupFileName,
  createBackupV1,
  decodeBackupValue,
  parseBackupJson,
  serializeBackup,
} from "../../src/features/transfer/backup";
import {
  createBackup,
  createNote,
  createRevision,
  createSettings,
} from "./fixtures";

describe("AutoNotes backups", () => {
  it("creates and round-trips a formatted v1 backup", () => {
    const backup = createBackupV1(
      {
        notes: [createNote()],
        revisions: [createRevision()],
        settings: createSettings({ theme: "dark" }),
      },
      "1.2.3",
      5_000,
    );

    const source = serializeBackup(backup);
    expect(source.endsWith("\n")).toBe(true);
    expect(parseBackupJson(source)).toEqual(backup);
  });

  it("rejects malformed JSON with an actionable validation error", () => {
    expect(() => parseBackupJson("{")).toThrow(BackupValidationError);
    expect(() => parseBackupJson("{")).toThrow("Backup is not valid JSON");
  });

  it("rejects future backup schemas before reading their payload", () => {
    expect(() =>
      decodeBackupValue({
        ...createBackup(),
        schemaVersion: 2,
      }),
    ).toThrow("newer than supported schema 1");
  });

  it("rejects duplicate ids and orphaned revisions", () => {
    const duplicate = createNote({ id: "note-1", title: "Duplicate" });
    expect(() =>
      decodeBackupValue(
        createBackup({
          notes: [createNote(), duplicate],
        }),
      ),
    ).toThrow('Duplicate id "note-1"');

    expect(() =>
      decodeBackupValue(
        createBackup({
          revisions: [createRevision({ noteId: "missing-note" })],
        }),
      ),
    ).toThrow('references missing note "missing-note"');
  });

  it("rejects invalid editor JSON and unsupported settings versions", () => {
    expect(() =>
      decodeBackupValue({
        ...createBackup(),
        notes: [
          {
            ...createNote(),
            content: { type: "paragraph" },
          },
        ],
      }),
    ).toThrow('root editor node type to be "doc"');

    expect(() =>
      decodeBackupValue({
        ...createBackup(),
        settings: { version: 2, theme: "dark" },
      }),
    ).toThrow('Unsupported settings version "2"');
  });

  it("rejects unknown schema fields instead of silently dropping them", () => {
    expect(() =>
      decodeBackupValue({
        ...createBackup(),
        notes: [
          {
            ...createNote(),
            content: {
              type: "doc",
              content: [
                {
                  type: "paragraph",
                  unsupportedPayload: "would otherwise be lost",
                },
              ],
            },
          },
        ],
      }),
    ).toThrow('Unsupported property "unsupportedPayload"');
  });

  it("uses a portable timestamped backup file name", () => {
    expect(backupFileName(Date.UTC(2026, 6, 25, 10, 20, 30))).toBe(
      "autonotes-2026-07-25T10-20-30-000Z.autonotes.json",
    );
  });
});
