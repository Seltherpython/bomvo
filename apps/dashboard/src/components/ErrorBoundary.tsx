import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ServerCrash } from 'lucide-react';

interface Props {
  children: ReactNode;
  title?: string;
  /** Rendered instead of the default message; receives the error. */
  fallback?: (error: Error, reset: () => void) => ReactNode;
}

interface State {
  error: Error | null;
}

/** Keeps a failing 3D scene (e.g. no WebGL) from taking the whole app down. */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[bomvo] Uncaught render error', error, info.componentStack);
  }

  reset = () => this.setState({ error: null });

  override render() {
    if (!this.state.error) return this.props.children;
    if (this.props.fallback) return this.props.fallback(this.state.error, this.reset);
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center p-6" role="alert">
        <div className="glass rounded-2xl px-6 py-5 max-w-[460px] flex flex-col gap-3">
          <div className="flex items-center gap-2 text-failed">
            <ServerCrash size={18} aria-hidden="true" />
            <h2 className="text-[15px] font-semibold text-ink">{this.props.title ?? 'Something went wrong'}</h2>
          </div>
          <p className="text-[13px] text-muted leading-relaxed break-words">{this.state.error.message}</p>
          <p className="text-[12.5px] text-faint">
            The 3D universe could not be drawn. You can try again or reload the page. If it still fails, share the error
            above and your browser and device. The session, project and activity panels remain available.
          </p>
          <button type="button" className="btn btn-primary self-start" onClick={this.reset}>
            Try again
          </button>
        </div>
      </div>
    );
  }
}
