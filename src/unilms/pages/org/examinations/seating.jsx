import { useEffect, useState } from 'react';
import api from '../../../services/api';
import { IndianDateInput, downloadTableExport } from '../../../components';

export default function OrgExaminationsSeating() {
  const [rooms, setRooms] = useState([]);
  const [newRoom, setNewRoom] = useState({ name: '', rows: 5, benchesPerRow: 6, seatsPerBench: 2, blockedSeats: '' });
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [session, setSession] = useState('FN');
  const [strategy, setStrategy] = useState('ALTERNATE_SUBJECT');
  const [selectedRooms, setSelectedRooms] = useState([]);
  const [plan, setPlan] = useState(null);
  const [genResult, setGenResult] = useState(null);
  const [banner, setBanner] = useState(null);

  const loadRooms = async () => {
    try {
      const r = await api.get('/examinations/seating/rooms');
      // apiClient already returns the unwrapped data
      const list = Array.isArray(r) ? r : (Array.isArray(r?.data) ? r.data : []);
      setRooms(list);
      if (selectedRooms.length === 0 && list.length > 0) {
        setSelectedRooms(list.filter((x) => x.isActive).map((x) => x.id));
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.message || err.message || 'Failed to load rooms.' });
    }
  };

  const loadPlan = async () => {
    try {
      const r = await api.get('/examinations/seating/plan', { params: { date, session } });
      setPlan(r || null);
    } catch {
      setPlan(null);
    }
  };

  useEffect(() => { loadRooms(); }, []);
  useEffect(() => { loadPlan(); }, [date, session]);

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    try {
      const blocked = newRoom.blockedSeats
        ? newRoom.blockedSeats.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
      await api.post('/examinations/seating/rooms', { ...newRoom, blockedSeats: blocked });
      setNewRoom({ name: '', rows: 5, benchesPerRow: 6, seatsPerBench: 2, blockedSeats: '' });
      setBanner({ type: 'success', text: 'Exam room added.' });
      loadRooms();
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.message || err.message || 'Failed to create room.' });
    }
  };

  const handleImportHalls = async () => {
    try {
      const r = await api.post('/examinations/seating/rooms/import-halls');
      setBanner({ type: 'success', text: `Imported ${r?.imported ?? 0} room(s) from Lecture Halls.` });
      loadRooms();
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.message || err.message || 'Import failed.' });
    }
  };

  const handleGenerate = async () => {
    setBanner(null);
    setGenResult(null);
    try {
      const r = await api.post('/examinations/seating/generate', {
        date,
        session,
        roomIds: selectedRooms,
        strategy,
      });
      setGenResult(r);
      setBanner({ type: 'success', text: `Seated ${r?.seatedCount ?? 0} candidate(s).` });
      loadPlan();
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.message || err.message || 'Seating generation failed.' });
    }
  };

  const handlePublishToggle = async (publish) => {
    try {
      await api.post(`/examinations/seating/${publish ? 'publish' : 'unpublish'}`, { date, session });
      setBanner({ type: 'success', text: publish ? 'Seating plan published to hall tickets.' : 'Seating plan unpublished.' });
      loadPlan();
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.message || err.message || 'Action failed.' });
    }
  };

  const handleExport = async (type) => {
    try {
      await downloadTableExport(
        '/examinations/seating/export',
        { date, session, type, format: 'xlsx' },
        `${type}-${date}-${session}.xlsx`,
      );
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.message || err.message || 'Export failed.' });
    }
  };

  return (
    <div style={{ padding: '18px' }}>
      <div style={{ marginBottom: '16px' }}>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700 }}>Exam Seating Plan</h2>
        <p style={{ margin: '4px 0 0', color: 'var(--c-text-muted)', fontSize: '13px' }}>Auto-seat students in exam halls and print sheets.</p>
      </div>

      {banner && (
        <div style={{ padding: '10px 14px', borderRadius: '10px', marginBottom: '14px', background: banner.type === 'error' ? '#FEE2E2' : '#ECFDF5', color: banner.type === 'error' ? '#991B1B' : '#065F46' }}>
          {banner.text}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr', gap: '18px', alignItems: 'start' }}>
        <div style={{ background: 'var(--c-surface)', padding: '18px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <h4 style={{ margin: 0 }}>Exam Rooms</h4>
            <button type="button" onClick={handleImportHalls} className="btn btn-outline-primary btn-sm">Import Lecture Halls</button>
          </div>
          <form onSubmit={handleCreateRoom} style={{ display: 'grid', gap: '8px', marginBottom: '14px' }}>
            <input required placeholder="Room Name (e.g. Hall A-101)" value={newRoom.name} onChange={(e) => setNewRoom({ ...newRoom, name: e.target.value })} className="form-control" />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
              <input type="number" min="1" placeholder="Rows" value={newRoom.rows} onChange={(e) => setNewRoom({ ...newRoom, rows: Number(e.target.value) })} className="form-control" />
              <input type="number" min="1" placeholder="Benches/Row" value={newRoom.benchesPerRow} onChange={(e) => setNewRoom({ ...newRoom, benchesPerRow: Number(e.target.value) })} className="form-control" />
              <input type="number" min="1" placeholder="Seats/Bench" value={newRoom.seatsPerBench} onChange={(e) => setNewRoom({ ...newRoom, seatsPerBench: Number(e.target.value) })} className="form-control" />
            </div>
            <input placeholder="Blocked seats (e.g. R1B1S2, R2B3S1)" value={newRoom.blockedSeats} onChange={(e) => setNewRoom({ ...newRoom, blockedSeats: e.target.value })} className="form-control" />
            <button type="submit" className="btn btn-primary">Add Room</button>
          </form>

          {rooms.map((rm) => {
            const cap = rm.rows * rm.benchesPerRow * rm.seatsPerBench - (rm.blockedSeats?.length || 0);
            const checked = selectedRooms.includes(rm.id);
            return (
              <div key={rm.id} style={{ padding: '8px', borderBottom: '1px solid #F3F4F6', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                <label style={{ display: 'flex', gap: '8px', alignItems: 'center', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setSelectedRooms(e.target.checked ? [...selectedRooms, rm.id] : selectedRooms.filter((id) => id !== rm.id))}
                  />
                  <div>
                    <strong>{rm.name}</strong>
                    <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{rm.rows}×{rm.benchesPerRow}×{rm.seatsPerBench} ({cap} seats)</div>
                  </div>
                </label>
                <button type="button" onClick={() => api.delete(`/examinations/seating/rooms/${rm.id}`).then(loadRooms)} className="btn btn-outline-danger btn-sm">Delete</button>
              </div>
            );
          })}
        </div>

        <div style={{ background: 'var(--c-surface)', padding: '18px', borderRadius: '12px', border: '1px solid var(--c-border)' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: '14px' }}>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600 }}>Exam Date</label>
              <IndianDateInput value={date} onChange={setDate} className="form-control" />
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600 }}>Session</label>
              <select value={session} onChange={(e) => setSession(e.target.value)} className="form-control">
                <option value="FN">FN (Forenoon)</option>
                <option value="AN">AN (Afternoon)</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600 }}>Strategy</label>
              <select value={strategy} onChange={(e) => setStrategy(e.target.value)} className="form-control">
                <option value="ALTERNATE_SUBJECT">Alternate Subjects</option>
                <option value="ROLL_ORDER">Roll Number Order</option>
              </select>
            </div>
            <button type="button" onClick={handleGenerate} disabled={plan?.isPublished} className="btn btn-primary">Generate Plan</button>
            {plan && plan.totalSeated > 0 && (
              plan.isPublished ? (
                <button type="button" onClick={() => handlePublishToggle(false)} className="btn btn-outline-warning">Unpublish</button>
              ) : (
                <button type="button" onClick={() => handlePublishToggle(true)} className="btn btn-success">Publish to Hall Tickets</button>
              )
            )}
          </div>

          {genResult?.withheldCount > 0 && (
            <div style={{ padding: '10px', background: 'var(--c-warning-bg)', borderRadius: '8px', marginBottom: '10px', fontSize: '12px' }}>
              <strong>Withheld Students Left Out ({genResult.withheldCount}):</strong>
              <ul style={{ margin: '4px 0 0 18px' }}>
                {genResult.withheldStudents.map((w) => <li key={w.id}>{w.rollNumber} — {w.name}: {w.reason}</li>)}
              </ul>
            </div>
          )}

          {plan && plan.totalSeated > 0 && (
            <div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                <button type="button" onClick={() => handleExport('room-sheet')} className="btn btn-outline-secondary btn-sm">Room Sheet (XLSX)</button>
                <button type="button" onClick={() => handleExport('door-list')} className="btn btn-outline-secondary btn-sm">Door List (XLSX)</button>
                <button type="button" onClick={() => handleExport('attendance-sheet')} className="btn btn-outline-secondary btn-sm">Attendance Sheet (XLSX)</button>
                <button type="button" onClick={() => handleExport('invigilator-summary')} className="btn btn-outline-secondary btn-sm">Invigilator Summary (XLSX)</button>
              </div>
              <div style={{ maxHeight: '420px', overflowY: 'auto' }}>
                <table style={{ width: '100%', fontSize: '12.5px', borderCollapse: 'collapse' }}>
                  <thead><tr style={{ background: 'var(--c-surface-subtle)' }}><th style={{ padding: '6px', textAlign: 'left' }}>Room</th><th style={{ padding: '6px', textAlign: 'left' }}>Seat</th><th style={{ padding: '6px', textAlign: 'left' }}>Roll No</th><th style={{ padding: '6px', textAlign: 'left' }}>Student</th><th style={{ padding: '6px', textAlign: 'left' }}>Subject</th></tr></thead>
                  <tbody>
                    {plan.seats.map((s) => (
                      <tr key={s.id} style={{ borderBottom: '1px solid #F3F4F6' }}>
                        <td style={{ padding: '6px', fontWeight: 600 }}>{s.roomName}</td>
                        <td style={{ padding: '6px' }}>{s.seatLabel}</td>
                        <td style={{ padding: '6px' }}>{s.rollNumber}</td>
                        <td style={{ padding: '6px' }}>{s.studentName}</td>
                        <td style={{ padding: '6px' }}>{s.subjectCode} {s.subjectName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
