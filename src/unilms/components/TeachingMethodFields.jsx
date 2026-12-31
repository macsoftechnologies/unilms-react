import React, { useEffect, useState } from 'react';
import { filesService } from '../services/files.service';
import { facultyService } from '../services/faculty.service';
import { teachingMethodsService } from '../services/teachingMethods.service';
import { notify } from '../utils/notify';

export const MAX_EVIDENCE = 3;
export const PEER_CODE = 'PEER';
const errMsg = (err, fallback) => err?.response?.data?.message || err?.message || fallback;

/** Toggle chips for the college's active teaching methods (multi-select). */
export const MethodChips = ({ methods, value, onChange, disabled }) => (
  <div role="group" aria-label="Teaching method" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
    {methods.map((m) => {
      const on = value.includes(m.code);
      return (
        <button
          key={m.code}
          type="button"
          data-code={m.code}
          aria-pressed={on}
          disabled={disabled}
          onClick={() => onChange(on ? value.filter((c) => c !== m.code) : [...value, m.code])}
          style={{
            padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, cursor: disabled ? 'default' : 'pointer',
            border: `1px solid ${on ? '#0F766E' : 'var(--border-color, #cbd5e1)'}`,
            background: on ? 'rgba(15,118,110,0.1)' : 'transparent',
            color: on ? '#0F766E' : 'var(--text-secondary, #334155)',
          }}
        >
          {on && <i className="fa-solid fa-check me-1"></i>}{m.name}
        </button>
      );
    })}
  </div>
);

/** File picker for up to 3 photos or files (kept in the browser until the class is saved). */
export const EvidencePicker = ({ files, onChange, existingCount = 0, disabled }) => {
  const room = MAX_EVIDENCE - existingCount - files.length;
  return (
    <div>
      <input
        type="file"
        name="evidenceFiles"
        accept="image/*,.pdf,.docx,.pptx"
        multiple
        disabled={disabled || room <= 0}
        onChange={(e) => {
          const picked = Array.from(e.target.files || []);
          if (picked.length > room) notify(`Up to ${MAX_EVIDENCE} photos or files per class.`, 'warning');
          onChange([...files, ...picked.slice(0, Math.max(0, room))]);
          e.target.value = '';
        }}
        style={{ fontSize: '12px' }}
      />
      {files.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
          {files.map((f, i) => (
            <span key={`${f.name}-${i}`} style={{ fontSize: '12px', padding: '2px 8px', borderRadius: '6px', background: 'var(--bg-subtle, #f1f5f9)' }}>
              {f.name}{' '}
              <button type="button" aria-label={`Remove ${f.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--c-danger-fg)' }}>×</button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

/** Picks the students who taught (shown only when Peer teaching is ticked). */
export const PeerPicker = ({ students, value, onChange, disabled }) => (
  <div style={{ maxHeight: '150px', overflowY: 'auto', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '8px', padding: '6px 10px' }} data-testid="peer-picker">
    {students.length === 0 && <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>No students.</span>}
    {students.map((st) => (
      <label key={st.id} style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '12.5px', padding: '2px 0', cursor: 'pointer' }}>
        <input type="checkbox" disabled={disabled} checked={value.includes(st.id)} onChange={(e) => onChange(e.target.checked ? [...value, st.id] : value.filter((x) => x !== st.id))} />
        <span>{st.roll ? `${st.roll} · ` : ''}{st.name}</span>
      </label>
    ))}
  </div>
);

/** Uploads picked files as "document" files and returns their ids. */
export async function uploadEvidence(files) {
  const ids = [];
  for (const f of files) {
    const res = await filesService.uploadFile(f, 'document');
    if (!res?.id) throw new Error('Upload failed');
    ids.push(res.id);
  }
  return ids;
}

/**
 * Teaching method, note, evidence and peer teachers of a saved class, with "Change" for the
 * teacher (7 days after the class) and the HOD or admin (any time; the server decides).
 */
export const SavedTeachingPanel = ({ sessionId, methods, students, onSaved }) => {
  const [session, setSession] = useState(null);
  const [editing, setEditing] = useState(false);
  const [codes, setCodes] = useState([]);
  const [note, setNote] = useState('');
  const [peers, setPeers] = useState([]);
  const [keepFiles, setKeepFiles] = useState([]);
  const [newFiles, setNewFiles] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const reset = (s) => {
    setSession(s);
    setCodes(s?.teachingMethodCodes || []);
    setNote(s?.activityNote || '');
    setPeers(s?.peerTeacherStudentIds || []);
    setKeepFiles(s?.evidenceFiles || []);
    setNewFiles([]);
  };

  useEffect(() => {
    let alive = true;
    facultyService.getSessionById(sessionId).then((s) => { if (alive) reset(s?.data || s); }).catch(() => {});
    return () => { alive = false; };
  }, [sessionId]);

  if (!session) return null;
  const activeCodes = new Set(methods.map((m) => m.code));
  // Hidden methods already on this class stay visible (and removable) while editing.
  const chipMethods = [...methods, ...(session.teachingMethods || []).filter((m) => !activeCodes.has(m.code))];

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const uploaded = newFiles.length ? await uploadEvidence(newFiles) : [];
      const updated = await teachingMethodsService.updateSessionTeaching(sessionId, {
        teachingMethodCodes: codes,
        activityNote: note,
        evidenceFileIds: [...keepFiles.map((f) => f.id), ...uploaded],
        peerTeacherStudentIds: codes.includes(PEER_CODE) ? peers : [],
      });
      reset({ ...session, ...updated });
      setEditing(false);
      notify('Teaching method saved.', 'success');
      onSaved?.(updated);
    } catch (err) {
      setError(errMsg(err, 'Could not save the teaching method.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-testid="saved-teaching" style={{ border: '1px solid var(--border-color, var(--c-border))', borderRadius: '10px', padding: '12px 14px', marginBottom: '16px', fontSize: '13px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
        <strong><i className="fa-solid fa-people-group me-1" style={{ color: '#0F766E' }}></i> How this class was taught</strong>
        {!editing && <button type="button" className="btn btn-outline" style={{ padding: '3px 10px', fontSize: '12px' }} onClick={() => { setError(''); setEditing(true); }}>Change</button>}
      </div>
      {!editing ? (
        <>
          <div>{(session.teachingMethods || []).length ? session.teachingMethods.map((m) => m.name).join(', ') : <span style={{ color: 'var(--text-muted, #64748b)' }}>Not recorded</span>}</div>
          {session.activityNote && <div style={{ marginTop: '4px', color: 'var(--text-secondary, #334155)' }}>{session.activityNote}</div>}
          {(session.peerTeachers || []).length > 0 && <div style={{ marginTop: '4px' }}>Peer teachers: {session.peerTeachers.map((p) => p.name).join(', ')}</div>}
          {(session.evidenceFiles || []).length > 0 && (
            <div style={{ marginTop: '6px', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              {session.evidenceFiles.map((f) => (
                <button key={f.id} type="button" className="btn btn-link" style={{ padding: 0, fontSize: '12.5px' }} onClick={() => filesService.downloadFile(f.id, f.originalName).catch((err) => notify(errMsg(err, 'Could not open the file.'), 'error'))}>
                  <i className="fa-solid fa-paperclip me-1"></i>{f.originalName}
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <div style={{ display: 'grid', gap: '10px' }}>
          <MethodChips methods={chipMethods} value={codes} onChange={setCodes} disabled={saving} />
          <textarea className="form-control" rows={2} maxLength={1000} placeholder="Activity note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          {codes.includes(PEER_CODE) && (<div><div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>Students who taught</div><PeerPicker students={students} value={peers} onChange={setPeers} disabled={saving} /></div>)}
          <div>
            <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>Evidence (up to {MAX_EVIDENCE})</div>
            {keepFiles.map((f) => (
              <span key={f.id} style={{ fontSize: '12px', padding: '2px 8px', borderRadius: '6px', background: 'var(--bg-subtle, #f1f5f9)', marginRight: '6px' }}>
                {f.originalName} <button type="button" aria-label={`Remove ${f.originalName}`} onClick={() => setKeepFiles(keepFiles.filter((x) => x.id !== f.id))} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--c-danger-fg)' }}>×</button>
              </span>
            ))}
            <EvidencePicker files={newFiles} onChange={setNewFiles} existingCount={keepFiles.length} disabled={saving} />
          </div>
          {error && <div role="alert" style={{ color: 'var(--c-danger-fg)', fontWeight: 600 }}>{error}</div>}
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="btn btn-primary" style={{ padding: '5px 14px' }} disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save'}</button>
            <button type="button" className="btn btn-outline" style={{ padding: '5px 14px' }} disabled={saving} onClick={() => { reset(session); setEditing(false); setError(''); }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
};
