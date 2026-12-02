import { Component, type ReactNode } from "react";
import { RotateCw, TriangleAlert } from "lucide-react";
import { Button, EmptyState } from "my-you-eye";

/**
 * Last line of defence: an error while drawing the page shows this with a Reload button, never an empty window
 * (2026-12-02: one bad value from the server blanked the desktop app until it was restarted).
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    // Logged so the desktop app's renderer log keeps it (desktop/main.js).
    console.error("Ametone UI error:", error, info.componentStack ?? "");
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <EmptyState
          icon={<TriangleAlert aria-hidden />}
          title="Something went wrong"
          description={`The page hit an error and stopped. Reload to carry on; your library is fine. (${this.state.error.message})`}
          action={<Button variant="primary" onClick={() => location.reload()}><RotateCw aria-hidden /> Reload</Button>}
        />
      </div>
    );
  }
}
