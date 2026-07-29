import type { PointerEvent } from "react";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import {
  BetweenHorizontalEnd,
  BetweenVerticalEnd,
  Columns3,
  Rows3,
  Trash2,
  type LucideIcon,
} from "lucide-react";

interface TableControlsProps {
  editor: Editor;
}

interface TableActionButtonProps {
  label: string;
  icon: LucideIcon;
  disabled: boolean;
  destructive?: boolean;
  onAction: () => void;
}

function preserveTableSelection(event: PointerEvent<HTMLButtonElement>) {
  event.preventDefault();
}

function TableActionButton({
  label,
  icon: Icon,
  disabled,
  destructive = false,
  onAction,
}: TableActionButtonProps) {
  const className = [
    "notes-editor__table-action",
    destructive ? "notes-editor__table-action--danger" : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      disabled={disabled}
      onPointerDown={preserveTableSelection}
      onClick={onAction}
    >
      <Icon size={15} strokeWidth={1.8} aria-hidden="true" />
      <span className="notes-editor__table-action-label">{label}</span>
    </button>
  );
}

export function TableControls({ editor }: TableControlsProps) {
  const tableState = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => {
      const commands = currentEditor.can();

      return {
        isActive: currentEditor.isActive("table"),
        canAddRow: commands.addRowAfter?.() ?? false,
        canAddColumn: commands.addColumnAfter?.() ?? false,
        canDeleteRow: commands.deleteRow?.() ?? false,
        canDeleteColumn: commands.deleteColumn?.() ?? false,
        canDeleteTable: commands.deleteTable?.() ?? false,
      };
    },
  });

  if (!tableState.isActive) return null;

  return (
    <div
      className="notes-editor__table-controls"
      role="group"
      aria-label="Table actions"
    >
      <TableActionButton
        label="Add row"
        icon={BetweenHorizontalEnd}
        disabled={!tableState.canAddRow}
        onAction={() => {
          editor.chain().focus().addRowAfter().run();
        }}
      />
      <TableActionButton
        label="Add column"
        icon={BetweenVerticalEnd}
        disabled={!tableState.canAddColumn}
        onAction={() => {
          editor.chain().focus().addColumnAfter().run();
        }}
      />
      <TableActionButton
        label="Delete row"
        icon={Rows3}
        disabled={!tableState.canDeleteRow}
        onAction={() => {
          editor.chain().focus().deleteRow().run();
        }}
      />
      <TableActionButton
        label="Delete column"
        icon={Columns3}
        disabled={!tableState.canDeleteColumn}
        onAction={() => {
          editor.chain().focus().deleteColumn().run();
        }}
      />
      <TableActionButton
        label="Delete table"
        icon={Trash2}
        disabled={!tableState.canDeleteTable}
        destructive
        onAction={() => {
          editor.chain().focus().deleteTable().run();
        }}
      />
    </div>
  );
}
