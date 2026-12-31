import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';

const OrgAttendanceMarkSession = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const timer = setTimeout(() => {
      navigate('/unilms/org/faculty/attendance', { replace: true });
    }, 1500);
    return () => clearTimeout(timer);
  }, [navigate]);

  return (
    <section className="view-section active" style={{ padding: '40px 20px', textAlign: 'center' }}>
      <div className="card" style={{ maxWidth: '520px', margin: '0 auto', padding: '22px', borderRadius: '16px', border: '1px solid var(--border-color)' }}>
        <i className="fa-solid fa-chalkboard-user" style={{ fontSize: '36px', color: 'var(--c-brand)', marginBottom: '14px' }}></i>
        <h3 style={{ margin: '0 0 8px', fontSize: '15px', fontWeight: '700' }}>Faculty Period Attendance</h3>
        <p style={{ margin: '0 0 20px', fontSize: '13px', color: 'var(--text-secondary)' }}>
          Daily admin roll-call for students has been retired. Use Faculty Period Attendance to mark class sessions.
        </p>
        <Link to="/unilms/org/faculty/attendance" className="btn btn-primary" style={{ background: 'var(--c-brand)', color: '#fff', padding: '10px 20px', borderRadius: '8px', textDecoration: 'none', fontWeight: '700' }}>
          Go to Faculty Attendance
        </Link>
      </div>
    </section>
  );
};

export default OrgAttendanceMarkSession;
