import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null, isChunkError: false };
  }

  static getDerivedStateFromError(error) {
    const isChunk =
      /Failed to fetch dynamically imported module/i.test(error?.message || '') ||
      /error loading dynamically imported module/i.test(error?.message || '') ||
      /Importing a module script failed/i.test(error?.message || '');
    return { hasError: true, error, isChunkError: isChunk };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
    this.setState({ errorInfo });

    const isChunk =
      /Failed to fetch dynamically imported module/i.test(error?.message || '') ||
      /error loading dynamically imported module/i.test(error?.message || '') ||
      /Importing a module script failed/i.test(error?.message || '');

    if (isChunk) {
      const lastReload = window.sessionStorage.getItem('unilms_chunk_reload');
      const now = Date.now();
      if (!lastReload || now - parseInt(lastReload, 10) > 10000) {
        window.sessionStorage.setItem('unilms_chunk_reload', now.toString());
        setTimeout(() => {
          window.location.reload();
        }, 150);
      }
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      if (this.state.isChunkError) {
        return (
          <div style={{
            padding: '40px 20px',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            minHeight: '400px'
          }}>
            <div style={{
              background: 'var(--c-surface)',
              borderRadius: '16px',
              border: '1px solid var(--c-border)',
              boxShadow: '0 10px 25px rgba(0, 0, 0, 0.05)',
              padding: '22px',
              maxWidth: '480px',
              width: '100%',
              textAlign: 'center'
            }}>
              <div style={{
                width: '54px',
                height: '54px',
                borderRadius: '50%',
                background: 'var(--c-brand-tint)',
                color: 'var(--c-brand)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                margin: '0 auto 16px'
              }}>
                <i className="fa-solid fa-arrows-rotate fa-spin"></i>
              </div>
              <h3 style={{ margin: '0 0 8px', fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                Updating Campus Portal
              </h3>
              <p style={{ margin: '0 0 20px', color: 'var(--c-text-muted)', fontSize: '13px', lineHeight: '1.5' }}>
                A newer build of the portal was deployed. Refreshing your session with the latest modules...
              </p>
              <button
                type="button"
                onClick={this.handleReset}
                className="btn btn-primary"
                style={{
                  padding: '10px 24px',
                  borderRadius: '10px',
                  background: 'var(--c-brand)',
                  color: '#fff',
                  border: 'none',
                  fontWeight: '700',
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                Reload Now
              </button>
            </div>
          </div>
        );
      }
      return (
        <div style={{
          padding: '40px 20px',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '400px'
        }}>
          <div style={{
            background: 'var(--c-surface)',
            borderRadius: '16px',
            border: '1px solid #FECACA',
            boxShadow: '0 10px 25px rgba(239, 68, 68, 0.08)',
            padding: '22px',
            maxWidth: '540px',
            width: '100%',
            textAlign: 'center'
          }}>
            <div style={{
              width: '54px',
              height: '54px',
              borderRadius: '14px',
              background: 'var(--c-danger-bg)',
              color: 'var(--c-danger-fg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '20px',
              margin: '0 auto 16px'
            }}>
              <i className="fa-solid fa-triangle-exclamation"></i>
            </div>
            <h3 style={{ margin: '0 0 8px', fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
              Component Render Notice
            </h3>
            <p style={{ margin: '0 0 16px', color: 'var(--c-text-muted)', fontSize: '13px', lineHeight: '1.5' }}>
              An unexpected display issue occurred in this section. The campus platform recovered gracefully to keep your session secure.
            </p>
            {this.state.error?.message && (
              <div style={{
                background: 'var(--c-surface-subtle)',
                border: '1px solid var(--c-border)',
                borderRadius: '8px',
                padding: '10px 14px',
                fontSize: '12px',
                fontFamily: 'monospace',
                color: 'var(--c-danger-fg)',
                textAlign: 'left',
                marginBottom: '20px',
                overflowX: 'auto'
              }}>
                {this.state.error.message}
              </div>
            )}
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={this.handleReset}
                style={{
                  background: 'var(--c-brand)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '10px 20px',
                  fontWeight: '700',
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                <i className="fa-solid fa-rotate-right" style={{ marginRight: '8px' }}></i> Reload View
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
