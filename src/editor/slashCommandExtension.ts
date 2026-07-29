import { Extension } from "@tiptap/react";
import Suggestion, {
  type SuggestionKeyDownProps,
  type SuggestionProps,
} from "@tiptap/suggestion";

import { filterSlashCommands, type SlashCommandItem } from "./slashCommands";

export type SlashSuggestionProps = SuggestionProps<
  SlashCommandItem,
  SlashCommandItem
>;

export interface SlashCommandLifecycle {
  onStart: (props: SlashSuggestionProps) => void;
  onUpdate: (props: SlashSuggestionProps) => void;
  onExit: () => void;
  onKeyDown: (props: SuggestionKeyDownProps) => boolean;
}

export function createSlashCommandExtension(
  lifecycle: SlashCommandLifecycle,
): Extension {
  return Extension.create({
    name: "autoNotesSlashCommands",

    addProseMirrorPlugins() {
      const editor = this.editor;

      return [
        Suggestion<SlashCommandItem, SlashCommandItem>({
          editor,
          char: "/",
          allowedPrefixes: [" "],
          decorationClass: "notes-editor__slash-trigger",
          placement: "bottom-start",
          offset: { mainAxis: 8, crossAxis: 0 },
          items: ({ query }) => filterSlashCommands(query),
          allow: ({ state, range }) => {
            const cursor = state.doc.resolve(range.from);
            return editor.isEditable && cursor.parent.type.name === "paragraph";
          },
          command: ({ editor: currentEditor, range, props }) => {
            props.run(currentEditor, range);
          },
          render: () => ({
            onStart: lifecycle.onStart,
            onUpdate: lifecycle.onUpdate,
            onExit: lifecycle.onExit,
            onKeyDown: lifecycle.onKeyDown,
          }),
        }),
      ];
    },
  });
}
