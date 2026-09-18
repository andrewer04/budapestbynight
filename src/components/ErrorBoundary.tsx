import { t } from "../lib/i18n";
import { Component, type ErrorInfo, type PropsWithChildren, type ReactNode } from "react";
import { ErrorState } from "./ui";

interface ErrorBoundaryState { error: Error | null }

export class ErrorBoundary extends Component<PropsWithChildren, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) console.error("Portal render failed", error, info.componentStack);
  }

  private retry = () => {
    this.setState({ error: null });
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.error) {
      return <main><ErrorState title={t("The portal encountered an unexpected error")} message={this.state.error.message || t("Reload the portal and try again.")} onRetry={this.retry} /></main>;
    }
    return this.props.children;
  }
}
