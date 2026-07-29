import type { JSONContent as TiptapJSONContent } from "@tiptap/react";

export type JSONContent = TiptapJSONContent;

export type Surface = "popup" | "sidepanel";
export type RuntimeContext = "regular" | "incognito";
export type PrivacyMode = "persistent" | "private-draft";
export type ThemePreference = "system" | "light" | "dark";

export type RevisionReason =
  "session-start" | "idle" | "periodic" | "pre-restore" | "pre-backup-replace";

export interface NoteDocument {
  id: string;
  title: string;
  content: JSONContent;
  plainTextPreview: string;
  wordCount: number;
  createdAt: number;
  updatedAt: number;
  version: number;
}

export interface NoteRevision {
  id: string;
  noteId: string;
  title: string;
  content: JSONContent;
  createdAt: number;
  noteVersion: number;
  reason: RevisionReason;
  isSafety: boolean;
}

export interface AppSettings {
  version: 1;
  theme: ThemePreference;
}

export interface BackupV1 {
  format: "autonotes";
  schemaVersion: 1;
  appVersion: string;
  exportedAt: number;
  notes: NoteDocument[];
  revisions: NoteRevision[];
  settings: AppSettings;
}

export interface DataSnapshot {
  notes: NoteDocument[];
  revisions: NoteRevision[];
  settings: AppSettings;
  lastOpenNoteId: string | null;
}

export type SnapshotMode = "merge" | "replace";
