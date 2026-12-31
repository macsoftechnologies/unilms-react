import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { internshipV2Service } from '../../services/internshipV2.service';

export default function PublicVerifyCertificate() {
  const [params] = useSearchParams();
  const [code, setCode] = useState(params.get('code') || '');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const verify = async (targetCode) => {
    if (!targetCode) return;
    setError('');
    setResult(null);
    try {
      const r = await internshipV2Service.verifyCertificate(targetCode);
      setResult(r);
    } catch (err) {
      setError(err.message || 'Certificate not found.');
    }
  };

  useEffect(() => {
    const initial = params.get('code');
    if (initial) verify(initial);
  }, []);

  return (
    <div style={{ maxWidth: '580px', margin: '60px auto', padding: '24px', background: 'var(--c-surface)', borderRadius: '14px', border: '1px solid var(--c-border)' }}>
      <h2 style={{ marginTop: 0 }}>Verify Internship Certificate</h2>
      <form onSubmit={(e) => { e.preventDefault(); verify(code); }} style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="Enter 12-character verification code" className="form-control" />
        <button type="submit" className="btn btn-primary">Verify</button>
      </form>
      {error && <div style={{ padding: '12px', background: 'var(--c-danger-bg)', color: '#991B1B', borderRadius: '8px' }}>{error}</div>}
      {result && (
        <div style={{ padding: '16px', background: result.status === 'Valid' ? '#ECFDF5' : '#FEF2F2', borderRadius: '10px', border: `1px solid ${result.status === 'Valid' ? '#A7F3D0' : '#FECACA'}` }}>
          <h3 style={{ margin: '0 0 8px', color: result.status === 'Valid' ? '#065F46' : '#991B1B' }}>Status: {result.status}</h3>
          {result.revokedReason && <p style={{ color: '#991B1B' }}><strong>Reason:</strong> {result.revokedReason}</p>}
          <div><strong>Certificate No:</strong> {result.certificateNumber}</div>
          <div><strong>Student:</strong> {result.studentName} ({result.rollNumber})</div>
          <div><strong>Program:</strong> {result.program}</div>
          <div><strong>Institution:</strong> {result.institution}</div>
          <div><strong>Company / Role:</strong> {result.company} — {result.role}</div>
          <div><strong>Grade / Score:</strong> {result.grade || '-'} ({result.finalScore ?? '-'}%)</div>
          <div><strong>Issued On:</strong> {result.issuedAt}</div>
        </div>
      )}
    </div>
  );
}
