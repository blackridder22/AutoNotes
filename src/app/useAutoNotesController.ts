import { useCallback, useEffect, useRef, useState } from "react";
import {
  createEmptyDocument,
  createPlainTextPreview,
  DEFAULT_SETTINGS,
  getPlainText,
  type AppSettings,
  type JSONContent,
  type NoteDocument,
  type NoteRevision,
  type Surface,
  type ThemePreference,
} from "../domain";
import {
  createEmptyEditorDocument,
  type EditorDocumentSnapshot,
  type NotesEditorHandle,
} from "../editor";
import {
  downloadBackup,
  downloadNoteMarkdown,
  importTextFiles,
  type BackupImportPreview,
  type PreparedBackupImport,
} from "../features/transfer";
import type { AppView } from "../ui/AppHeader";
import type { SaveStatus } from "../ui/StatusBar";
import { applyTheme } from "./theme";
import {
  autosaveQueue,
  historyService,
  liveChannel,
  noteRepository,
  transferService,
} from "./services";

interface PrivateDraft {
  id: string;
  title: string;
  snapshot: EditorDocumentSnapshot;
}

interface PendingBackup {
  fileName: string;
  prepared: PreparedBackupImport;
}

export interface NotificationState {
  message: string;
  tone: "default" | "error";
}

export type ConfirmationState =
  | { kind: "delete-note"; note: NoteDocument }
  | { kind: "delete-all" }
  | { kind: "restore"; revision: NoteRevision }
  | { kind: "replace-backup" }
  | null;

const INITIAL_SNAPSHOT: EditorDocumentSnapshot = {
  document: createEmptyDocument(),
  plainText: "",
  wordCount: 0,
};

const isIncognitoContext =
  typeof chrome !== "undefined" &&
  Boolean(chrome.extension?.inIncognitoContext);

function sortNotes(notes: NoteDocument[]): NoteDocument[] {
  return notes.toSorted(
    (left, right) =>
      right.updatedAt - left.updatedAt || left.id.localeCompare(right.id),
  );
}

function snapshotFromNote(note: NoteDocument): EditorDocumentSnapshot {
  return {
    document: note.content,
    plainText: getPlainText(note.content),
    wordCount: note.wordCount,
  };
}

function isDraftEmpty(draft: PrivateDraft): boolean {
  return (
    draft.title.trim().length === 0 &&
    draft.snapshot.plainText.trim().length === 0
  );
}

function backupPreviewTotals(preview: BackupImportPreview) {
  return {
    identical: preview.notes.identical + preview.revisions.identical,
    conflicts: preview.notes.conflict + preview.revisions.conflict,
  };
}

export async function finishWorkspaceOpen(
  surface: Surface,
  opening: Promise<void>,
): Promise<void> {
  await opening;
  if (surface === "popup") window.close();
}

export function useAutoNotesController(surface: Surface) {
  const [ready, setReady] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);
  const [view, setView] = useState<AppView>("editor");
  const [notes, setNotes] = useState<NoteDocument[]>([]);
  const [currentNote, setCurrentNote] = useState<NoteDocument | null>(null);
  const [currentSnapshot, setCurrentSnapshot] =
    useState<EditorDocumentSnapshot>(INITIAL_SNAPSHOT);
  const [revisions, setRevisions] = useState<NoteRevision[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [privateDraft, setPrivateDraft] = useState<PrivateDraft | null>(null);
  const [privateExitOpen, setPrivateExitOpen] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<PendingBackup | null>(
    null,
  );
  const [backupBusy, setBackupBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<ConfirmationState>(null);
  const [notification, setNotification] = useState<NotificationState | null>(
    null,
  );
  const [storageStats, setStorageStats] = useState({
    noteCount: 0,
    revisionCount: 0,
    approximateBytes: 0,
  });

  const currentNoteRef = useRef<NoteDocument | null>(null);
  const currentSnapshotRef = useRef<EditorDocumentSnapshot>(INITIAL_SNAPSHOT);
  const privateDraftRef = useRef<PrivateDraft | null>(null);
  const editorRef = useRef<NotesEditorHandle | null>(null);
  const dirtyRef = useRef(false);
  const lastEditAtRef = useRef<number | null>(null);
  const saveGenerationRef = useRef(0);
  const sessionCheckpointNoteIdRef = useRef<string | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const periodicTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pendingAfterPrivateRef = useRef<(() => void) | null>(null);

  const setActiveNote = useCallback((note: NoteDocument | null) => {
    currentNoteRef.current = note;
    setCurrentNote(note);
    const snapshot = note ? snapshotFromNote(note) : INITIAL_SNAPSHOT;
    currentSnapshotRef.current = snapshot;
    setCurrentSnapshot(snapshot);
    sessionCheckpointNoteIdRef.current = null;
    dirtyRef.current = false;
    lastEditAtRef.current = null;
    setSaveStatus(note ? "saved" : "idle");
  }, []);

  const refreshStats = useCallback(async () => {
    setStorageStats(await noteRepository.getStorageStats());
  }, []);

  const refreshAll = useCallback(
    async (preferredNoteId?: string | null) => {
      const [snapshot, lastOpenNoteId] = await Promise.all([
        noteRepository.getSnapshot(),
        noteRepository.getLastOpenNoteId(),
      ]);
      const sorted = sortNotes(snapshot.notes);
      const selectedId =
        preferredNoteId === undefined ? lastOpenNoteId : preferredNoteId;
      const selected =
        sorted.find((note) => note.id === selectedId) ?? sorted[0] ?? null;
      setNotes(sorted);
      setSettings(snapshot.settings);
      setActiveNote(selected);
      setRevisions(selected ? await historyService.list(selected.id) : []);
      setStorageStats({
        noteCount: snapshot.notes.length,
        revisionCount: snapshot.revisions.length,
        approximateBytes: JSON.stringify(snapshot).length * 2,
      });
    },
    [setActiveNote],
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await refreshAll();
        if (!cancelled) setReady(true);
      } catch (error) {
        if (!cancelled) {
          setFatalError(
            error instanceof Error
              ? error
              : new Error("AutoNotes could not open its local database."),
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshAll]);

  useEffect(() => applyTheme(settings.theme), [settings.theme]);

  useEffect(() => {
    if (!notification) return;
    const timer = window.setTimeout(() => setNotification(null), 3600);
    return () => window.clearTimeout(timer);
  }, [notification]);

  useEffect(() => {
    const flush = () => {
      void autosaveQueue.flush();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      if (periodicTimerRef.current) clearInterval(periodicTimerRef.current);
    };
  }, []);

  useEffect(
    () =>
      liveChannel.subscribe((event) => {
        void (async () => {
          if (event.type === "settings-changed") {
            setSettings(await noteRepository.getSettings());
            return;
          }
          if (event.type === "data-reset") {
            await refreshAll();
            return;
          }
          if (event.type === "note-deleted") {
            const nextNotes = await noteRepository.list();
            setNotes(nextNotes);
            if (
              currentNoteRef.current?.id === event.noteId &&
              !dirtyRef.current
            ) {
              const next = nextNotes[0] ?? null;
              setActiveNote(next);
              setRevisions(next ? await historyService.list(next.id) : []);
            }
            await refreshStats();
            return;
          }
          if (event.type === "conflict-created") {
            setNotes(await noteRepository.list());
            setNotification({
              message: "A simultaneous edit was preserved as a conflict copy.",
              tone: "default",
            });
            return;
          }
          const remote = await noteRepository.get(event.noteId);
          if (!remote) return;
          setNotes((existing) =>
            sortNotes([
              ...existing.filter((note) => note.id !== remote.id),
              remote,
            ]),
          );
          if (
            currentNoteRef.current?.id === remote.id &&
            !dirtyRef.current &&
            !privateDraftRef.current
          ) {
            setActiveNote(remote);
          }
        })().catch((error: unknown) => {
          console.error("Live update failed.", error);
        });
      }),
    [refreshAll, refreshStats, setActiveNote],
  );

  const touchHistory = useCallback((noteId: string) => {
    lastEditAtRef.current = Date.now();
    if (sessionCheckpointNoteIdRef.current !== noteId) {
      sessionCheckpointNoteIdRef.current = noteId;
      void historyService.checkpoint(noteId, "session-start");
    }
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      void historyService.checkpoint(noteId, "idle");
      if (currentNoteRef.current?.id === noteId) {
        lastEditAtRef.current = null;
      }
    }, 30_000);
    if (!periodicTimerRef.current) {
      periodicTimerRef.current = setInterval(() => {
        const activeId = currentNoteRef.current?.id;
        const lastEditAt = lastEditAtRef.current;
        if (
          activeId &&
          lastEditAt !== null &&
          Date.now() - lastEditAt < 30_000
        ) {
          void historyService.checkpoint(activeId, "periodic");
        }
      }, 300_000);
    }
  }, []);

  const persistSnapshot = useCallback(
    (
      note: NoteDocument,
      title: string,
      editorSnapshot: EditorDocumentSnapshot,
    ) => {
      touchHistory(note.id);
      dirtyRef.current = true;
      const generation = ++saveGenerationRef.current;
      setSaveStatus("saving");

      void autosaveQueue
        .enqueue({
          id: note.id,
          baseVersion: note.version,
          title,
          content: editorSnapshot.document,
          plainTextPreview: createPlainTextPreview(editorSnapshot.plainText),
          wordCount: editorSnapshot.wordCount,
        })
        .then(async (result) => {
          if (result.status === "superseded") return;
          if (result.status === "missing") {
            await refreshAll();
            setNotification({
              message: "This note was removed in another AutoNotes window.",
              tone: "error",
            });
            return;
          }
          if (result.status === "conflict") {
            const conflict = result.conflictNote;
            currentNoteRef.current = conflict;
            setCurrentNote(conflict);
            currentSnapshotRef.current = snapshotFromNote(conflict);
            setCurrentSnapshot(snapshotFromNote(conflict));
            setNotes(await noteRepository.list());
            await noteRepository.setLastOpenNoteId(conflict.id);
            setNotification({
              message:
                "Both simultaneous edits were kept. You are editing the conflict copy.",
              tone: "default",
            });
          } else {
            const saved = result.note;
            if (currentNoteRef.current?.id === saved.id) {
              const visibleNote = {
                ...saved,
                title: currentNoteRef.current.title,
              };
              currentNoteRef.current = visibleNote;
              setCurrentNote(visibleNote);
            }
            setNotes((existing) =>
              sortNotes(
                existing.some((candidate) => candidate.id === saved.id)
                  ? existing.map((candidate) =>
                      candidate.id === saved.id &&
                      generation !== saveGenerationRef.current
                        ? { ...saved, title: candidate.title }
                        : candidate.id === saved.id
                          ? saved
                          : candidate,
                    )
                  : [...existing, saved],
              ),
            );
          }
          if (generation === saveGenerationRef.current) {
            dirtyRef.current = false;
            setSaveStatus("saved");
          }
        })
        .catch((error: unknown) => {
          console.error("Autosave failed.", error);
          if (generation === saveGenerationRef.current) {
            setSaveStatus("error");
          }
        });
    },
    [refreshAll, touchHistory],
  );

  const handleDocumentChange = useCallback(
    (snapshot: EditorDocumentSnapshot) => {
      const privateValue = privateDraftRef.current;
      if (privateValue) {
        const next = { ...privateValue, snapshot };
        privateDraftRef.current = next;
        setPrivateDraft(next);
        return;
      }
      currentSnapshotRef.current = snapshot;
      setCurrentSnapshot(snapshot);
      const note = currentNoteRef.current;
      if (note) persistSnapshot(note, note.title, snapshot);
    },
    [persistSnapshot],
  );

  const handleTitleChange = useCallback(
    (title: string) => {
      const privateValue = privateDraftRef.current;
      if (privateValue) {
        const next = { ...privateValue, title };
        privateDraftRef.current = next;
        setPrivateDraft(next);
        return;
      }
      const note = currentNoteRef.current;
      if (!note) return;
      const optimistic = { ...note, title };
      currentNoteRef.current = optimistic;
      setCurrentNote(optimistic);
      setNotes((existing) =>
        existing.map((candidate) =>
          candidate.id === note.id ? optimistic : candidate,
        ),
      );
      persistSnapshot(note, title, currentSnapshotRef.current);
    },
    [persistSnapshot],
  );

  const createNote = useCallback(
    async (input?: { title?: string; content?: JSONContent }) => {
      await autosaveQueue.flush();
      const note = await noteRepository.create(input);
      setNotes((existing) => sortNotes([note, ...existing]));
      setActiveNote(note);
      setRevisions([]);
      setView("editor");
      await refreshStats();
      queueMicrotask(() => editorRef.current?.focus("start"));
      return note;
    },
    [refreshStats, setActiveNote],
  );

  const runAfterPrivateExit = useCallback(() => {
    const action = pendingAfterPrivateRef.current;
    pendingAfterPrivateRef.current = null;
    action?.();
  }, []);

  const clearPrivateDraft = useCallback(() => {
    privateDraftRef.current = null;
    setPrivateDraft(null);
    setPrivateExitOpen(false);
  }, []);

  const requestPrivateExit = useCallback(
    (afterExit?: () => void) => {
      const draft = privateDraftRef.current;
      if (!draft) {
        afterExit?.();
        return;
      }
      pendingAfterPrivateRef.current = afterExit ?? null;
      if (isDraftEmpty(draft)) {
        clearPrivateDraft();
        runAfterPrivateExit();
      } else {
        setPrivateExitOpen(true);
      }
    },
    [clearPrivateDraft, runAfterPrivateExit],
  );

  const handleNewNote = useCallback(() => {
    const create = () => {
      void createNote();
    };
    if (privateDraftRef.current) requestPrivateExit(create);
    else create();
  }, [createNote, requestPrivateExit]);

  const togglePrivateDraft = useCallback(() => {
    if (privateDraftRef.current) {
      requestPrivateExit();
      return;
    }
    const draft: PrivateDraft = {
      id: `private:${crypto.randomUUID()}`,
      title: "",
      snapshot: {
        document: createEmptyEditorDocument(),
        plainText: "",
        wordCount: 0,
      },
    };
    privateDraftRef.current = draft;
    setPrivateDraft(draft);
    setView("editor");
    setSaveStatus("idle");
    queueMicrotask(() => editorRef.current?.focus("start"));
  }, [requestPrivateExit]);

  const discardPrivateDraft = useCallback(() => {
    clearPrivateDraft();
    runAfterPrivateExit();
  }, [clearPrivateDraft, runAfterPrivateExit]);

  const cancelPrivateExit = useCallback(() => {
    pendingAfterPrivateRef.current = null;
    setPrivateExitOpen(false);
  }, []);

  const downloadPrivateDraft = useCallback(() => {
    const draft = privateDraftRef.current;
    if (!draft) return;
    downloadNoteMarkdown({
      title: draft.title || "Private draft",
      content: draft.snapshot.document,
    });
    clearPrivateDraft();
    runAfterPrivateExit();
  }, [clearPrivateDraft, runAfterPrivateExit]);

  const savePrivateDraft = useCallback(() => {
    const draft = privateDraftRef.current;
    if (!draft) return;
    void (async () => {
      const action = pendingAfterPrivateRef.current;
      pendingAfterPrivateRef.current = null;
      clearPrivateDraft();
      await createNote({
        title: draft.title || "Private draft",
        content: draft.snapshot.document,
      });
      action?.();
    })();
  }, [clearPrivateDraft, createNote]);

  const selectNote = useCallback(
    async (noteId: string) => {
      await autosaveQueue.flush();
      const note = await noteRepository.get(noteId);
      if (!note) return false;
      setActiveNote(note);
      setRevisions(await historyService.list(note.id));
      await noteRepository.setLastOpenNoteId(note.id);
      return true;
    },
    [setActiveNote],
  );

  const openNote = useCallback(
    (noteId: string) => {
      void (async () => {
        if (await selectNote(noteId)) {
          setView("editor");
        }
      })();
    },
    [selectNote],
  );

  const showEditor = useCallback(() => setView("editor"), []);
  const showHistory = useCallback(() => {
    void (async () => {
      const noteId = currentNoteRef.current?.id;
      setRevisions(noteId ? await historyService.list(noteId) : []);
      setView("history");
    })();
  }, []);
  const showSettings = useCallback(() => {
    void refreshStats();
    setView("settings");
  }, [refreshStats]);

  const downloadCurrentNote = useCallback(() => {
    const draft = privateDraftRef.current;
    if (draft) {
      downloadNoteMarkdown({
        title: draft.title || "Private draft",
        content: draft.snapshot.document,
      });
      return;
    }
    const note = currentNoteRef.current;
    if (note) {
      downloadNoteMarkdown({
        title: note.title,
        content: currentSnapshotRef.current.document,
      });
    }
  }, []);

  const openWorkspace = useCallback(() => {
    const open = () => {
      void (async () => {
        try {
          if (
            typeof chrome === "undefined" ||
            !chrome.sidePanel ||
            !chrome.windows
          ) {
            throw new Error("The Chrome Side Panel API is unavailable.");
          }
          const noteId = currentNoteRef.current?.id;
          if (noteId) void noteRepository.setLastOpenNoteId(noteId);
          const opening = chrome.sidePanel.open({
            windowId: chrome.windows.WINDOW_ID_CURRENT,
          });
          void autosaveQueue.flush();
          await finishWorkspaceOpen(surface, opening);
        } catch (error) {
          setNotification({
            message:
              error instanceof Error
                ? error.message
                : "The workspace could not be opened.",
            tone: "error",
          });
        }
      })();
    };
    if (privateDraftRef.current) requestPrivateExit(open);
    else open();
  }, [requestPrivateExit, surface]);

  const requestDeleteNote = useCallback(
    (note: NoteDocument) => setConfirmation({ kind: "delete-note", note }),
    [],
  );
  const requestDeleteAll = useCallback(
    () => setConfirmation({ kind: "delete-all" }),
    [],
  );
  const requestRestoreRevision = useCallback(
    (revision: NoteRevision) => setConfirmation({ kind: "restore", revision }),
    [],
  );

  const cancelConfirmation = useCallback(() => setConfirmation(null), []);

  const confirmAction = useCallback(() => {
    const action = confirmation;
    if (!action) return;
    setConfirmation(null);
    void (async () => {
      try {
        if (action.kind === "delete-note") {
          await autosaveQueue.flush();
          await noteRepository.delete(action.note.id);
          await refreshAll();
          setNotification({ message: "Note deleted.", tone: "default" });
        } else if (action.kind === "delete-all") {
          await autosaveQueue.flush();
          await noteRepository.clearAll();
          await refreshAll(null);
          setView("editor");
          setNotification({
            message: "All AutoNotes data was deleted.",
            tone: "default",
          });
        } else if (action.kind === "restore") {
          await autosaveQueue.flush();
          const restored = await historyService.restore(
            action.revision.noteId,
            action.revision.id,
          );
          if (!restored)
            throw new Error("That revision is no longer available.");
          setActiveNote(restored);
          setNotes(await noteRepository.list());
          setRevisions(await historyService.list(restored.id));
          setView("editor");
          setNotification({
            message: "Revision restored. The previous version was preserved.",
            tone: "default",
          });
        } else {
          const pending = pendingBackup;
          if (!pending) return;
          setBackupBusy(true);
          await autosaveQueue.flush();
          const activeNoteId = currentNoteRef.current?.id;
          if (activeNoteId) {
            await historyService.checkpoint(activeNoteId, "pre-backup-replace");
          }
          const recoveryBackup = await transferService.createBackup();
          downloadBackup(recoveryBackup);
          await transferService.applyImport(pending.prepared.backup, "replace");
          setPendingBackup(null);
          await refreshAll();
          setNotification({
            message:
              "Backup replaced local data. A recovery backup was downloaded first.",
            tone: "default",
          });
        }
      } catch (error) {
        setNotification({
          message:
            error instanceof Error
              ? error.message
              : "The action could not finish.",
          tone: "error",
        });
      } finally {
        setBackupBusy(false);
      }
    })();
  }, [confirmation, pendingBackup, refreshAll, setActiveNote]);

  const setTheme = useCallback((theme: ThemePreference) => {
    const next: AppSettings = { version: 1, theme };
    setSettings(next);
    void noteRepository.setSettings(next);
  }, []);

  const exportAll = useCallback(() => {
    void (async () => {
      await autosaveQueue.flush();
      const note = currentNoteRef.current;
      if (note && !privateDraftRef.current) {
        const stored = await noteRepository.get(note.id);
        const liveDocument = currentSnapshotRef.current.document;
        if (
          !stored ||
          stored.title !== note.title ||
          JSON.stringify(stored.content) !== JSON.stringify(liveDocument)
        ) {
          throw new Error(
            "The current note is not saved yet. Retry or download its Markdown before exporting all data.",
          );
        }
      }
      downloadBackup(await transferService.createBackup());
    })().catch((error: unknown) => {
      setNotification({
        message:
          error instanceof Error ? error.message : "Backup export failed.",
        tone: "error",
      });
    });
  }, []);

  const importDocuments = useCallback(
    (files: FileList | File[]) => {
      void (async () => {
        const result = await importTextFiles(Array.from(files));
        let lastCreated: NoteDocument | null = null;
        for (const draft of result.imported) {
          lastCreated = await noteRepository.create({
            title: draft.title,
            content: draft.content,
          });
        }
        await refreshAll(lastCreated?.id);
        if (lastCreated) setView("editor");
        const fragments = [
          `${result.imported.length} imported`,
          result.skipped.length > 0 ? `${result.skipped.length} skipped` : "",
          result.errors.length > 0 ? `${result.errors.length} failed` : "",
        ].filter(Boolean);
        setNotification({
          message: fragments.join(" · "),
          tone: result.errors.length > 0 ? "error" : "default",
        });
      })().catch((error: unknown) => {
        setNotification({
          message:
            error instanceof Error ? error.message : "Document import failed.",
          tone: "error",
        });
      });
    },
    [refreshAll],
  );

  const prepareBackupImport = useCallback((file: File) => {
    void (async () => {
      const prepared = await transferService.prepareImport(await file.text());
      setPendingBackup({ fileName: file.name, prepared });
    })().catch((error: unknown) => {
      setNotification({
        message:
          error instanceof Error ? error.message : "Backup validation failed.",
        tone: "error",
      });
    });
  }, []);

  const cancelBackupImport = useCallback(() => {
    if (!backupBusy) setPendingBackup(null);
  }, [backupBusy]);

  const mergeBackup = useCallback(() => {
    const pending = pendingBackup;
    if (!pending) return;
    setBackupBusy(true);
    void transferService
      .applyImport(pending.prepared.backup, "merge")
      .then(async () => {
        setPendingBackup(null);
        await refreshAll();
        setNotification({
          message: "Backup merged. Divergent notes were preserved as copies.",
          tone: "default",
        });
      })
      .catch((error: unknown) => {
        setNotification({
          message:
            error instanceof Error ? error.message : "Backup import failed.",
          tone: "error",
        });
      })
      .finally(() => setBackupBusy(false));
  }, [pendingBackup, refreshAll]);

  const requestReplaceBackup = useCallback(() => {
    if (pendingBackup) setConfirmation({ kind: "replace-backup" });
  }, [pendingBackup]);

  const retrySave = useCallback(() => {
    const note = currentNoteRef.current;
    if (note && !privateDraftRef.current) {
      persistSnapshot(note, note.title, currentSnapshotRef.current);
    }
  }, [persistSnapshot]);

  const activeTitle = privateDraft?.title ?? currentNote?.title ?? "";
  const activeSnapshot = privateDraft?.snapshot ?? currentSnapshot;
  const preview = pendingBackup?.prepared.preview;
  const previewTotals = preview ? backupPreviewTotals(preview) : null;

  return {
    ready,
    fatalError,
    view,
    notes,
    currentNote,
    activeTitle,
    activeSnapshot,
    documentKey: privateDraft?.id ?? currentNote?.id ?? "empty",
    revisions,
    settings,
    saveStatus,
    isIncognito: isIncognitoContext,
    isPrivateDraft: Boolean(privateDraft),
    privateExitOpen,
    storageStats,
    notification,
    confirmation,
    backupBusy,
    backupDialog:
      pendingBackup && preview && previewTotals
        ? {
            fileName: pendingBackup.fileName,
            noteCount: pendingBackup.prepared.backup.notes.length,
            revisionCount: pendingBackup.prepared.backup.revisions.length,
            identicalCount: previewTotals.identical,
            conflictCount: previewTotals.conflicts,
            settingsTheme: pendingBackup.prepared.backup.settings.theme,
          }
        : null,
    setEditorHandle: (handle: NotesEditorHandle | null) => {
      editorRef.current = handle;
    },
    handleDocumentChange,
    handleTitleChange,
    handleNewNote,
    togglePrivateDraft,
    discardPrivateDraft,
    downloadPrivateDraft,
    savePrivateDraft,
    cancelPrivateExit,
    selectNote,
    openNote,
    showEditor,
    showHistory,
    showSettings,
    downloadCurrentNote,
    openWorkspace,
    requestDeleteNote,
    requestDeleteAll,
    requestRestoreRevision,
    cancelConfirmation,
    confirmAction,
    setTheme,
    exportAll,
    importDocuments,
    prepareBackupImport,
    cancelBackupImport,
    mergeBackup,
    requestReplaceBackup,
    retrySave,
  };
}
