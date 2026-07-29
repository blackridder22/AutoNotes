import {
  Download,
  Ellipsis,
  History,
  LockKeyhole,
  Maximize2,
  Plus,
  Settings,
} from "lucide-react";
import { useId, useRef } from "react";
import type { Surface } from "../app/mount";
import { BrandMark } from "./BrandMark";
import { IconButton } from "./IconButton";

export type AppView = "editor" | "history" | "settings";

interface AppHeaderProps {
  surface: Surface;
  view: AppView;
  isPrivateDraft: boolean;
  onNewNote: () => void;
  onShowEditor: () => void;
  onShowHistory: () => void;
  onShowSettings: () => void;
  onDownload: () => void;
  onTogglePrivateDraft: () => void;
  onOpenWorkspace: () => void;
}

export function AppHeader({
  surface,
  view,
  isPrivateDraft,
  onNewNote,
  onShowEditor,
  onShowHistory,
  onShowSettings,
  onDownload,
  onTogglePrivateDraft,
  onOpenWorkspace,
}: AppHeaderProps) {
  const overflowId = useId();
  const overflowRef = useRef<HTMLDivElement>(null);
  const invokeFromOverflow = (callback: () => void) => {
    if (overflowRef.current?.matches(":popover-open")) {
      overflowRef.current.hidePopover();
    }
    callback();
  };

  return (
    <header className="app-header">
      <button
        className="brand-button"
        type="button"
        onClick={onShowEditor}
        aria-label="Open current note"
      >
        <BrandMark />
        <span className="brand-name">AutoNotes</span>
      </button>

      <nav className="header-actions" aria-label="Note actions">
        <IconButton
          label="New note"
          icon={<Plus size={17} />}
          onClick={onNewNote}
        />
        <IconButton
          label="History"
          icon={<History size={16} />}
          selected={view === "history"}
          onClick={onShowHistory}
        />
        <IconButton
          label={isPrivateDraft ? "Leave private draft" : "New private draft"}
          icon={<LockKeyhole size={16} />}
          selected={isPrivateDraft}
          onClick={onTogglePrivateDraft}
        />
        <IconButton
          label="Download Markdown"
          icon={<Download size={16} />}
          className="header-action--secondary"
          onClick={onDownload}
        />
        <IconButton
          label="Settings"
          icon={<Settings size={16} />}
          className="header-action--secondary"
          selected={view === "settings"}
          onClick={onShowSettings}
        />
        {surface === "popup" ? (
          <IconButton
            label="Open workspace"
            icon={<Maximize2 size={16} />}
            className="header-action--secondary"
            onClick={onOpenWorkspace}
          />
        ) : null}

        <button
          className="icon-button header-overflow-trigger"
          type="button"
          aria-label="More actions"
          popoverTarget={overflowId}
          popoverTargetAction="toggle"
        >
          <Ellipsis size={17} />
        </button>
        <div
          id={overflowId}
          className="overflow-menu"
          ref={overflowRef}
          popover="auto"
          role="group"
          aria-label="More note actions"
        >
          <button type="button" onClick={() => invokeFromOverflow(onDownload)}>
            <Download size={15} />
            Download
          </button>
          <button
            type="button"
            onClick={() => invokeFromOverflow(onShowSettings)}
          >
            <Settings size={15} />
            Settings
          </button>
          {surface === "popup" ? (
            <button
              type="button"
              onClick={() => invokeFromOverflow(onOpenWorkspace)}
            >
              <Maximize2 size={15} />
              Open workspace
            </button>
          ) : null}
        </div>
      </nav>
    </header>
  );
}
