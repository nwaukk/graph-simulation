import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  panelName: string;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected rendering error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[GraphBook Pro] Error in ${this.props.panelName}:`, error, info);
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex h-full w-full flex-col items-center justify-center rounded border border-[#D9534F]/40 bg-[#FEFEFC] p-6 text-center text-[#1B2A4A]"
        >
          <AlertTriangle className="mb-3 h-7 w-7 text-[#D9534F]" aria-hidden="true" />
          <h2 className="text-base font-bold">{this.props.panelName} could not be displayed</h2>
          <p className="mt-1 max-w-sm text-sm text-[#4A5A78]">
            {this.state.errorMessage} Try reloading this panel.
          </p>
          <button
            type="button"
            onClick={this.handleReset}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded border border-[#C5D0CB] bg-[#F7F9F8] px-4 py-2 text-sm font-semibold text-[#1B2A4A] hover:bg-[#EAEFED]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reload panel
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
