import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../../../services/api';

/** College setup checklist: the order a new college sets things up, with what is done and what is missing. */
const OrgAcademicsSetup = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiClient
      .get('/academics/setup-status')
      .then((res) => setData(res))
      .catch((err) => setError(err?.response?.data?.message || 'Could not load the setup status.'));
  }, []);

  return (
    <section className="view-section active">
      <div className="view-header" style={{ marginBottom: '16px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: 800, margin: 0 }}>College setup checklist</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '13px', margin: '4px 0 0' }}>
          Work top to bottom. Each step links to its screen; most steps can also be filled from Excel in Systems → Data Import.
        </p>
      </div>

      {error && <div className="card" style={{ padding: '14px', color: '#B91C1C' }}>{error}</div>}
      {!data && !error && <div className="card" style={{ padding: '14px', color: '#64748B' }}>Loading…</div>}

      {data && (
        <>
          <div className="card" style={{ padding: '14px 16px', marginBottom: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: 700, marginBottom: '6px' }}>
              <span>{data.done} of {data.total} steps done{data.activeYear ? ` · Active year ${data.activeYear}` : ''}</span>
              <span>{data.percent}%</span>
            </div>
            <div style={{ height: '8px', borderRadius: '999px', background: '#E2E8F0', overflow: 'hidden' }}>
              <div style={{ width: `${data.percent}%`, height: '100%', background: data.percent === 100 ? '#16A34A' : '#4F46E5' }} />
            </div>
          </div>

          <div className="card" style={{ padding: 0 }}>
            {data.steps.map((s, idx) => (
              <div key={s.key} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', padding: '12px 16px', borderTop: idx ? '1px solid #F1F5F9' : 'none' }}>
                <div
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '50%',
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '12px',
                    fontWeight: 800,
                    background: s.status === 'done' ? '#DCFCE7' : '#FEF3C7',
                    color: s.status === 'done' ? '#166534' : '#92400E',
                  }}
                >
                  {s.status === 'done' ? <i className="fa-solid fa-check"></i> : idx + 1}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: '14px' }}>{s.title}</div>
                  <div style={{ fontSize: '12.5px', color: '#64748B', marginTop: '2px' }}>{s.detail}</div>
                </div>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', whiteSpace: 'nowrap' }}>
                  {s.importType && (
                    <Link to={`/unilms/org/systems/data_import?type=${s.importType}`} style={{ fontSize: '12.5px', fontWeight: 700, color: '#0D9488' }}>
                      Import from Excel
                    </Link>
                  )}
                  <Link to={s.link} style={{ fontSize: '12.5px', fontWeight: 700, color: '#4F46E5' }}>
                    Open →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
};

export default OrgAcademicsSetup;
