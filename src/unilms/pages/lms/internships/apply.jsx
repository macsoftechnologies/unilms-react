import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import placementsService from '../../../services/placements.service';
import filesService from '../../../services/files.service';

// Apply to one internship posting (?id=<postingId>). Resume is optional; the note goes to the TPO.
const LmsInternshipsApply = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const postingId = searchParams.get('id');

  const [posting, setPosting] = useState(null);
  const [loading, setLoading] = useState(true);
  const [resumeFile, setResumeFile] = useState(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const list = await placementsService.getInternships();
        setPosting((Array.isArray(list) ? list : []).find((p) => p.id === postingId) || null);
      } catch {
        setPosting(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [postingId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (resumeFile && resumeFile.type !== 'application/pdf') {
      setError('Resume must be a PDF file.');
      return;
    }
    setSubmitting(true);
    try {
      let resumeFileId;
      if (resumeFile) {
        const uploaded = await filesService.uploadFile(resumeFile, 'resume');
        resumeFileId = uploaded?.id;
      }
      await placementsService.applyForInternship(postingId, { resumeFileId, remarks: note.trim() || undefined });
      setDone(true);
      setTimeout(() => navigate('/unilms/lms/internships'), 1500);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Could not submit your application.');
    } finally {
      setSubmitting(false);
    }
  };

  const card = { background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '14px', padding: '20px' };

  return (
    <div className="container-fluid p-0" style={{ maxWidth: '760px', margin: '0 auto', padding: '20px 16px' }}>
      <Link to="/unilms/lms/internships" className="btn btn-sm btn-outline-secondary rounded-pill px-3 mb-3">
        <i className="fas fa-arrow-left me-1"></i> Back to internships
      </Link>

      {loading ? (
        <div style={card}>Loading…</div>
      ) : !posting ? (
        <div style={card}>This internship is not open for applications any more.</div>
      ) : (
        <>
          <div style={{ ...card, marginBottom: '16px' }}>
            <h2 style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 4px' }}>{posting.roleTitle}</h2>
            <div style={{ fontWeight: 600, color: 'var(--c-text)' }}>{posting.companyName}</div>
            <div style={{ fontSize: '13px', color: 'var(--c-text-muted)', marginTop: '8px', lineHeight: 1.7 }}>
              {posting.workMode}
              {posting.location ? ` · ${posting.location}` : ''} ·{' '}
              {Number(posting.stipendAmount) > 0 ? `₹${Number(posting.stipendAmount).toLocaleString('en-IN')}/month` : 'Unpaid'} · {posting.availableSeats} of {posting.totalSeats} seats left
              <br />
              {posting.startDate
                ? `${new Date(posting.startDate).toLocaleDateString('en-GB')} – ${posting.endDate ? new Date(posting.endDate).toLocaleDateString('en-GB') : 'open'}`
                : 'Dates to be announced'}
            </div>
            {Array.isArray(posting.milestones) && posting.milestones.length > 0 && (
              <div style={{ marginTop: '10px', fontSize: '13px' }}>
                <strong>Milestones:</strong>
                <ol style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
                  {posting.milestones.map((m) => (
                    <li key={m.id}>{m.title}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          {done ? (
            <div style={{ ...card, background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', fontWeight: 700 }}>Application submitted. The placement office will review it.</div>
          ) : (
            <form onSubmit={handleSubmit} style={card}>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontWeight: 700, fontSize: '13px', marginBottom: '6px' }}>Resume (PDF, optional)</label>
                <input type="file" accept="application/pdf" onChange={(e) => setResumeFile(e.target.files?.[0] || null)} />
              </div>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontWeight: 700, fontSize: '13px', marginBottom: '6px' }}>Why are you a good fit? (optional)</label>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={5} maxLength={2000} className="form-control" style={{ width: '100%', borderRadius: '8px' }} />
              </div>
              {error && <div style={{ background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', padding: '10px 12px', borderRadius: '8px', fontWeight: 600, fontSize: '13px', marginBottom: '12px' }}>{error}</div>}
              <button type="submit" disabled={submitting} className="btn btn-primary" style={{ borderRadius: '8px', fontWeight: 700 }}>
                {submitting ? 'Submitting…' : 'Submit application'}
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
};

export default LmsInternshipsApply;
