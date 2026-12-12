import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

const BaseComponent = React.Component as unknown as new (
  props: ErrorBoundaryProps
) => {
  props: ErrorBoundaryProps;
  state: ErrorBoundaryState;
  setState: (
    next:
      | Partial<ErrorBoundaryState>
      | ((prev: ErrorBoundaryState) => Partial<ErrorBoundaryState>)
  ) => void;
};

export class ErrorBoundary extends BaseComponent {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error?.message || "An unexpected error occurred.";
    try {
      const parsed = JSON.parse(readable);
      if (parsed?.operationType && parsed?.error) {
        readable = `Database ${parsed.operationType} action failed: ${parsed.error}`;
      }
    } catch {
      // plain string message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error("[ErrorBoundary] Caught error:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen surface-stone-gallery flex items-center justify-center p-6">
          <div className="relative z-10 signage-float max-w-lg w-full p-8 text-center">
            <div className="w-12 h-12 border-2 border-[var(--color-danger)] bg-[color-mix(in_oklch,var(--color-danger)_12%,transparent)] text-[var(--color-danger)] flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-bold text-[var(--color-ink)] mb-2">
              Workspace action interrupted
            </h1>
            <p className="text-sm text-[var(--color-muted)] mb-6 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: "" });
                window.location.href = "/";
              }}
              className="wf-btn wf-btn-ink inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Return to Citizen Desk
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
