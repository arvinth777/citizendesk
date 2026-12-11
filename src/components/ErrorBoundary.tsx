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
          <div className="relative z-10 gallery-surface max-w-lg w-full rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-full bg-[#d94126]/12 text-[#d94126] flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="font-serif text-2xl font-medium text-[#111315] dark:text-[#f4f2ec] mb-2">
              Workspace Action Interrupted
            </h1>
            <p className="text-sm text-stone-600 dark:text-stone-300 mb-6 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: "" });
                window.location.href = "/";
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#111315] text-white dark:bg-[#f4f2ec] dark:text-[#111315] hover:bg-[#d94126] hover:text-white transition-colors text-sm font-medium cursor-pointer"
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
