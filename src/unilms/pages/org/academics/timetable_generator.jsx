import { useEffect, useState } from 'react';
import api from '../../../services/api';
import { useConfirmDialog } from '../../../components';

export default function OrgTimetableGenerator() {
  const [tab, setTab] = useState('generate');
  const [sections, setSections] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [selectedSectionIds, setSelectedSectionIds] = useState([]);
  const [runs, setRuns] = useState([]);
  const [activeRun, setActiveRun] = useState(null);
  const [settings, setSettings] = useState({
    workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    labBlockSize: 2,
    maxPeriodsPerTeacherPerDay: 5,
    maxSameSubjectPerDay: 2,
    maxConsecutiveTeacherPeriods: 3,
    preferFreePeriodAfterLab: true,
    timeLimitSeconds: 120,
  });
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [unavailSlots, setUnavailSlots] = useState([]);
  const [banner, setBanner] = useState(null);
  const [editingSlot, setEditingSlot] = useState(null);
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const showMsg = (text, type = 'success') => setBanner({ text, type });

  const loadBase = async () => {
    try {
      const [secRes, perRes, stRes, setRes, runRes] = await Promise.all([
        api.get('/academics/sections'),
        api.get('/academics/timetable/periods'),
        api.get('/staff'),
        api.get('/academics/timetable/generator-settings'),
        api.get('/academics/timetable/generate'),
      ]);
      const unwrapList = (r) => (Array.isArray(r) ? r : Array.isArray(r?.items) ? r.items : Array.isArray(r?.data) ? r.data : []);
      const secs = unwrapList(secRes);
      setSections(secs);
      setPeriods(unwrapList(perRes).filter((p) => !p.isBreak));
      setStaffList(unwrapList(stRes));
      const loadedSettings = setRes?.data || setRes;
      if (loadedSettings && typeof loadedSettings === 'object' && loadedSettings.workingDays) {
        setSettings(loadedSettings);
      }
      const runList = unwrapList(runRes);
      setRuns(runList);
      if (runList.length > 0 && !activeRun) {
        api.get(`/academics/timetable/generate/${runList[0].id}`).then((r) => setActiveRun(r?.data || r)).catch(() => {});
      }
    } catch {}
  };

  useEffect(() => { loadBase(); }, []);

  useEffect(() => {
    if (!activeRun || !['QUEUED', 'RUNNING'].includes(activeRun.status)) return;
    const timer = setInterval(async () => {
      try {
        const r = await api.get(`/academics/timetable/generate/${activeRun.id}`);
        setActiveRun(r.data);
        if (!['QUEUED', 'RUNNING'].includes(r.data.status)) {
          clearInterval(timer);
          loadBase();
        }
      } catch {
        clearInterval(timer);
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [activeRun?.id, activeRun?.status]);

  useEffect(() => {
    if (!selectedStaffId) return;
    api.get('/academics/timetable/unavailability', { params: { staffId: selectedStaffId } })
      .then((r) => setUnavailSlots((r.data || []).map((u) => ({ day: u.day, periodId: u.periodId }))))
      .catch(() => setUnavailSlots([]));
  }, [selectedStaffId]);

  const handleGenerate = async () => {
    if (selectedSectionIds.length === 0) return showMsg('Select at least one section.', 'error');
    try {
      const r = await api.post('/academics/timetable/generate', { sectionIds: selectedSectionIds });
      setActiveRun({ id: r.data.runId, status: r.data.status, draftSlots: [], unplaced: [] });
      showMsg('Timetable generation queued...');
    } catch (err) {
      showMsg(err.response?.data?.message || err.message || 'Failed to queue generation.', 'error');
    }
  };

  const handlePublish = async (confirmOverwriteWithSessions = false) => {
    if (!activeRun) return;
    try {
      const r = await api.post(`/academics/timetable/generate/${activeRun.id}/publish`, {
        sectionIds: selectedSectionIds.length > 0 ? selectedSectionIds : undefined,
        confirmOverwriteWithSessions,
      });
      if (r.data?.requiresConfirmation) {
        const ok = await confirm({
          title: 'Existing Class Sessions Detected',
          message: r.data.message,
          confirmText: 'Publish Anyway',
          variant: 'warning',
        });
        if (ok) {
          return handlePublish(true);
        }
        return;
      }
      showMsg(`Published ${r.data.slotsPublished} slots for ${r.data.sectionCount} section(s).`);
      api.get(`/academics/timetable/generate/${activeRun.id}`).then((res) => setActiveRun(res.data));
    } catch (err) {
      showMsg(err.response?.data?.message || err.message || 'Publish failed.', 'error');
    }
  };

  const handleRestore = async () => {
    if (!activeRun) return;
    try {
      const r = await api.post(`/academics/timetable/generate/${activeRun.id}/restore`);
      showMsg(`Restored ${r.data.slotsRestored} previous slot(s).`);
    } catch (err) {
      showMsg(err.response?.data?.message || err.message || 'Restore failed.', 'error');
    }
  };

  const toggleUnavail = (day, periodId) => {
    const exists = unavailSlots.some((u) => u.day === day && u.periodId === periodId);
    setUnavailSlots(exists
      ? unavailSlots.filter((u) => !(u.day === day && u.periodId === periodId))
      : [...unavailSlots, { day, periodId }]);
  };

  return (
    <div style={{ padding: '18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700 }}>Timetable generator</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--c-text-muted)', fontSize: '13px' }}>Generate a clash-free timetable, then edit and publish.</p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {[
            { id: 'generate', label: 'Generate & Draft' },
            { id: 'unavail', label: 'Teacher Unavailability' },
            { id: 'settings', label: 'Solver Settings' },
          ].map((t) => (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} className={tab === t.id ? 'btn btn-primary' : 'btn btn-outline-secondary'}>{t.label}</button>
          ))}
        </div>
      </div>

      {banner && (
        <div style={{ padding: '10px 14px', borderRadius: '10px', marginBottom: '14px', background: banner.type === 'error' ? '#FEE2E2' : '#ECFDF5', color: banner.type === 'error' ? '#991B1B' : '#065F46', display: 'flex', justifyContent: 'space-between' }}>
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontWeight: 700 }}>×</button>
        </div>
      )}

      {tab === 'generate' && (
        <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: '16px', alignItems: 'start' }}>
          <div style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            <h4 style={{ marginTop: 0 }}>Sections</h4>
            <div style={{ maxHeight: '260px', overflowY: 'auto', marginBottom: '12px' }}>
              {sections.map((sec) => (
                <label key={sec.id} style={{ display: 'flex', gap: '8px', alignItems: 'center', padding: '4px 0', fontSize: '13px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={selectedSectionIds.includes(sec.id)}
                    onChange={(e) => setSelectedSectionIds(e.target.checked ? [...selectedSectionIds, sec.id] : selectedSectionIds.filter((x) => x !== sec.id))}
                  />
                  <span>{sec.cohort?.name ? `${sec.cohort.name} — ` : ''}{sec.name}</span>
                </label>
              ))}
            </div>
            <button type="button" onClick={handleGenerate} className="btn btn-primary" style={{ width: '100%', marginBottom: '14px' }}>
              Generate Draft Timetable
            </button>

            <h5 style={{ margin: '8px 0', fontSize: '13px' }}>Recent Runs</h5>
            {runs.map((r) => (
              <div
                key={r.id}
                onClick={() => api.get(`/academics/timetable/generate/${r.id}`).then((res) => setActiveRun(res.data))}
                style={{ padding: '8px', borderBottom: '1px solid #F3F4F6', cursor: 'pointer', fontSize: '12px', background: activeRun?.id === r.id ? '#EFF6FF' : 'transparent' }}
              >
                <strong>{r.status}</strong> • Score {r.score ?? '-'}% • {r._count?.draftSlots ?? 0} slots
              </div>
            ))}
          </div>

          <div style={{ background: 'var(--c-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
            {!activeRun ? (
              <div style={{ padding: '18px', textAlign: 'center', color: 'var(--c-text-muted)' }}>Select sections and click Generate Draft Timetable.</div>
            ) : (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <strong>Status:</strong> {activeRun.status} {activeRun.score !== null && activeRun.score !== undefined ? `• Placement Score: ${activeRun.score}%` : ''}
                  </div>
                  {activeRun.status === 'DONE' && (
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button type="button" onClick={() => handlePublish(false)} className="btn btn-success btn-sm">Publish to Live Timetable</button>
                      {activeRun.previousSlots && (
                        <button type="button" onClick={handleRestore} className="btn btn-outline-warning btn-sm">Restore Previous Timetable</button>
                      )}
                    </div>
                  )}
                </div>

                {Array.isArray(activeRun.unplaced) && activeRun.unplaced.length > 0 && (
                  <div style={{ padding: '10px', background: 'var(--c-warning-bg)', borderRadius: '8px', marginBottom: '12px', fontSize: '12px' }}>
                    <strong>Unplaced Hours ({activeRun.unplaced.length}):</strong>
                    <ul style={{ margin: '4px 0 0 18px' }}>
                      {activeRun.unplaced.map((u, idx) => (
                        <li key={idx}>{u.subject ? `${u.subject} (${u.hoursRemaining || 0}h): ` : ''}{u.reason}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div style={{ maxHeight: '460px', overflowY: 'auto' }}>
                  <table style={{ width: '100%', fontSize: '12.5px', borderCollapse: 'collapse' }}>
                    <thead><tr style={{ background: 'var(--c-surface-subtle)' }}><th style={{ padding: '6px', textAlign: 'left' }}>Day</th><th style={{ padding: '6px', textAlign: 'left' }}>Period</th><th style={{ padding: '6px', textAlign: 'left' }}>Subject</th><th style={{ padding: '6px', textAlign: 'left' }}>Teacher</th><th style={{ padding: '6px', textAlign: 'left' }}>Room</th><th style={{ padding: '6px' }}></th></tr></thead>
                    <tbody>
                      {(activeRun.draftSlots || []).map((sl) => (
                        <tr key={sl.id} style={{ borderBottom: '1px solid #F3F4F6' }}>
                          <td style={{ padding: '6px' }}>{sl.day}</td>
                          <td style={{ padding: '6px' }}>{sl.period?.name || sl.periodId}</td>
                          <td style={{ padding: '6px', fontWeight: 600 }}>{sl.subject?.code} — {sl.subject?.name}</td>
                          <td style={{ padding: '6px' }}>{sl.staff ? `${sl.staff.firstName} ${sl.staff.lastName || ''}` : '-'}</td>
                          <td style={{ padding: '6px' }}>{sl.room || '-'}</td>
                          <td style={{ padding: '6px', textAlign: 'right' }}>
                            <button type="button" onClick={() => setEditingSlot({ ...sl })} className="btn btn-outline-secondary btn-sm">Edit</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'unavail' && (
        <div style={{ background: 'var(--c-surface)', padding: '18px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '14px' }}>
            <select value={selectedStaffId} onChange={(e) => setSelectedStaffId(e.target.value)} className="form-control" style={{ maxWidth: '320px' }}>
              <option value="">Select Teacher</option>
              {staffList.map((s) => <option key={s.id} value={s.id}>{s.firstName} {s.lastName || ''} ({s.employeeCode})</option>)}
            </select>
            {selectedStaffId && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => api.put(`/academics/timetable/unavailability/${selectedStaffId}`, { slots: unavailSlots }).then(() => showMsg('Teacher unavailability saved.'))}
              >
                Save Unavailability
              </button>
            )}
          </div>
          {selectedStaffId && (
            <table style={{ width: '100%', fontSize: '12.5px', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--c-surface-subtle)' }}>
                  <th style={{ padding: '8px', textAlign: 'left' }}>Day / Period</th>
                  {periods.map((p) => <th key={p.id} style={{ padding: '8px', textAlign: 'center' }}>{p.name}<div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{p.startTime}–{p.endTime}</div></th>)}
                </tr>
              </thead>
              <tbody>
                {(settings.workingDays || []).map((day) => (
                  <tr key={day} style={{ borderBottom: '1px solid #F3F4F6' }}>
                    <td style={{ padding: '8px', fontWeight: 700 }}>{day}</td>
                    {periods.map((p) => {
                      const blocked = unavailSlots.some((u) => u.day === day && u.periodId === p.id);
                      return (
                        <td key={p.id} style={{ padding: '8px', textAlign: 'center' }}>
                          <input type="checkbox" checked={blocked} onChange={() => toggleUnavail(day, p.id)} />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'settings' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const r = await api.put('/academics/timetable/generator-settings', settings);
              setSettings(r.data);
              showMsg('Solver settings saved.');
            } catch (err) {
              showMsg(err.response?.data?.message || 'Save failed.', 'error');
            }
          }}
          style={{ background: 'var(--c-surface)', padding: '18px', borderRadius: '12px', border: '1px solid var(--c-border)', maxWidth: '540px', display: 'grid', gap: '10px' }}
        >
          <h4 style={{ margin: 0 }}>Solver Limits &amp; Rules</h4>
          <div><label style={{ fontSize: '12px', fontWeight: 600 }}>Lab Block Size (consecutive periods)</label><input type="number" min="1" max="4" value={settings.labBlockSize} onChange={(e) => setSettings({ ...settings, labBlockSize: Number(e.target.value) })} className="form-control" /></div>
          <div><label style={{ fontSize: '12px', fontWeight: 600 }}>Max Periods / Teacher / Day</label><input type="number" min="1" max="10" value={settings.maxPeriodsPerTeacherPerDay} onChange={(e) => setSettings({ ...settings, maxPeriodsPerTeacherPerDay: Number(e.target.value) })} className="form-control" /></div>
          <div><label style={{ fontSize: '12px', fontWeight: 600 }}>Max Same Subject / Day / Section</label><input type="number" min="1" max="6" value={settings.maxSameSubjectPerDay} onChange={(e) => setSettings({ ...settings, maxSameSubjectPerDay: Number(e.target.value) })} className="form-control" /></div>
          <div><label style={{ fontSize: '12px', fontWeight: 600 }}>Solver Time Limit (seconds)</label><input type="number" min="10" max="300" value={settings.timeLimitSeconds} onChange={(e) => setSettings({ ...settings, timeLimitSeconds: Number(e.target.value) })} className="form-control" /></div>
          <button type="submit" className="btn btn-primary">Save Settings</button>
        </form>
      )}

      {editingSlot && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999 }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.patch(`/academics/timetable/draft-slots/${editingSlot.id}`, { day: editingSlot.day, periodId: editingSlot.periodId, room: editingSlot.room });
                setEditingSlot(null);
                showMsg('Draft slot updated (clash-free).');
                api.get(`/academics/timetable/generate/${activeRun.id}`).then((r) => setActiveRun(r.data));
              } catch (err) {
                showMsg(err.response?.data?.message || 'Clash detected.', 'error');
              }
            }}
            style={{ background: 'var(--c-surface)', padding: '20px', borderRadius: '12px', width: '380px', display: 'grid', gap: '10px' }}
          >
            <h4 style={{ margin: 0 }}>Edit Draft Slot</h4>
            <select value={editingSlot.day} onChange={(e) => setEditingSlot({ ...editingSlot, day: e.target.value })} className="form-control">
              {(settings.workingDays || []).map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select value={editingSlot.periodId} onChange={(e) => setEditingSlot({ ...editingSlot, periodId: e.target.value })} className="form-control">
              {periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input placeholder="Room" value={editingSlot.room || ''} onChange={(e) => setEditingSlot({ ...editingSlot, room: e.target.value })} className="form-control" />
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setEditingSlot(null)} className="btn btn-outline-secondary">Cancel</button>
              <button type="submit" className="btn btn-primary">Save Slot</button>
            </div>
          </form>
        </div>
      )}
      {ConfirmDialog}
    </div>
  );
}
