import { describe, expect, it, vi } from "vitest";

import type { NoteDocument } from "../../src/domain";
import {
  AutosaveQueue,
  type SaveNoteInput,
  type SaveResult,
} from "../../src/data";
import { paragraphDocument } from "./test-helpers";

function deferred<Result>() {
  let resolve!: (result: Result) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<Result>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function input(text: string, baseVersion = 1): SaveNoteInput {
  return {
    id: "note-1",
    baseVersion,
    title: "Draft",
    content: paragraphDocument(text),
    plainTextPreview: text,
    wordCount: 1,
  };
}

function saved(inputValue: SaveNoteInput, version: number): SaveResult {
  const note: NoteDocument = {
    id: inputValue.id,
    title: inputValue.title,
    content: inputValue.content,
    plainTextPreview: inputValue.plainTextPreview,
    wordCount: inputValue.wordCount,
    createdAt: 1,
    updatedAt: version,
    version,
  };
  return { status: "saved", note };
}

describe("AutosaveQueue", () => {
  it("runs one save and retains only the newest pending write", async () => {
    const first = deferred<SaveResult>();
    const last = deferred<SaveResult>();
    const calls: SaveNoteInput[] = [];
    const saveNote = vi.fn((value: SaveNoteInput) => {
      calls.push(value);
      return calls.length === 1 ? first.promise : last.promise;
    });
    const queue = new AutosaveQueue(saveNote);

    const firstResult = queue.enqueue(input("first"));
    const supersededResult = queue.enqueue(input("middle"));
    const lastResult = queue.enqueue(input("last", 0));

    expect(saveNote).toHaveBeenCalledTimes(1);
    await expect(supersededResult).resolves.toEqual({
      status: "superseded",
      noteId: "note-1",
    });

    first.resolve(saved(input("first"), 2));
    await expect(firstResult).resolves.toMatchObject({ status: "saved" });
    await vi.waitFor(() => {
      expect(saveNote).toHaveBeenCalledTimes(2);
    });

    expect(calls[1]?.plainTextPreview).toBe("last");
    expect(calls[1]?.baseVersion).toBe(2);
    last.resolve(saved(calls[1]!, 3));
    await expect(lastResult).resolves.toMatchObject({
      status: "saved",
      note: { version: 3 },
    });
    await queue.flush();
  });

  it("continues with the pending write after a failed active save", async () => {
    const first = deferred<SaveResult>();
    const second = deferred<SaveResult>();
    let callCount = 0;
    const queue = new AutosaveQueue(() => {
      callCount += 1;
      return callCount === 1 ? first.promise : second.promise;
    });

    const failed = queue.enqueue(input("first"));
    const retained = queue.enqueue(input("second"));
    first.reject(new Error("disk unavailable"));

    await expect(failed).rejects.toThrow("disk unavailable");
    await vi.waitFor(() => {
      expect(callCount).toBe(2);
    });
    second.resolve(saved(input("second"), 2));
    await expect(retained).resolves.toMatchObject({ status: "saved" });
  });
});
