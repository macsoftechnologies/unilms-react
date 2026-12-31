import React, { useState, useEffect } from 'react';
import libraryService from '../../../services/library.service';
import { notify } from '../../../utils/notify';

const formatDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
};

const LmsPortalLibrary = () => {
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await libraryService.getIssues({ limit: 100 });
        const list = Array.isArray(res) ? res : (res?.items || res?.data || []);
        setIssues(Array.isArray(list) ? list : []);
      } catch (err) {
        notify(err?.response?.data?.message || 'Failed to load issued library books.', 'error');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const activeCount = issues.filter((i) => !['RETURNED', 'LOST'].includes(String(i.status || '').toUpperCase())).length;

  return (
    <div style={{ padding: '18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}>My Library Books</h2>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--c-text-muted)' }}>
            View books issued to your library account, due dates, and any overdue fines.
          </p>
        </div>
        <span className="badge bg-primary" style={{ fontSize: '12px', padding: '6px 12px', borderRadius: '8px' }}>
          {activeCount} Active Borrowed
        </span>
      </div>

      <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '18px' }}>
        {loading ? (
          <div style={{ padding: '18px', textAlign: 'center', color: 'var(--c-text-muted)' }}>Loading issued books...</div>
        ) : issues.length === 0 ? (
          <div style={{ padding: '20px', textAlign: 'center', color: 'var(--c-text-muted)' }}>
            No library books have been issued to your account yet.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover" style={{ fontSize: '13px' }}>
              <thead>
                <tr>
                  <th>Accession No</th>
                  <th>Book Title</th>
                  <th>Issue Date</th>
                  <th>Due Date</th>
                  <th>Return Date</th>
                  <th>Fine</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {issues.map((i) => {
                  const status = String(i.status || 'ISSUED').toUpperCase();
                  const isOverdue = status === 'ISSUED' && i.dueDate && new Date(i.dueDate) < new Date();
                  return (
                    <tr key={i.id}>
                      <td><code>{i.book?.accessionNo || '—'}</code></td>
                      <td>
                        <strong>{i.book?.title || 'Book'}</strong>
                        {i.book?.author && <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{i.book.author}</div>}
                      </td>
                      <td>{formatDate(i.issueDate)}</td>
                      <td style={{ color: isOverdue ? '#DC2626' : 'inherit', fontWeight: isOverdue ? 700 : 400 }}>
                        {formatDate(i.dueDate)} {isOverdue ? '(Overdue)' : ''}
                      </td>
                      <td>{formatDate(i.returnDate)}</td>
                      <td>{Number(i.fineAmount) > 0 ? `₹${Number(i.fineAmount).toLocaleString('en-IN')}` : '₹0'}</td>
                      <td>
                        <span className={`badge ${status === 'RETURNED' ? 'bg-success' : status === 'LOST' || isOverdue ? 'bg-danger' : 'bg-warning text-dark'}`}>
                          {status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default LmsPortalLibrary;
