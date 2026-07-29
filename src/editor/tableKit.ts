import { TableKit } from "@tiptap/extension-table";

export const autoNotesTableKit = TableKit.configure({
  table: {
    resizable: true,
    cellMinWidth: 72,
    lastColumnResizable: true,
  },
});
