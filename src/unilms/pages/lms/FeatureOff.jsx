import React from 'react';
import { useNavigate } from 'react-router-dom';

const FeatureOff = ({ featureName = 'This feature' }) => {
  const navigate = useNavigate();
  return (
    <div style={{ minHeight: '62vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '18px' }}>
      <div
        style={{
          maxWidth: '720px',
          width: '100%',
          background: 'linear-gradient(135deg, #EEF2FF 0%, #F5F3FF 100%)',
          border: '1px solid #DDD6FE',
          borderRadius: '22px',
          padding: '18px 22px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          alignItems: 'center',
          gap: '16px',
          boxShadow: '0 14px 36px rgba(83, 58, 253, 0.08)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <img
            src="/images/lms/feature-locked.jpg"
            alt="Feature not included"
            style={{ width: '100%', maxWidth: '220px', borderRadius: '16px', objectFit: 'cover' }}
          />
        </div>
        <div>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: 'var(--c-brand)',
              color: '#fff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '15px',
              marginBottom: '12px',
            }}
          >
            <i className="fa-solid fa-lock"></i>
          </div>
          <h2 style={{ margin: '0 0 8px', fontSize: '20px', fontWeight: 700, color: '#0d253d' }}>
            Not Included in Your Plan
          </h2>
          <p style={{ margin: '0 0 18px', fontSize: '13px', color: 'var(--c-text)', lineHeight: 1.55 }}>
            {featureName} is not enabled for your institution. Contact your college office to request access.
          </p>
          <button
            type="button"
            onClick={() => navigate('/unilms/lms/dashboard')}
            style={{
              background: 'var(--c-brand)',
              color: '#fff',
              border: 'none',
              borderRadius: '999px',
              padding: '10px 22px',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(83, 58, 253, 0.25)',
            }}
          >
            Back to Dashboard →
          </button>
        </div>
      </div>
    </div>
  );
};

export default FeatureOff;
