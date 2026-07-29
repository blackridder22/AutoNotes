import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "AutoNotes",
    description: "Fast, private notes in a popup and side panel.",
    minimum_chrome_version: "116",
    incognito: "split",
    action: {
      default_title: "Open AutoNotes",
      default_icon: {
        "16": "icon/16.png",
        "32": "icon/32.png",
      },
    },
    icons: {
      "16": "icon/16.png",
      "32": "icon/32.png",
      "48": "icon/48.png",
      "128": "icon/128.png",
    },
  },
});
