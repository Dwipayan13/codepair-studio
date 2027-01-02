import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ChunkErrorBoundary extends React.Component<
  { children: React.ReactNode; onGoHome?: () => void; label?: string },
  State
> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Module failed to load.' };
  }

  componentDidCatch(error: Error) {
    // Log gently without crashing host app
    console.warn('Lazy module load error:', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div style={{ minHeight: '70vh', display: 'grid', placeItems: 'center', padding: 24 }}>
        <div
          style={{
            maxWidth: 460,
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 16,
            padding: 24,
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 20 }}>
            Unable to Load {this.props.label || 'Module'}
          </h2>
          <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5 }}>
            A newer version of CodePair Studio may have been deployed while this tab was open, or your connection interrupted the download.
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn primary sm"
              onClick={() => this.setState({ hasError: false, message: '' })}
            >
              Retry Loading
            </button>
            <button type="button" className="btn sm" onClick={() => window.location.reload()}>
              Reload Page
            </button>
            {this.props.onGoHome && (
              <button type="button" className="btn sm" onClick={this.props.onGoHome}>
                Return Home
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
