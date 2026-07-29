import {
  Database,
  Download,
  Info,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import type { AppSettings, ThemePreference } from "../../domain/types";

interface SettingsViewProps {
  settings: AppSettings;
  noteCount: number;
  revisionCount: number;
  approximateBytes: number;
  isIncognito: boolean;
  onThemeChange: (theme: ThemePreference) => void;
  onExportAll: () => void;
  onImportDocuments: () => void;
  onImportAll: () => void;
  onDeleteAll: () => void;
}

const themes: Array<{ value: ThemePreference; label: string }> = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

function formatDataUsage(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

export function SettingsView({
  settings,
  noteCount,
  revisionCount,
  approximateBytes,
  isIncognito,
  onThemeChange,
  onExportAll,
  onImportDocuments,
  onImportAll,
  onDeleteAll,
}: SettingsViewProps) {
  return (
    <section
      className="settings-view view-enter"
      aria-labelledby="settings-title"
    >
      <div className="section-heading">
        <div>
          <h1 id="settings-title">Settings</h1>
          <p>Appearance, privacy, and portable local data.</p>
        </div>
      </div>

      <section className="settings-section" aria-labelledby="appearance-title">
        <div className="settings-section__lead">
          <h2 id="appearance-title">Appearance</h2>
          <p>Use your system theme or choose one for AutoNotes.</p>
        </div>
        <fieldset className="segmented-control">
          <legend className="sr-only">Theme</legend>
          {themes.map((theme) => (
            <label key={theme.value}>
              <input
                type="radio"
                name="theme"
                value={theme.value}
                checked={settings.theme === theme.value}
                onChange={() => onThemeChange(theme.value)}
              />
              <span>{theme.label}</span>
            </label>
          ))}
        </fieldset>
      </section>

      <section className="settings-section" aria-labelledby="data-title">
        <div className="settings-section__lead settings-section__lead--icon">
          <Database size={17} />
          <div>
            <h2 id="data-title">Local data</h2>
            <p>
              {noteCount} {noteCount === 1 ? "note" : "notes"} · {revisionCount}{" "}
              {revisionCount === 1 ? "revision" : "revisions"} ·{" "}
              {formatDataUsage(approximateBytes)}
            </p>
          </div>
        </div>
        <div className="settings-actions">
          <button
            type="button"
            className="button button--quiet"
            onClick={onExportAll}
          >
            <Download size={15} />
            Export all
          </button>
          <button
            type="button"
            className="button button--quiet"
            onClick={onImportDocuments}
          >
            <Upload size={15} />
            Import documents
          </button>
          <button
            type="button"
            className="button button--quiet"
            onClick={onImportAll}
          >
            <Upload size={15} />
            Import all
          </button>
          <button
            type="button"
            className="button button--danger-quiet"
            onClick={onDeleteAll}
          >
            <Trash2 size={15} />
            Delete all data
          </button>
        </div>
      </section>

      <section className="settings-section" aria-labelledby="privacy-title">
        <div className="settings-section__lead settings-section__lead--icon">
          <ShieldCheck size={17} />
          <div>
            <h2 id="privacy-title">Privacy</h2>
            <p>
              Notes never leave this browser. Private drafts are never written
              to storage.
            </p>
          </div>
        </div>
        <p className="settings-note">
          {isIncognito
            ? "This is an isolated incognito session. Its notes disappear after every incognito window closes."
            : "To use AutoNotes in Incognito, enable “Allow in Incognito” from chrome://extensions."}
        </p>
      </section>

      <section
        className="settings-section settings-section--about"
        aria-labelledby="about-title"
      >
        <Info size={16} />
        <div>
          <h2 id="about-title">AutoNotes 0.1.0</h2>
          <p>Backup schema v1 · IndexedDB schema v1</p>
        </div>
      </section>
    </section>
  );
}
