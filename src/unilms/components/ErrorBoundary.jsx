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
              background: '#fff',
              borderRadius: '16px',
              border: '1px solid #E2E8F0',
              boxShadow: '0 10px 25px rgba(0, 0, 0, 0.05)',
              padding: '32px',
              maxWidth: '480px',
              width: '100%',
              textAlign: 'center'
            }}>
              <div style={{
                width: '54px',
                height: '54px',
                borderRadius: '50%',
                background: '#EEF2FF',
                color: '#6366F1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '24px',
                margin: '0 auto 16px'
              }}>
                <i className="fa-solid fa-arrows-rotate fa-spin"></i>
              </div>
              <h3 style={{ margin: '0 0 8px', fontSize: '18px', fontWeight: '800', color: '#0F172A' }}>
                Updating Campus Portal
              </h3>
              <p style={{ margin: '0 0 20px', color: '#64748B', fontSize: '13.5px', lineHeight: '1.5' }}>
                A newer build of the portal was deployed. Refreshing your session with the latest modules...
              </p>
              <button
                type="button"
                onClick={this.handleReset}
                className="btn btn-primary"
                style={{
                  padding: '10px 24px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #6366F1 0%, #4F46E5 100%)',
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
            background: '#fff',
            borderRadius: '16px',
            border: '1px solid #FECACA',
            boxShadow: '0 10px 25px rgba(239, 68, 68, 0.08)',
            padding: '32px',
            maxWidth: '540px',
            width: '100%',
            textAlign: 'center'
          }}>
            <div style={{
              width: '54px',
              height: '54px',
              borderRadius: '14px',
              background: '#FEE2E2',
              color: '#DC2626',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '24px',
              margin: '0 auto 16px'
            }}>
              <i className="fa-solid fa-triangle-exclamation"></i>
            </div>
            <h3 style={{ margin: '0 0 8px', fontSize: '18px', fontWeight: '800', color: '#0F172A' }}>
              Component Render Notice
            </h3>
            <p style={{ margin: '0 0 16px', color: '#64748B', fontSize: '13.5px', lineHeight: '1.5' }}>
              An unexpected display issue occurred in this section. The campus platform recovered gracefully to keep your session secure.
            </p>
            {this.state.error?.message && (
              <div style={{
                background: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: '8px',
                padding: '10px 14px',
                fontSize: '12px',
                fontFamily: 'monospace',
                color: '#DC2626',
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
                  background: 'linear-gradient(135deg, #7C3AED, #6D28D9)',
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
