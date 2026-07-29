import { useEffect, useRef, type KeyboardEvent } from "react";

import type { SlashCommandItem } from "./slashCommands";

interface SlashCommandMenuProps {
  id: string;
  items: readonly SlashCommandItem[];
  activeIndex: number;
  retainEditorFocus: boolean;
  onActiveIndexChange: (index: number) => void;
  onSelect: (item: SlashCommandItem) => void;
  onDismiss: () => void;
}

export function SlashCommandMenu({
  id,
  items,
  activeIndex,
  retainEditorFocus,
  onActiveIndexChange,
  onSelect,
  onDismiss,
}: SlashCommandMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (retainEditorFocus) return;

    const option = menuRef.current?.querySelector<HTMLButtonElement>(
      `[data-command-index="${activeIndex}"]`,
    );
    option?.focus();
  }, [activeIndex, retainEditorFocus]);

  function moveSelection(direction: 1 | -1) {
    if (items.length === 0) return;
    const nextIndex = (activeIndex + direction + items.length) % items.length;
    onActiveIndexChange(nextIndex);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (retainEditorFocus) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveSelection(1);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      moveSelection(-1);
      return;
    }

    if (event.key === "Enter") {
      const selectedItem = items[activeIndex];
      if (!selectedItem) return;
      event.preventDefault();
      onSelect(selectedItem);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      onDismiss();
    }
  }

  return (
    <div
      ref={menuRef}
      id={id}
      className="notes-editor__slash-menu"
      role="listbox"
      aria-label="Insert a block"
      onKeyDown={handleKeyDown}
    >
      {items.length === 0 ? (
        <p className="notes-editor__slash-empty" role="status">
          No matching blocks
        </p>
      ) : (
        items.map((item, index) => {
          const Icon = item.icon;
          const isActive = index === activeIndex;

          return (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-label={`${item.label}. ${item.description}`}
              aria-selected={isActive}
              className="notes-editor__slash-option"
              data-active={isActive ? "true" : "false"}
              data-command-index={index}
              tabIndex={retainEditorFocus ? -1 : isActive ? 0 : -1}
              onFocus={() => {
                onActiveIndexChange(index);
              }}
              onPointerDown={(event) => {
                if (retainEditorFocus) {
                  event.preventDefault();
                }
              }}
              onClick={() => {
                onSelect(item);
              }}
            >
              <span className="notes-editor__slash-icon" aria-hidden="true">
                <Icon size={17} strokeWidth={1.8} />
              </span>
              <span className="notes-editor__slash-copy">
                <span className="notes-editor__slash-label">{item.label}</span>
                <span className="notes-editor__slash-description">
                  {item.description}
                </span>
              </span>
            </button>
          );
        })
      )}
    </div>
  );
}
