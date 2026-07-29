import type { SaveNoteInput, SaveResult } from "./note-repository";

export type AutosaveResult =
  | SaveResult
  | {
      status: "superseded";
      noteId: string;
    };

export type SaveNote = (input: SaveNoteInput) => Promise<SaveResult>;

interface SaveJob {
  input: SaveNoteInput;
  resolve: (result: AutosaveResult) => void;
  reject: (error: unknown) => void;
}

export class AutosaveQueue {
  private readonly saveNote: SaveNote;
  private activeJob: SaveJob | undefined;
  private activeRun: Promise<void> | undefined;
  private pendingJob: SaveJob | undefined;
  private disposed = false;

  constructor(saveNote: SaveNote) {
    this.saveNote = saveNote;
  }

  enqueue(input: SaveNoteInput): Promise<AutosaveResult> {
    if (this.disposed) {
      return Promise.reject(new Error("Autosave queue has been disposed."));
    }

    return new Promise<AutosaveResult>((resolve, reject) => {
      const job: SaveJob = { input, resolve, reject };
      if (!this.activeJob) {
        this.start(job);
        return;
      }

      this.pendingJob?.resolve({
        status: "superseded",
        noteId: this.pendingJob.input.id,
      });
      this.pendingJob = job;
    });
  }

  async flush(): Promise<void> {
    while (this.activeRun || this.pendingJob) {
      const activeRun = this.activeRun;
      if (activeRun) {
        await activeRun;
      } else {
        await Promise.resolve();
      }
    }
  }

  async dispose(): Promise<void> {
    if (this.disposed) {
      await this.flush();
      return;
    }

    this.disposed = true;
    this.pendingJob?.resolve({
      status: "superseded",
      noteId: this.pendingJob.input.id,
    });
    this.pendingJob = undefined;
    await this.activeRun;
  }

  private start(job: SaveJob): void {
    this.activeJob = job;
    this.activeRun = this.run(job);
  }

  private async run(job: SaveJob): Promise<void> {
    try {
      const result = await this.saveNote(job.input);

      if (
        result.status === "saved" &&
        this.pendingJob?.input.id === job.input.id
      ) {
        this.pendingJob.input = {
          ...this.pendingJob.input,
          baseVersion: result.note.version,
        };
      }

      job.resolve(result);
    } catch (error) {
      job.reject(error);
    } finally {
      this.activeJob = undefined;
      this.activeRun = undefined;

      const next = this.pendingJob;
      this.pendingJob = undefined;
      if (next && !this.disposed) {
        this.start(next);
      }
    }
  }
}
