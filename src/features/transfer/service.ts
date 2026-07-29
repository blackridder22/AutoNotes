import type { BackupV1, DataSnapshot, SnapshotMode } from "../../domain/types";
import {
  createBackupV1,
  parseBackupJson,
  serializeBackup,
  type TransferSnapshot,
  validateBackupV1,
} from "./backup";
import {
  planBackupImport,
  previewBackupImport,
  type BackupImportPlan,
  type BackupImportPreview,
  type ImportMode,
  type ImportPlanningOptions,
} from "./collisions";

export interface TransferRepository {
  getSnapshot(): Promise<DataSnapshot>;
  applySnapshot(snapshot: DataSnapshot, mode: SnapshotMode): Promise<void>;
}

export interface PreparedBackupImport {
  backup: BackupV1;
  preview: BackupImportPreview;
}

export interface AppliedBackupImport {
  backup: BackupV1;
  plan: BackupImportPlan;
  lastOpenNoteId: string | null;
}

export interface TransferServiceOptions extends ImportPlanningOptions {
  appVersion: string;
  exportedAt?: () => number;
}

function toTransferSnapshot(snapshot: DataSnapshot): TransferSnapshot {
  return {
    notes: snapshot.notes,
    revisions: snapshot.revisions,
    settings: snapshot.settings,
  };
}

function newestNoteId(
  notes: ReadonlyArray<{ id: string; updatedAt: number }>,
): string | null {
  let newest: { id: string; updatedAt: number } | undefined;
  for (const note of notes) {
    if (
      !newest ||
      note.updatedAt > newest.updatedAt ||
      (note.updatedAt === newest.updatedAt && note.id < newest.id)
    ) {
      newest = note;
    }
  }
  return newest?.id ?? null;
}

export class TransferService {
  private readonly appVersion: string;
  private readonly exportedAt: () => number;
  private readonly planningOptions: ImportPlanningOptions;

  constructor(
    private readonly repository: TransferRepository,
    options: TransferServiceOptions,
  ) {
    this.appVersion = options.appVersion;
    this.exportedAt = options.exportedAt ?? Date.now;
    this.planningOptions = {
      ...(options.createId ? { createId: options.createId } : {}),
      ...(options.now ? { now: options.now } : {}),
    };
  }

  async createBackup(): Promise<BackupV1> {
    const snapshot = await this.repository.getSnapshot();
    return createBackupV1(
      toTransferSnapshot(snapshot),
      this.appVersion,
      this.exportedAt(),
    );
  }

  async createBackupJson(): Promise<string> {
    return serializeBackup(await this.createBackup());
  }

  async prepareImport(source: string): Promise<PreparedBackupImport> {
    const backup = parseBackupJson(source);
    const local = await this.repository.getSnapshot();
    return {
      backup,
      preview: previewBackupImport(backup, toTransferSnapshot(local)),
    };
  }

  async applyImport(
    backup: BackupV1,
    mode: ImportMode,
  ): Promise<AppliedBackupImport> {
    const validatedBackup = validateBackupV1(backup);
    const local = await this.repository.getSnapshot();
    const plan = planBackupImport(
      validatedBackup,
      toTransferSnapshot(local),
      mode,
      this.planningOptions,
    );
    const mergeNoteIds = new Set([
      ...local.notes.map((note) => note.id),
      ...plan.snapshot.notes.map((note) => note.id),
    ]);
    const lastOpenNoteId =
      mode === "merge" &&
      local.lastOpenNoteId &&
      mergeNoteIds.has(local.lastOpenNoteId)
        ? local.lastOpenNoteId
        : newestNoteId(
            mode === "merge"
              ? [...local.notes, ...plan.snapshot.notes]
              : plan.snapshot.notes,
          );

    await this.repository.applySnapshot(
      {
        ...plan.snapshot,
        lastOpenNoteId,
      },
      mode,
    );

    return {
      backup: validatedBackup,
      plan,
      lastOpenNoteId,
    };
  }
}
