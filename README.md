# AutoNotes

A local-first Chrome notes editor built with WXT, React, Tiptap, and IndexedDB.

## Install locally

1. Clone the repository:

   ```bash
   git clone https://github.com/blackridder22/AutoNotes.git
   cd AutoNotes
   ```

2. Run `pnpm install` and `pnpm build`.
3. Open `chrome://extensions`, enable **Developer mode**, and choose
   **Load unpacked**.
4. Select `.output/chrome-mv3`.
5. To use the isolated incognito database, open the extension details and
   enable **Allow in Incognito**.

## Commands

- `pnpm dev` — launch WXT development mode.
- `pnpm build` — produce the unpacked extension in `.output/chrome-mv3`.
- `pnpm zip` — create a distributable extension archive.
- `pnpm check` — run type, lint, test, and production-build gates.

## Architecture

- `entrypoints/` mounts the popup and side panel.
- `src/app/` composes the shared shell and coordinates surface state.
- `src/domain/` contains framework-independent contracts and document helpers.
- `src/data/` owns IndexedDB, autosave, revisions, and live invalidation.
- `src/editor/` isolates Tiptap and its small formatting surface.
- `src/features/` contains notes, history, privacy, settings, and transfer UI.
- `src/ui/` contains purpose-named shared controls.
- `tests/` covers storage, conflicts, history, Markdown, backups, and UI states.

## Privacy

Notes stay in the extension's IndexedDB database. AutoNotes has no backend,
analytics, host permissions, or remote code.

Private drafts remain in memory only. Regular and incognito data are separated
by Chrome's split-incognito context. Exported `.autonotes.json` files contain
notes, revisions, settings, and version metadata—not application source.

## License

AutoNotes is available under the [MIT License](LICENSE).

Copyright © 2026 `@blackridder22/AutoScaleAgency`.
