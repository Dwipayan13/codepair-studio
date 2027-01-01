import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './styles/classroom.css';
import './styles/assessment.css';
import './styles/visualizer.css';
import './styles/design-v3.css';

interface ErrorBoundaryState {
  error: Error | null;
}

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('CodePair UI Error:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="room-error" style={{ padding: 24, textAlign: 'center' }}>
          <h2 style={{ color: '#fda4af', margin: 0 }}>Something went wrong</h2>
          <p style={{ maxWidth: 520 }}>{this.state.error.message}</p>
          <button
            className="btn primary"
            onClick={() => {
              window.location.hash = '';
              window.location.reload();
            }}
          >
            Back to Dashboard
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
