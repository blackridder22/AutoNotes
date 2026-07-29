import {
  downloadNoteMarkdown,
  sanitizeDownloadBaseName,
  triggerBlobDownload,
  type BlobDownloadEnvironment,
} from "../../src/features/transfer/download";
import { createNote } from "./fixtures";

function createEnvironment() {
  const state = {
    blob: null as Blob | null,
    clicked: null as { url: string; fileName: string } | null,
    revoked: [] as string[],
    cleanup: null as (() => void) | null,
  };
  const environment: BlobDownloadEnvironment = {
    createObjectUrl: (blob) => {
      state.blob = blob;
      return "blob:autonotes";
    },
    revokeObjectUrl: (url) => {
      state.revoked.push(url);
    },
    clickDownload: (url, fileName) => {
      state.clicked = { url, fileName };
    },
    scheduleCleanup: (callback) => {
      state.cleanup = callback;
    },
  };
  return { state, environment };
}

describe("download helpers", () => {
  it("clicks synchronously and revokes the object URL through scheduled cleanup", () => {
    const { state, environment } = createEnvironment();
    triggerBlobDownload(new Blob(["hello"]), "note.md", environment);

    expect(state.clicked).toEqual({
      url: "blob:autonotes",
      fileName: "note.md",
    });
    expect(state.revoked).toEqual([]);
    state.cleanup?.();
    expect(state.revoked).toEqual(["blob:autonotes"]);
  });

  it("downloads Markdown with a sanitized title", async () => {
    const { state, environment } = createEnvironment();
    downloadNoteMarkdown(
      createNote({
        title: 'Launch / plan: "A"',
      }),
      environment,
    );

    expect(state.clicked).toEqual({
      url: "blob:autonotes",
      fileName: "Launch plan A.md",
    });
    await expect(state.blob?.text()).resolves.toBe(
      '# Launch / plan: "A"\n\nHello\n',
    );
  });

  it("provides a safe fallback and length bound for file names", () => {
    expect(sanitizeDownloadBaseName(" ... ")).toBe("Untitled");
    expect(sanitizeDownloadBaseName("x".repeat(200))).toHaveLength(120);
  });
});
