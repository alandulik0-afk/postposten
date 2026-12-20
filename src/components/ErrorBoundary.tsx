import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Ett oväntat fel uppstod i gränssnittet.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] px-6 py-12">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-red-50 text-[#DC2626] flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-[#0B1220]">Något gick fel</h1>
            <p className="mt-2 text-sm text-slate-600">
              POSTPOSTEN stötte på ett tekniskt fel. Prova att ladda om vyn.
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="mt-6 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Försök igen
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
