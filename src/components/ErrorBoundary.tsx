import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F3EB] text-[#252321] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#FFFCF7] border border-[#E6DDD0] p-8 space-y-4">
            <p className="text-xs tracking-widest uppercase text-[#7A6338]">AUREMIST Perfumery</p>
            <h1 className="font-serif text-3xl text-[#252321]">Something interrupted this view</h1>
            <p className="text-sm text-[#57514C] leading-relaxed">
              We could not complete the last request. You can reload the page or return to the storefront.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-5 py-2.5 bg-[#422638] text-[#FFFCF7] text-sm font-medium hover:bg-[#331C2B] transition-colors"
              >
                Reload Page
              </button>
              <a
                href="/"
                className="px-5 py-2.5 border border-[#D4C7B4] text-[#252321] text-sm font-medium hover:bg-[#F7F3EB] transition-colors"
              >
                Return Home
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
