import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { studioService, studioError } from '../../services/studio.service';

// Step 1 of a course: its details. Saved as a Draft; modules and lessons are added in the builder.
const CreatorCreate = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState({ title: '', description: '', category: '', level: 'Beginner', thumbnail: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const created = await studioService.createCourse({
        title: form.title,
        description: form.description,
        category: form.category,
        level: form.level,
        thumbnail: form.thumbnail || undefined,
      });
      navigate(`/unilms/creator/builder?courseId=${created.id}`);
    } catch (err) {
      setError(studioError(err, 'Could not create the course.'));
    } finally {
      setSaving(false);
    }
  };

  const label = { display: 'block', fontWeight: 700, fontSize: '13px', marginBottom: '6px', color: 'var(--text-dark)' };
  const input = { width: '100%', borderRadius: '10px', border: '1px solid var(--border-color)', padding: '10px 12px', fontSize: '13.5px', background: 'var(--card-bg)', color: 'var(--text-dark)' };

  return (
    <div className="container py-4" style={{ maxWidth: '760px' }}>
      <Link to="/unilms/creator/courses" className="text-decoration-none small fw-semibold">
        <i className="fa-solid fa-arrow-left me-1"></i> My courses
      </Link>
      <h2 className="fw-bold mt-2 mb-1" style={{ color: 'var(--text-dark)' }}>New course</h2>
      <p className="text-muted mb-4">Start with the details. You will add modules, video lessons, articles and quizzes next.</p>

      <form onSubmit={handleSubmit} style={{ background: 'var(--card-bg)', border: '1px solid var(--border-color)', borderRadius: '16px', padding: '18px' }}>
        <div className="mb-3">
          <label style={label}>Course title *</label>
          <input style={input} value={form.title} maxLength={255} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
        </div>
        <div className="mb-3">
          <label style={label}>Description * <span className="text-muted fw-normal">(what students will learn, at least 20 characters)</span></label>
          <textarea style={{ ...input, minHeight: '120px' }} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
        </div>
        <div className="row g-3 mb-3">
          <div className="col-md-6">
            <label style={label}>Category *</label>
            <input style={input} value={form.category} placeholder="e.g. Data Science" onChange={(e) => setForm({ ...form, category: e.target.value })} required />
          </div>
          <div className="col-md-6">
            <label style={label}>Level</label>
            <select style={input} value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
              <option>Beginner</option>
              <option>Intermediate</option>
              <option>Advanced</option>
            </select>
          </div>
        </div>
        <div className="mb-3">
          <label style={label}>Cover image link <span className="text-muted fw-normal">(optional, https://)</span></label>
          <input style={input} value={form.thumbnail} onChange={(e) => setForm({ ...form, thumbnail: e.target.value })} />
        </div>
        {error && <div className="alert alert-danger py-2 small fw-semibold">{error}</div>}
        <button type="submit" disabled={saving} className="btn btn-primary rounded-pill px-4 fw-bold">
          {saving ? 'Creating…' : 'Create draft & open builder'}
        </button>
      </form>
    </div>
  );
};

export default CreatorCreate;
