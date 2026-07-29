import type { AppSettings, JSONContent } from "./types";

export const DEFAULT_SETTINGS: AppSettings = {
  version: 1,
  theme: "system",
};

export function createEmptyDocument(): JSONContent {
  return {
    type: "doc",
    content: [{ type: "paragraph" }],
  };
}
