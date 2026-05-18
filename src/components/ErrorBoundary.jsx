import { Component } from "react";

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error) {
    try {
      // eslint-disable-next-line no-console
      console.error("UI ErrorBoundary", error);
    } catch {}
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    const title = this.props.title || "Something went wrong";
    return (
      <div className="hb-app-root px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
          <div className="text-xs font-black uppercase tracking-widest text-rose-600">Error</div>
          <div className="text-lg font-bold text-slate-900">{title}</div>
          <div className="text-sm text-slate-600">
            Try refreshing the page. If it keeps happening, share a screenshot with support.
          </div>
          <div className="pt-2">
            <button
              type="button"
              className="rounded-xl bg-slate-900 px-4 h-10 text-sm font-semibold text-white hover:bg-slate-800"
              onClick={() => window.location.reload()}
            >
              Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}

