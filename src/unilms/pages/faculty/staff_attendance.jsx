import { useEffect, useState } from 'react';
import { staffAttendanceService } from '../../services/staffAttendance.service';
import { formatDate } from '../../utils/date';

export default function FacultyMyAttendance() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [data, setData] = useState({ records: [] });
  const [error, setError] = useState('');

  const load = async () => {
    setError('');
    try {
      const r = await staffAttendanceService.getMyAttendance({ month, year });
      setData(r?.records ? r : (r?.data || { records: [] }));
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Could not load attendance.');
    }
  };

  useEffect(() => { load(); }, [month, year]);

  return (
    <div style={{ padding: '18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700 }}>My Attendance</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--c-text-muted)', fontSize: '13px' }}>Monthly biometric punches, late minutes, and LOP summary.</p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="form-control">
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>{['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][i]}</option>
            ))}
          </select>
          <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className="form-control" style={{ width: '90px' }} />
        </div>
      </div>

      {error && <div style={{ padding: '10px 14px', background: 'var(--c-danger-bg)', color: '#991B1B', borderRadius: '8px', marginBottom: '12px' }}>{error}</div>}

      <div style={{ background: 'var(--c-surface)', borderRadius: '12px', border: '1px solid var(--c-border)', overflowX: 'auto' }}>
        <table style={{ width: '100%', fontSize: '13px', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '1px solid var(--c-border)' }}>
              <th style={{ padding: '10px', textAlign: 'left' }}>Date</th>
              <th style={{ padding: '10px', textAlign: 'left' }}>Status</th>
              <th style={{ padding: '10px', textAlign: 'left' }}>First In</th>
              <th style={{ padding: '10px', textAlign: 'left' }}>Last Out</th>
              <th style={{ padding: '10px', textAlign: 'right' }}>Worked (mins)</th>
              <th style={{ padding: '10px', textAlign: 'right' }}>Late (mins)</th>
              <th style={{ padding: '10px', textAlign: 'right' }}>LOP</th>
            </tr>
          </thead>
          <tbody>
            {(data.records || []).length === 0 ? (
              <tr><td colSpan={7} style={{ padding: '20px', textAlign: 'center', color: 'var(--c-text-muted)' }}>No attendance records for this month.</td></tr>
            ) : (data.records || []).map((r) => (
              <tr key={r.id} style={{ borderBottom: '1px solid #F3F4F6' }}>
                <td style={{ padding: '10px' }}>{formatDate(r.date)}</td>
                <td style={{ padding: '10px', fontWeight: 700 }}>{r.status}</td>
                <td style={{ padding: '10px' }}>{r.firstIn ? new Date(r.firstIn).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '-'}</td>
                <td style={{ padding: '10px' }}>{r.lastOut ? new Date(r.lastOut).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '-'}</td>
                <td style={{ padding: '10px', textAlign: 'right' }}>{r.workedMinutes}</td>
                <td style={{ padding: '10px', textAlign: 'right' }}>{r.lateMinutes}</td>
                <td style={{ padding: '10px', textAlign: 'right' }}>{r.lopFraction}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
