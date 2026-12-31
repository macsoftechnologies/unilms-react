import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import apiClient from '../../services/api';

const formatDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
};

const PublicVerifyToken = () => {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await apiClient.get(`/verify/${token}`);
        setData(res?.data || res);
      } catch (err) {
        setError(err?.response?.data?.message || 'Verification record not found or invalid.');
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F3F4F6', padding: '20px' }}>
      <div style={{ maxWidth: '480px', width: '100%', background: 'var(--c-surface)', borderRadius: '16px', padding: '28px', boxShadow: '0 10px 30px rgba(0,0,0,0.08)' }}>
        <h3 style={{ marginTop: 0, fontWeight: 700, color: 'var(--c-text-strong)' }}>Document Verification</h3>
        {loading && <div style={{ color: 'var(--c-text-muted)' }}>Verifying token...</div>}
        {!loading && error && (
          <div style={{ padding: '14px', background: 'var(--c-danger-bg)', color: '#991B1B', borderRadius: '8px' }}>
            {error}
          </div>
        )}
        {!loading && data && (
          <div style={{ display: 'grid', gap: '10px', fontSize: '14px' }}>
            <div style={{ padding: '10px 14px', borderRadius: '8px', background: data.valid ? '#D1FAE5' : '#FEE2E2', color: data.valid ? '#065F46' : '#991B1B', fontWeight: 700 }}>
              Status: {data.status}
            </div>
            <div><strong>Institution:</strong> {data.institutionName}</div>
            <div><strong>Document Type:</strong> {data.documentType}</div>
            <div><strong>Document Number:</strong> {data.documentNumber}</div>
            <div><strong>Holder Name:</strong> {data.holderName}</div>
            {data.programName && <div><strong>Program:</strong> {data.programName}</div>}
            {data.examName && <div><strong>Examination:</strong> {data.examName}</div>}
            {data.amount !== undefined && data.amount !== null && (
              <div><strong>Amount:</strong> ₹{Number(data.amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            )}
            <div><strong>Issued On:</strong> {formatDate(data.issuedAt)}</div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PublicVerifyToken;
