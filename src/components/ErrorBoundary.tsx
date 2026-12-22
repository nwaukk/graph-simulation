import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Download, RefreshCw, RotateCcw } from 'lucide-react';
import { getDesktopApi } from '../core/desktop';
import { recordAppError } from '../core/errorLog';
import { downloadTextFile } from '../core/browserExport';
import { exportAllStoredBackupJson, resetStoredLayoutToDefault } from '../core/storage';

interface ErrorBoundaryProps {
  panelName: string;
  children: ReactNode;
  isAppLevel?: boolean;
  onResetPanel?: () => void;
  fallbackView?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorStack: string;
  retryKey: number;
  backupBusy: boolean;
  backupNote: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    errorStack: '',
    retryKey: 0,
    backupBusy: false,
    backupNote: null,
  };

  public static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
      errorStack: error?.stack || '',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    const stack = [error?.stack, info?.componentStack].filter(Boolean).join('\n');
    const message = error?.message || 'Unexpected rendering error';
    recordAppError({
      source: this.props.panelName,
      activeView: this.props.fallbackView,
      message,
      stack,
      kind: 'render',
    });
    getDesktopApi()?.logError({
      source: this.props.panelName,
      message,
      stack,
    });
    console.error(`[GraphBook Pro] Error in ${this.props.panelName}:`, error, info);
  }

  private handleRetry = (): void => {
    this.setState((prev) => ({
      hasError: false,
      errorMessage: '',
      errorStack: '',
      backupNote: null,
      retryKey: prev.retryKey + 1,
    }));
  };

  private handleResetPanel = (): void => {
    try {
      this.props.onResetPanel?.();
    } catch {
      // Ignore reset handler errors
    }
    this.setState((prev) => ({
      hasError: false,
      errorMessage: '',
      errorStack: '',
      backupNote: null,
      retryKey: prev.retryKey + 1,
    }));
  };

  private handleReloadApp = (): void => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleResetAppLayout = async (): Promise<void> => {
    try {
      await resetStoredLayoutToDefault();
    } catch {
      // Reload anyway after attempting layout reset
    }
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleDownloadBackup = async (): Promise<void> => {
    this.setState({ backupBusy: true, backupNote: null });
    try {
      const jsonText = await exportAllStoredBackupJson();
      const stamp = new Date().toISOString().slice(0, 10);
      downloadTextFile(
        `graphbook-pro-recovery-backup-${stamp}.json`,
        jsonText,
        'application/json;charset=utf-8',
      );
      this.setState({
        backupBusy: false,
        backupNote: 'Backup downloaded safely.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not read saved notebooks.';
      this.setState({
        backupBusy: false,
        backupNote: `Backup failed: ${msg}`,
      });
    }
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.isAppLevel) {
        return (
          <div
            role="alert"
            className="flex min-h-screen w-screen flex-col items-center justify-center bg-[#DDE3E0] p-6 text-center text-[#1B2A4A]"
          >
            <div className="w-full max-w-lg rounded border border-[#B42318]/40 bg-[#FEFEFC] p-6 shadow-md">
              <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-[#B42318]" aria-hidden="true" />
              <h1 className="text-lg font-bold">GraphBook Pro hit a problem</h1>
              <p className="mt-2 text-sm text-[#4A5A78]">
                Your saved notebooks have not been deleted. You can reload the app, reset the
                layout to default, or download a backup copy of your notebooks right now.
              </p>
              {this.state.errorMessage && (
                <p className="mt-3 rounded border border-[#C5D0CB] bg-[#F7F9F8] px-3 py-2 text-left font-mono text-xs text-[#1B2A4A] break-words">
                  {this.state.errorMessage}
                </p>
              )}
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={this.handleReloadApp}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded bg-[#1F5FBF] px-4 py-2 text-sm font-bold text-white hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F5FBF]"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Reload
                </button>
                <button
                  type="button"
                  onClick={() => void this.handleResetAppLayout()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded border border-[#C5D0CB] bg-[#F7F9F8] px-4 py-2 text-sm font-bold text-[#1B2A4A] hover:bg-[#EAEFED] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F5FBF]"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Reset layout
                </button>
                <button
                  type="button"
                  disabled={this.state.backupBusy}
                  onClick={() => void this.handleDownloadBackup()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded border border-[#C5D0CB] bg-[#FEFEFC] px-4 py-2 text-sm font-bold text-[#1B2A4A] hover:bg-[#F7F9F8] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F5FBF]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {this.state.backupBusy ? 'Preparing backup…' : 'Download backup of my notebooks'}
                </button>
              </div>
              {this.state.backupNote && (
                <p className="mt-3 text-xs font-semibold text-[#1B2A4A]" role="status">
                  {this.state.backupNote}
                </p>
              )}
            </div>
          </div>
        );
      }

      return (
        <div
          role="alert"
          data-error-boundary-panel={this.props.panelName}
          className="flex h-full w-full flex-col items-center justify-center rounded border border-[#B42318]/40 bg-[#FEFEFC] p-6 text-center text-[#1B2A4A]"
        >
          <AlertTriangle className="mb-3 h-7 w-7 text-[#B42318]" aria-hidden="true" />
          <h2 className="text-base font-bold">This panel hit a problem</h2>
          <p className="mt-1 text-xs font-semibold text-[#4A5A78]">{this.props.panelName}</p>
          <p className="mt-2 max-w-sm text-sm text-[#4A5A78] break-words">
            {this.state.errorMessage}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex min-h-[44px] items-center gap-2 rounded bg-[#1F5FBF] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F5FBF]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </button>
            <button
              type="button"
              onClick={this.handleResetPanel}
              className="inline-flex min-h-[44px] items-center gap-2 rounded border border-[#C5D0CB] bg-[#F7F9F8] px-4 py-2 text-sm font-semibold text-[#1B2A4A] hover:bg-[#EAEFED] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F5FBF]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reset this panel
            </button>
          </div>
        </div>
      );
    }

    return (
      <div key={this.state.retryKey} className="contents">
        {this.props.children}
      </div>
    );
  }
}
