import type { BackupV1, NoteDocument } from "../../domain/types";
import { backupFileName, serializeBackup } from "./backup";
import { noteToMarkdown } from "./markdown";

export interface BlobDownloadEnvironment {
  createObjectUrl(blob: Blob): string;
  revokeObjectUrl(url: string): void;
  clickDownload(url: string, fileName: string): void;
  scheduleCleanup(callback: () => void): void;
}

function browserDownloadEnvironment(): BlobDownloadEnvironment {
  return {
    createObjectUrl: (blob) => URL.createObjectURL(blob),
    revokeObjectUrl: (url) => URL.revokeObjectURL(url),
    clickDownload: (url, fileName) => {
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = fileName;
      anchor.rel = "noopener";
      anchor.hidden = true;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
    },
    scheduleCleanup: (callback) => {
      window.setTimeout(callback, 0);
    },
  };
}

export function sanitizeDownloadBaseName(value: string): string {
  const sanitized = [...value]
    .map((character) => {
      const codePoint = character.codePointAt(0) ?? 0;
      return codePoint < 32 ||
        codePoint === 127 ||
        '/\\?%*:|"<>'.includes(character)
        ? " "
        : character;
    })
    .join("")
    .replace(/\s+/gu, " ")
    .trim()
    .replace(/[. ]+$/u, "")
    .slice(0, 120);

  return sanitized || "Untitled";
}

export function triggerBlobDownload(
  blob: Blob,
  fileName: string,
  environment: BlobDownloadEnvironment = browserDownloadEnvironment(),
): void {
  const objectUrl = environment.createObjectUrl(blob);

  try {
    environment.clickDownload(objectUrl, fileName);
  } finally {
    environment.scheduleCleanup(() => {
      environment.revokeObjectUrl(objectUrl);
    });
  }
}

export function downloadText(
  contents: string,
  fileName: string,
  mimeType: string,
  environment?: BlobDownloadEnvironment,
): void {
  triggerBlobDownload(
    new Blob([contents], { type: mimeType }),
    fileName,
    environment,
  );
}

export function downloadNoteMarkdown(
  note: Pick<NoteDocument, "title" | "content">,
  environment?: BlobDownloadEnvironment,
): void {
  downloadText(
    noteToMarkdown(note),
    `${sanitizeDownloadBaseName(note.title)}.md`,
    "text/markdown;charset=utf-8",
    environment,
  );
}

export function downloadBackup(
  backup: BackupV1,
  environment?: BlobDownloadEnvironment,
): void {
  downloadText(
    serializeBackup(backup),
    backupFileName(backup.exportedAt),
    "application/json;charset=utf-8",
    environment,
  );
}
