import React, { useState, useEffect } from 'react';
import { alumniService } from '../../services/alumni.service';
import { formatDate } from '../../utils/date';

const STATUS_OPTIONS = [
  { id: 'EMPLOYED', label: 'Employed' },
  { id: 'HIGHER_STUDIES', label: 'Higher Studies' },
  { id: 'ENTREPRENEUR', label: 'Entrepreneur' },
  { id: 'OTHER', label: 'Other' },
  { id: 'UNKNOWN', label: 'Prefer not to say' },
];

const LmsAlumniProfile = () => {
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({
    status: 'UNKNOWN',
    organisation: '',
    role: '',
    city: '',
    linkedinUrl: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notAlumnus, setNotAlumnus] = useState(false);
  const [success, setSuccess] = useState('');

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await alumniService.getMyProfile();
        setProfile(res);
        setForm({
          status: res.status || 'UNKNOWN',
          organisation: res.organisation || '',
          role: res.role || '',
          city: res.city || '',
          linkedinUrl: res.linkedinUrl || '',
        });
      } catch (err) {
        const status = err?.response?.status;
        if (status === 403 || status === 404) {
          setNotAlumnus(true);
        } else {
          setError(err?.response?.data?.message || err.message || 'Failed to load alumni profile.');
        }
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await alumniService.updateMyProfile(form);
      setSuccess('Your alumni profile has been updated.');
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to update alumni profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="card border-0 shadow-sm p-4 text-center text-muted">Loading alumni profile...</div>;
  }

  return (
    <div style={{ paddingBottom: '40px' }}>
      <div className="mb-4">
        <h4 className="fw-bold mb-1">Alumni Profile</h4>
        <p className="text-muted mb-0">
          Keep your institution updated on your career, higher studies, and achievements.
        </p>
      </div>

      {notAlumnus && (
        <div className="card border-0 shadow-sm p-4 text-center">
          <i className="fa-solid fa-user-graduate text-primary mb-2" style={{ fontSize: '28px' }}></i>
          <h5 className="fw-bold mb-1">For Alumni Only</h5>
          <p className="text-muted mb-0">This profile page is available once you graduate and are registered in the Alumni Directory.</p>
        </div>
      )}
      {error && <div className="alert alert-danger">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {profile && (
        <div className="row g-4">
          <div className="col-lg-7">
            <form className="card border-0 shadow-sm p-4" onSubmit={handleSave}>
              <div className="mb-3 pb-3 border-bottom">
                <div className="fw-bold fs-5">{profile.name}</div>
                <div className="small text-muted">
                  {profile.rollNumber} &bull; {profile.program?.name} &bull; Class of {profile.passingYear}
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold">Current Status</label>
                <select
                  className="form-select"
                  value={form.status}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>

              <div className="row g-3 mb-3">
                <div className="col-md-6">
                  <label className="form-label fw-semibold">Organisation / University</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. TCS, IIT Madras"
                    value={form.organisation}
                    onChange={(e) => setForm((p) => ({ ...p, organisation: e.target.value }))}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label fw-semibold">Role / Degree</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Software Engineer, M.Tech"
                    value={form.role}
                    onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                  />
                </div>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-md-6">
                  <label className="form-label fw-semibold">City</label>
                  <input
                    type="text"
                    className="form-control"
                    value={form.city}
                    onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label fw-semibold">LinkedIn URL</label>
                  <input
                    type="url"
                    className="form-control"
                    placeholder="https://linkedin.com/in/..."
                    value={form.linkedinUrl}
                    onChange={(e) => setForm((p) => ({ ...p, linkedinUrl: e.target.value }))}
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Update Alumni Profile'}
              </button>
            </form>
          </div>

          <div className="col-lg-5">
            <div className="card border-0 shadow-sm p-4">
              <h6 className="fw-bold mb-3">My Contributions</h6>
              {(profile.contributions || []).length === 0 ? (
                <p className="small text-muted mb-0">No contributions recorded yet.</p>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {profile.contributions.map((c) => (
                    <div key={c.id} className="border rounded p-2">
                      <div className="d-flex justify-content-between">
                        <span className="badge bg-info-subtle text-info">{c.type}</span>
                        <span className="small text-muted">{formatDate(c.date)}</span>
                      </div>
                      {c.amount !== null && (
                        <div className="fw-bold mt-1">₹{Number(c.amount).toLocaleString('en-IN')}</div>
                      )}
                      {c.description && <div className="small text-muted mt-1">{c.description}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LmsAlumniProfile;
