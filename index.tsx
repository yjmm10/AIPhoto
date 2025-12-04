import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

class ErrorBoundary extends React.Component<{children: React.ReactNode}, {hasError: boolean, error: any}> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error("ErrorBoundary caught an error", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white p-4 font-sans">
          <div className="bg-slate-800 border border-red-500/30 p-8 rounded-2xl max-w-lg w-full shadow-2xl">
            <div className="flex items-center gap-3 mb-4 text-red-400">
               <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
               </svg>
               <h2 className="text-xl font-bold">出错了 (Something went wrong)</h2>
            </div>
            <p className="text-slate-300 mb-6 leading-relaxed">
              应用程序遇到意外错误。请尝试刷新页面。
              <br/>
              <span className="text-slate-500 text-sm">The application crashed. Please reload.</span>
            </p>
            
            <div className="bg-black/50 p-4 rounded-lg mb-6 overflow-auto max-h-40 border border-white/5">
              <code className="text-xs text-red-300 font-mono">
                {this.state.error?.message || this.state.error?.toString() || "Unknown Error"}
              </code>
            </div>

            <button 
              onClick={() => window.location.reload()} 
              className="w-full py-3 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white rounded-xl font-medium transition-all shadow-lg shadow-indigo-500/25"
            >
              刷新页面 (Reload)
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);