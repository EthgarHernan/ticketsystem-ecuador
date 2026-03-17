import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component } from "react";

const defaultError = {
  code: "UI_001",
  message: "Ocurrio un error inesperado en la interfaz.",
};

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
    };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error, errorInfo) {
    if (this.props.onError) {
      this.props.onError(error, errorInfo);
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const error = this.state.error || defaultError;

    return (
      <div className="flex min-h-screen items-center justify-center bg-bgDark px-6 text-textLight">
        <div className="w-full max-w-xl rounded-3xl border border-white/10 bg-white/5 p-8 shadow-soft backdrop-blur">
          <div className="mb-6 flex items-center gap-4">
            <div className="rounded-2xl bg-red-500/15 p-3 text-red-300">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <div>
              <p className="text-sm uppercase tracking-[0.3em] text-white/50">Error de interfaz</p>
              <h1 className="font-heading text-2xl font-bold">Necesitamos recargar esta vista</h1>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-white/10 bg-black/20 p-4 text-sm text-white/80">
            <p><span className="font-semibold">Codigo:</span> {error.code || defaultError.code}</p>
            <p><span className="font-semibold">Detalle:</span> {error.message || defaultError.message}</p>
          </div>

          <button
            type="button"
            onClick={this.handleRetry}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
          >
            <RotateCcw className="h-4 w-4" />
            Reintentar
          </button>
        </div>
      </div>
    );
  }
}
