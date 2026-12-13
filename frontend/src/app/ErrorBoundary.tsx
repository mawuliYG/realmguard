import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('RealmGuard UI error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-surface p-gutter-xl">
          <div className="flex max-w-md flex-col gap-gutter-md rounded-lg border border-outline-variant bg-surface-container-low p-gutter-xl text-center">
            <h1 className="font-headline text-headline-lg text-on-surface">
              The workspace hit an unexpected error
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Reload the page to start a fresh session. No contract source was
              executed or persisted.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mx-auto inline-flex items-center justify-center rounded-[8px] bg-primary-container px-gutter-lg py-gutter-sm font-label text-label-lg text-on-primary-container transition-colors duration-state-change hover:bg-inverse-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              Reload workspace
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
