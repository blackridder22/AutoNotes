import { AlertTriangle } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  error: Error | null;
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  override state: AppErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("AutoNotes failed to render.", error, info);
  }

  override render() {
    if (!this.state.error) return this.props.children;

    return (
      <main className="fatal-state">
        <AlertTriangle size={24} aria-hidden="true" />
        <h1>AutoNotes could not open.</h1>
        <p>{this.state.error.message}</p>
        <button
          type="button"
          className="button button--primary"
          onClick={() => window.location.reload()}
        >
          Reload extension
        </button>
      </main>
    );
  }
}
