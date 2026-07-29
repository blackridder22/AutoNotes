import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AppErrorBoundary } from "./AppErrorBoundary";
import { AutoNotesApp } from "./AutoNotesApp";
import "../styles/global.css";

export type Surface = "popup" | "sidepanel";

export function mountAutoNotes(surface: Surface): void {
  const root = document.querySelector<HTMLDivElement>("#root");
  if (!root) {
    throw new Error("AutoNotes root element was not found.");
  }

  createRoot(root).render(
    <StrictMode>
      <AppErrorBoundary>
        <AutoNotesApp surface={surface} />
      </AppErrorBoundary>
    </StrictMode>,
  );
}
