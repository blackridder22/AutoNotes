import type {
  AppSettings,
  BackupV1,
  JSONContent,
  NoteDocument,
  NoteRevision,
  RevisionReason,
} from "../../domain/types";

export const BACKUP_FORMAT = "autonotes";
export const CURRENT_BACKUP_SCHEMA_VERSION = 1;
export const MAX_BACKUP_JSON_LENGTH = 50 * 1024 * 1024;

const JSON_CONTENT_KEYS = new Set([
  "type",
  "attrs",
  "content",
  "marks",
  "text",
]);
const MARK_KEYS = new Set(["type", "attrs"]);
const NOTE_KEYS = new Set([
  "id",
  "title",
  "content",
  "plainTextPreview",
  "wordCount",
  "createdAt",
  "updatedAt",
  "version",
]);
const REVISION_KEYS = new Set([
  "id",
  "noteId",
  "title",
  "content",
  "createdAt",
  "noteVersion",
  "reason",
  "isSafety",
]);
const SETTINGS_KEYS = new Set(["version", "theme"]);
const BACKUP_KEYS = new Set([
  "format",
  "schemaVersion",
  "appVersion",
  "exportedAt",
  "notes",
  "revisions",
  "settings",
]);

type JsonValue =
  boolean | number | string | null | JsonValue[] | { [key: string]: JsonValue };

export interface TransferSnapshot {
  notes: NoteDocument[];
  revisions: NoteRevision[];
  settings: AppSettings;
}

export interface BackupMigration {
  readonly from: number;
  readonly to: number;
  migrate(value: unknown): unknown;
}

/*
 * Future schema changes add one adjacent step here, for example 1 -> 2.
 * decodeBackupValue walks every step in order and never guesses at a shape.
 */
const BACKUP_MIGRATIONS: readonly BackupMigration[] = [];

export class BackupValidationError extends Error {
  constructor(
    message: string,
    readonly path = "$",
  ) {
    super(`${path}: ${message}`);
    this.name = "BackupValidationError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readRecord(value: unknown, path: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new BackupValidationError("Expected an object.", path);
  }
  return value;
}

function assertOnlyKeys(
  value: Record<string, unknown>,
  keys: ReadonlySet<string>,
  path: string,
): void {
  const unsupportedKey = Object.keys(value).find((key) => !keys.has(key));
  if (unsupportedKey) {
    throw new BackupValidationError(
      `Unsupported property "${unsupportedKey}".`,
      `${path}.${unsupportedKey}`,
    );
  }
}

function readArray(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new BackupValidationError("Expected an array.", path);
  }
  return value;
}

function readString(value: unknown, path: string): string {
  if (typeof value !== "string") {
    throw new BackupValidationError("Expected a string.", path);
  }
  return value;
}

function readNonEmptyString(value: unknown, path: string): string {
  const result = readString(value, path);
  if (!result.trim()) {
    throw new BackupValidationError("Expected a non-empty string.", path);
  }
  return result;
}

function readInteger(value: unknown, path: string, minimum: number): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < minimum
  ) {
    throw new BackupValidationError(
      `Expected a safe integer greater than or equal to ${minimum}.`,
      path,
    );
  }
  return value;
}

function readBoolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") {
    throw new BackupValidationError("Expected a boolean.", path);
  }
  return value;
}

function readJsonValue(value: unknown, path: string, depth = 0): JsonValue {
  if (depth > 100) {
    throw new BackupValidationError(
      "JSON nesting exceeds the supported depth.",
      path,
    );
  }

  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return value;
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new BackupValidationError("Expected a finite number.", path);
    }
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item, index) =>
      readJsonValue(item, `${path}[${index}]`, depth + 1),
    );
  }

  if (isRecord(value)) {
    const result: Record<string, JsonValue> = {};
    for (const [key, item] of Object.entries(value)) {
      if (key === "__proto__" || key === "prototype" || key === "constructor") {
        throw new BackupValidationError(
          `Unsafe JSON property "${key}".`,
          `${path}.${key}`,
        );
      }
      result[key] = readJsonValue(item, `${path}.${key}`, depth + 1);
    }
    return result;
  }

  throw new BackupValidationError("Expected JSON-compatible data.", path);
}

function readAttributes(
  value: unknown,
  path: string,
): Record<string, JsonValue> {
  const attributes = readJsonValue(value, path);
  if (!isRecord(attributes)) {
    throw new BackupValidationError("Expected an attributes object.", path);
  }
  return attributes;
}

function readJsonContent(value: unknown, path: string, depth = 0): JSONContent {
  if (depth > 100) {
    throw new BackupValidationError(
      "Editor document nesting exceeds the supported depth.",
      path,
    );
  }

  const input = readRecord(value, path);
  assertOnlyKeys(input, JSON_CONTENT_KEYS, path);
  const result: JSONContent = {
    type: readNonEmptyString(input.type, `${path}.type`),
  };

  if (input.text !== undefined) {
    result.text = readString(input.text, `${path}.text`);
  }

  if (input.attrs !== undefined) {
    result.attrs = readAttributes(input.attrs, `${path}.attrs`);
  }

  if (input.content !== undefined) {
    result.content = readArray(input.content, `${path}.content`).map(
      (child, index) =>
        readJsonContent(child, `${path}.content[${index}]`, depth + 1),
    );
  }

  if (input.marks !== undefined) {
    result.marks = readArray(input.marks, `${path}.marks`).map(
      (mark, index) => {
        const markPath = `${path}.marks[${index}]`;
        const markInput = readRecord(mark, markPath);
        assertOnlyKeys(markInput, MARK_KEYS, markPath);
        const parsedMark: {
          type: string;
          attrs?: Record<string, JsonValue>;
        } = {
          type: readNonEmptyString(markInput.type, `${markPath}.type`),
        };

        if (markInput.attrs !== undefined) {
          parsedMark.attrs = readAttributes(
            markInput.attrs,
            `${markPath}.attrs`,
          );
        }
        return parsedMark;
      },
    );
  }

  return result;
}

function readDocument(value: unknown, path: string): JSONContent {
  const content = readJsonContent(value, path);
  if (content.type !== "doc") {
    throw new BackupValidationError(
      'Expected the root editor node type to be "doc".',
      `${path}.type`,
    );
  }
  return content;
}

function readRevisionReason(value: unknown, path: string): RevisionReason {
  const reason = readString(value, path);
  if (
    reason === "session-start" ||
    reason === "idle" ||
    reason === "periodic" ||
    reason === "pre-restore" ||
    reason === "pre-backup-replace"
  ) {
    return reason;
  }

  throw new BackupValidationError(
    `Unsupported revision reason "${reason}".`,
    path,
  );
}

function readNote(value: unknown, path: string): NoteDocument {
  const input = readRecord(value, path);
  assertOnlyKeys(input, NOTE_KEYS, path);
  return {
    id: readNonEmptyString(input.id, `${path}.id`),
    title: readString(input.title, `${path}.title`),
    content: readDocument(input.content, `${path}.content`),
    plainTextPreview: readString(
      input.plainTextPreview,
      `${path}.plainTextPreview`,
    ),
    wordCount: readInteger(input.wordCount, `${path}.wordCount`, 0),
    createdAt: readInteger(input.createdAt, `${path}.createdAt`, 0),
    updatedAt: readInteger(input.updatedAt, `${path}.updatedAt`, 0),
    version: readInteger(input.version, `${path}.version`, 1),
  };
}

function readRevision(value: unknown, path: string): NoteRevision {
  const input = readRecord(value, path);
  assertOnlyKeys(input, REVISION_KEYS, path);
  return {
    id: readNonEmptyString(input.id, `${path}.id`),
    noteId: readNonEmptyString(input.noteId, `${path}.noteId`),
    title: readString(input.title, `${path}.title`),
    content: readDocument(input.content, `${path}.content`),
    createdAt: readInteger(input.createdAt, `${path}.createdAt`, 0),
    noteVersion: readInteger(input.noteVersion, `${path}.noteVersion`, 1),
    reason: readRevisionReason(input.reason, `${path}.reason`),
    isSafety: readBoolean(input.isSafety, `${path}.isSafety`),
  };
}

function readSettings(value: unknown, path: string): AppSettings {
  const input = readRecord(value, path);
  assertOnlyKeys(input, SETTINGS_KEYS, path);
  const version = readInteger(input.version, `${path}.version`, 1);
  if (version !== 1) {
    throw new BackupValidationError(
      `Unsupported settings version "${version}".`,
      `${path}.version`,
    );
  }
  const theme = readString(input.theme, `${path}.theme`);
  if (theme !== "system" && theme !== "light" && theme !== "dark") {
    throw new BackupValidationError(
      `Unsupported theme "${theme}".`,
      `${path}.theme`,
    );
  }

  return {
    version: 1,
    theme,
  };
}

function assertUniqueIds(
  values: ReadonlyArray<{ id: string }>,
  path: string,
): void {
  const ids = new Set<string>();
  values.forEach((value, index) => {
    if (ids.has(value.id)) {
      throw new BackupValidationError(
        `Duplicate id "${value.id}".`,
        `${path}[${index}].id`,
      );
    }
    ids.add(value.id);
  });
}

export function validateBackupV1(value: unknown): BackupV1 {
  const input = readRecord(value, "$");
  assertOnlyKeys(input, BACKUP_KEYS, "$");
  const format = readString(input.format, "$.format");
  if (format !== BACKUP_FORMAT) {
    throw new BackupValidationError(
      `Expected backup format "${BACKUP_FORMAT}".`,
      "$.format",
    );
  }

  const schemaVersion = readInteger(input.schemaVersion, "$.schemaVersion", 1);
  if (schemaVersion !== CURRENT_BACKUP_SCHEMA_VERSION) {
    throw new BackupValidationError(
      `Expected schema version ${CURRENT_BACKUP_SCHEMA_VERSION}.`,
      "$.schemaVersion",
    );
  }

  const notes = readArray(input.notes, "$.notes").map((note, index) =>
    readNote(note, `$.notes[${index}]`),
  );
  const revisions = readArray(input.revisions, "$.revisions").map(
    (revision, index) => readRevision(revision, `$.revisions[${index}]`),
  );

  assertUniqueIds(notes, "$.notes");
  assertUniqueIds(revisions, "$.revisions");

  const noteIds = new Set(notes.map((note) => note.id));
  revisions.forEach((revision, index) => {
    if (!noteIds.has(revision.noteId)) {
      throw new BackupValidationError(
        `Revision references missing note "${revision.noteId}".`,
        `$.revisions[${index}].noteId`,
      );
    }
  });

  return {
    format: BACKUP_FORMAT,
    schemaVersion: CURRENT_BACKUP_SCHEMA_VERSION,
    appVersion: readNonEmptyString(input.appVersion, "$.appVersion"),
    exportedAt: readInteger(input.exportedAt, "$.exportedAt", 0),
    notes,
    revisions,
    settings: readSettings(input.settings, "$.settings"),
  };
}

function readSchemaVersion(value: unknown): number {
  const input = readRecord(value, "$");
  const format = readString(input.format, "$.format");
  if (format !== BACKUP_FORMAT) {
    throw new BackupValidationError(
      `Expected backup format "${BACKUP_FORMAT}".`,
      "$.format",
    );
  }
  return readInteger(input.schemaVersion, "$.schemaVersion", 1);
}

export function migrateBackupValue(value: unknown): BackupV1 {
  let migrated: unknown = value;
  let schemaVersion = readSchemaVersion(migrated);

  if (schemaVersion > CURRENT_BACKUP_SCHEMA_VERSION) {
    throw new BackupValidationError(
      `Backup schema ${schemaVersion} is newer than supported schema ${CURRENT_BACKUP_SCHEMA_VERSION}.`,
      "$.schemaVersion",
    );
  }

  while (schemaVersion < CURRENT_BACKUP_SCHEMA_VERSION) {
    const migration = BACKUP_MIGRATIONS.find(
      (candidate) => candidate.from === schemaVersion,
    );
    if (!migration || migration.to !== schemaVersion + 1) {
      throw new BackupValidationError(
        `No migration exists from backup schema ${schemaVersion}.`,
        "$.schemaVersion",
      );
    }

    migrated = migration.migrate(migrated);
    schemaVersion = readSchemaVersion(migrated);
    if (schemaVersion !== migration.to) {
      throw new BackupValidationError(
        `Migration from schema ${migration.from} did not produce schema ${migration.to}.`,
        "$.schemaVersion",
      );
    }
  }

  return validateBackupV1(migrated);
}

export function decodeBackupValue(value: unknown): BackupV1 {
  return migrateBackupValue(value);
}

export function parseBackupJson(source: string): BackupV1 {
  if (source.length > MAX_BACKUP_JSON_LENGTH) {
    throw new BackupValidationError(
      `Backup exceeds the ${MAX_BACKUP_JSON_LENGTH} character limit.`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch (error) {
    const detail = error instanceof Error ? ` ${error.message}` : "";
    throw new BackupValidationError(`Backup is not valid JSON.${detail}`);
  }

  return migrateBackupValue(parsed);
}

export function createBackupV1(
  snapshot: TransferSnapshot,
  appVersion: string,
  exportedAt = Date.now(),
): BackupV1 {
  return validateBackupV1({
    format: BACKUP_FORMAT,
    schemaVersion: CURRENT_BACKUP_SCHEMA_VERSION,
    appVersion,
    exportedAt,
    notes: snapshot.notes,
    revisions: snapshot.revisions,
    settings: snapshot.settings,
  });
}

export function serializeBackup(backup: BackupV1): string {
  return `${JSON.stringify(validateBackupV1(backup), null, 2)}\n`;
}

export function backupFileName(exportedAt: number): string {
  const stamp = new Date(exportedAt).toISOString().replace(/[:.]/gu, "-");
  return `autonotes-${stamp}.autonotes.json`;
}
