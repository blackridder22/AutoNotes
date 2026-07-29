import type { BackupV1, NoteDocument, NoteRevision } from "../../domain/types";
import type { TransferSnapshot } from "./backup";

export type CollisionKind = "new" | "identical" | "conflict";
export type ImportMode = "merge" | "replace";

export interface RecordCollision<T> {
  kind: CollisionKind;
  incoming: T;
  local?: T;
}

export interface CollisionCounts {
  new: number;
  identical: number;
  conflict: number;
}

export interface BackupImportPreview {
  notes: CollisionCounts;
  revisions: CollisionCounts;
  revisionCountRemappedWithConflictingNotes: number;
  settingsWillChange: boolean;
  replace: {
    localNotesRemoved: number;
    localRevisionsRemoved: number;
    incomingNotesWritten: number;
    incomingRevisionsWritten: number;
  };
}

export interface IdRemap {
  from: string;
  to: string;
}

export interface BackupImportPlan {
  mode: ImportMode;
  snapshot: TransferSnapshot;
  preview: BackupImportPreview;
  noteIdRemaps: IdRemap[];
  revisionIdRemaps: IdRemap[];
}

export interface ImportPlanningOptions {
  createId?: () => string;
  now?: () => number;
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }

  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, child]) => [key, canonicalize(child)]),
    );
  }

  return value;
}

export function recordsEqual(left: unknown, right: unknown): boolean {
  return (
    JSON.stringify(canonicalize(left)) === JSON.stringify(canonicalize(right))
  );
}

export function sameNoteContents(
  left: NoteDocument,
  right: NoteDocument,
): boolean {
  return (
    left.title === right.title && recordsEqual(left.content, right.content)
  );
}

export function sameRevisionContents(
  left: NoteRevision,
  right: NoteRevision,
): boolean {
  return (
    left.noteId === right.noteId &&
    left.title === right.title &&
    left.noteVersion === right.noteVersion &&
    left.reason === right.reason &&
    left.isSafety === right.isSafety &&
    recordsEqual(left.content, right.content)
  );
}

export function classifyNoteCollision(
  incoming: NoteDocument,
  local: NoteDocument | undefined,
): RecordCollision<NoteDocument> {
  if (!local) {
    return { kind: "new", incoming };
  }

  return sameNoteContents(incoming, local)
    ? { kind: "identical", incoming, local }
    : { kind: "conflict", incoming, local };
}

export function classifyRevisionCollision(
  incoming: NoteRevision,
  local: NoteRevision | undefined,
): RecordCollision<NoteRevision> {
  if (!local) {
    return { kind: "new", incoming };
  }

  return sameRevisionContents(incoming, local)
    ? { kind: "identical", incoming, local }
    : { kind: "conflict", incoming, local };
}

function countCollisions<T>(
  collisions: ReadonlyArray<RecordCollision<T>>,
): CollisionCounts {
  const counts: CollisionCounts = {
    new: 0,
    identical: 0,
    conflict: 0,
  };
  for (const collision of collisions) {
    counts[collision.kind] += 1;
  }
  return counts;
}

export function previewBackupImport(
  backup: BackupV1,
  local: TransferSnapshot,
): BackupImportPreview {
  const localNotes = new Map(local.notes.map((note) => [note.id, note]));
  const localRevisions = new Map(
    local.revisions.map((revision) => [revision.id, revision]),
  );

  const noteCollisions = backup.notes.map((note) =>
    classifyNoteCollision(note, localNotes.get(note.id)),
  );
  const revisionCollisions = backup.revisions.map((revision) =>
    classifyRevisionCollision(revision, localRevisions.get(revision.id)),
  );
  const conflictingNoteIds = new Set(
    noteCollisions
      .filter((collision) => collision.kind === "conflict")
      .map((collision) => collision.incoming.id),
  );

  return {
    notes: countCollisions(noteCollisions),
    revisions: countCollisions(revisionCollisions),
    revisionCountRemappedWithConflictingNotes: backup.revisions.filter(
      (revision) => conflictingNoteIds.has(revision.noteId),
    ).length,
    settingsWillChange: !recordsEqual(backup.settings, local.settings),
    replace: {
      localNotesRemoved: local.notes.length,
      localRevisionsRemoved: local.revisions.length,
      incomingNotesWritten: backup.notes.length,
      incomingRevisionsWritten: backup.revisions.length,
    },
  };
}

function conflictCopyTitle(title: string): string {
  const base = title.trim() || "Untitled";
  return `${base} (import conflict)`;
}

function defaultCreateId(): string {
  return crypto.randomUUID();
}

function nextUniqueId(createId: () => string, usedIds: Set<string>): string {
  for (let attempt = 0; attempt < 1_000; attempt += 1) {
    const id = createId();
    if (id && !usedIds.has(id)) {
      usedIds.add(id);
      return id;
    }
  }

  throw new Error("Unable to generate a unique import id.");
}

function planMerge(
  backup: BackupV1,
  local: TransferSnapshot,
  preview: BackupImportPreview,
  options: ImportPlanningOptions,
): BackupImportPlan {
  const createId = options.createId ?? defaultCreateId;
  const now = options.now ?? Date.now;
  const localNotes = new Map(local.notes.map((note) => [note.id, note]));
  const localRevisions = new Map(
    local.revisions.map((revision) => [revision.id, revision]),
  );
  const usedIds = new Set([
    ...local.notes.map((note) => note.id),
    ...local.revisions.map((revision) => revision.id),
    ...backup.notes.map((note) => note.id),
    ...backup.revisions.map((revision) => revision.id),
  ]);
  const noteIdMap = new Map<string, string>();
  const noteIdRemaps: IdRemap[] = [];
  const revisionIdRemaps: IdRemap[] = [];
  const notes: NoteDocument[] = [];
  const revisions: NoteRevision[] = [];

  for (const incoming of backup.notes) {
    const collision = classifyNoteCollision(
      incoming,
      localNotes.get(incoming.id),
    );

    if (collision.kind === "identical") {
      noteIdMap.set(incoming.id, incoming.id);
      continue;
    }

    if (collision.kind === "new") {
      noteIdMap.set(incoming.id, incoming.id);
      notes.push(incoming);
      continue;
    }

    const remappedId = nextUniqueId(createId, usedIds);
    noteIdMap.set(incoming.id, remappedId);
    noteIdRemaps.push({ from: incoming.id, to: remappedId });
    notes.push({
      ...incoming,
      id: remappedId,
      title: conflictCopyTitle(incoming.title),
      updatedAt: Math.max(now(), incoming.updatedAt),
      version: 1,
    });
  }

  for (const incoming of backup.revisions) {
    const mappedNoteId = noteIdMap.get(incoming.noteId);
    if (!mappedNoteId) {
      throw new Error(
        `Cannot import revision "${incoming.id}" without note "${incoming.noteId}".`,
      );
    }

    if (mappedNoteId !== incoming.noteId) {
      const remappedId = nextUniqueId(createId, usedIds);
      revisionIdRemaps.push({ from: incoming.id, to: remappedId });
      revisions.push({
        ...incoming,
        id: remappedId,
        noteId: mappedNoteId,
      });
      continue;
    }

    const collision = classifyRevisionCollision(
      incoming,
      localRevisions.get(incoming.id),
    );
    if (collision.kind === "identical") {
      continue;
    }

    if (collision.kind === "new") {
      revisions.push(incoming);
      continue;
    }

    const remappedId = nextUniqueId(createId, usedIds);
    revisionIdRemaps.push({ from: incoming.id, to: remappedId });
    revisions.push({
      ...incoming,
      id: remappedId,
    });
  }

  return {
    mode: "merge",
    snapshot: {
      notes,
      revisions,
      settings: backup.settings,
    },
    preview,
    noteIdRemaps,
    revisionIdRemaps,
  };
}

export function planBackupImport(
  backup: BackupV1,
  local: TransferSnapshot,
  mode: ImportMode,
  options: ImportPlanningOptions = {},
): BackupImportPlan {
  const preview = previewBackupImport(backup, local);

  if (mode === "replace") {
    return {
      mode,
      snapshot: {
        notes: backup.notes,
        revisions: backup.revisions,
        settings: backup.settings,
      },
      preview,
      noteIdRemaps: [],
      revisionIdRemaps: [],
    };
  }

  return planMerge(backup, local, preview, options);
}
