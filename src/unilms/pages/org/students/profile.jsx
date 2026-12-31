import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import studentsService from '../../../services/students.service';
import { eventsService } from '../../../services/events.service';
import { formatDate } from '../../../utils/date';
import { termLabel } from '../../../utils/term';
import { PeerTeachingList } from '../../../components/LearningActivityFields';

const OrgStudentsProfile = () => {
  const [searchParams] = useSearchParams();
  const studentId = searchParams.get('id');
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [attDetail, setAttDetail] = useState(null);
  const [attLoading, setAttLoading] = useState(false);
  const [activities, setActivities] = useState([]);
  const [limitedAccess, setLimitedAccess] = useState(false);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activitiesLoaded, setActivitiesLoaded] = useState(false);
  const [isReadmitOpen, setIsReadmitOpen] = useState(false);
  const [readmitPreview, setReadmitPreview] = useState(null);
  const [readmitBatchId, setReadmitBatchId] = useState('');
  const [readmitSectionId, setReadmitSectionId] = useState('');
  const [readmitFee, setReadmitFee] = useState('0');
  const [readmitReason, setReadmitReason] = useState('');
  const [readmitting, setReadmitting] = useState(false);
  const [readmitError, setReadmitError] = useState('');

  const fetchProfile = async () => {
      try {
        setLoading(true);
        let data = null;
        if (studentId) {
          data = await studentsService.getStudentById(studentId);
        } else {
          const list = await studentsService.getStudents();
          if (Array.isArray(list) && list.length > 0) {
            data = await studentsService.getStudentById(list[0].id);
          }
        }

        if (data) {
          setStudent({
            id: data.id,
            roll_number: data.rollNumber || data.roll_number,
            university_reg_no: data.universityRegNo || data.university_reg_no || '',
            apaar_id: data.apaarId || data.apaar_id || '',
            first_name: data.firstName || data.first_name,
            last_name: data.lastName || data.last_name || '',
            program_id: data.programId,
            program_name: data.program?.name || data.programName || 'Undergraduate Degree',
            term_type: data.program?.termType || 'SEMESTER',
            cohort_name: data.cohort?.name || data.cohortName || 'Class of 2027',
            email: data.email || '—',
            phone: data.phone || '—',
            parent_name: data.parentName || data.parent_name || '—',
            parent_phone: data.parentPhone || data.parent_phone || '—',
            mother_name: data.motherName || data.mother_name || '—',
            blood_group: data.bloodGroup || '—',
            aadhar_number: data.aadharNumber || data.aadhar_number || '—',
            emergency_contact: data.emergencyContact || data.emergency_contact || '—',
            dob: data.dob ? formatDate(data.dob) : '—',
            gender: data.gender || '—',
            address: data.address || '—',
            city: data.city || '—',
            state: data.state || '—',
            pincode: data.pincode || '—',
            status: data.status || 'Active',
            attendance_pct: data.attendancePct ?? null,
            attendance_summary: data.attendanceSummary || 'No Attendance Records',
            fee_balance: data.feeBalance ?? 0,
            invoices: Array.isArray(data.invoices) ? data.invoices : [],
            courses: Array.isArray(data.courses) ? data.courses : [],
            examMarks: Array.isArray(data.examMarks) ? data.examMarks : [],
            transportSubscriptions: Array.isArray(data.transportSubscriptions) ? data.transportSubscriptions : [],
            hostelAllocations: Array.isArray(data.hostelAllocations) ? data.hostelAllocations : [],
            parentAccounts: Array.isArray(data.parentAccounts) ? data.parentAccounts : [],
            semester_history: Array.isArray(data.semesterHistory) ? data.semesterHistory : [],
            current_semester: data.currentSemester || 1,
            admission_type: data.admissionType || 'REGULAR',
            entry_semester: data.entrySemester || 1,
            cgpa: data.cgpa ?? null,
            total_credits: data.totalCredits ?? data.total_credits ?? 0,
            backlogs_count: data.activeBacklogs ?? data.backlogsCount ?? data.backlogs_count ?? 0,
            sgpa_pending: Boolean(data.sgpaPending)
          });
        } else {
          setStudent(null);
        }
      } catch (err) {
        console.error('Fetch student profile error:', err);
        setStudent(null);
        setLimitedAccess((err?.statusCode || err?.response?.status) === 403);
      } finally {
        setLoading(false);
      }
  };

  useEffect(() => {
    fetchProfile();
  }, [studentId]);

  useEffect(() => {
    if (searchParams.get('readmit') === '1' && student && String(student.status || '').toLowerCase() === 'detained' && !isReadmitOpen) {
      openReadmitModal();
    }
  }, [student?.id, student?.status]);

  const openReadmitModal = async () => {
    if (!student) return;
    setReadmitError('');
    setReadmitReason('');
    setReadmitFee('0');
    setIsReadmitOpen(true);
    try {
      const prev = await studentsService.getReadmitPreview(student.id);
      setReadmitPreview(prev);
      const firstBatch = prev?.eligibleBatches?.[0] || null;
      setReadmitBatchId(firstBatch?.id || '');
      setReadmitSectionId(firstBatch?.sections?.[0]?.id || '');
    } catch (e) {
      setReadmitError(e.response?.data?.message || e.message || 'Failed to load junior batches.');
    }
  };

  const handleReadmitBatchChange = async (nextBatchId) => {
    setReadmitBatchId(nextBatchId);
    const batch = readmitPreview?.eligibleBatches?.find((b) => b.id === nextBatchId);
    setReadmitSectionId(batch?.sections?.[0]?.id || '');
    try {
      const prev = await studentsService.getReadmitPreview(student.id, nextBatchId);
      setReadmitPreview(prev);
    } catch (e) {
      setReadmitError(e.response?.data?.message || e.message);
    }
  };

  const handleConfirmReadmit = async (e) => {
    e.preventDefault();
    if (!readmitBatchId) return;
    setReadmitting(true);
    setReadmitError('');
    try {
      await studentsService.readmitStudent(student.id, {
        targetCohortId: readmitBatchId,
        sectionId: readmitSectionId || undefined,
        rejoiningFee: Number(readmitFee || 0),
        reason: readmitReason.trim() || undefined,
      });
      setIsReadmitOpen(false);
      await fetchProfile();
      setActiveTab('history');
    } catch (err) {
      setReadmitError(err.response?.data?.message || err.message || 'Re-admission failed.');
    } finally {
      setReadmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
        <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '32px', marginBottom: '14px', color: 'var(--c-brand)' }}></i>
        <p>Loading 360-degree student record...</p>
      </div>
    );
  }

  if (!student && limitedAccess && studentId) {
    // Teachers can't open the full profile; show what they may see (peer teaching checks teaching access itself).
    return (
      <section className="view-section active">
        <div className="card" style={{ padding: '22px', borderRadius: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
            <span className="ui-icon-sq ui-icon-sq--lg" style={{ '--sq-fg': 'var(--m-students)', '--sq-bg': 'var(--m-students-bg)' }}><i className="fa-solid fa-user-graduate" aria-hidden="true"></i></span>
            <div>
              <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>Student activity</h2>
              <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)' }}>The full profile is visible to the college office. Here is what you can see as a teacher.</div>
            </div>
          </div>
          <PeerTeachingList studentId={studentId} />
        </div>
      </section>
    );
  }

  if (!student) {
    return (
      <div style={{ padding: '60px', textAlign: 'center', background: 'var(--card-bg, #fff)', borderRadius: '16px', border: '1px solid var(--border-color)' }}>
        <i className="fa-solid fa-user-graduate" style={{ fontSize: '42px', opacity: 0.3, marginBottom: '16px', display: 'block' }}></i>
        <h3 style={{ margin: '0 0 8px 0', fontSize: '15px', fontWeight: '700' }}>No Student Record Found</h3>
        <p style={{ color: 'var(--text-muted)', marginBottom: '20px', fontSize: '13.5px' }}>
          No student found for this identifier. Enroll a student first in the Student Directory.
        </p>
        <Link to="/unilms/org/students" className="btn btn-primary" style={{ textDecoration: 'none', padding: '10px 22px', borderRadius: '8px', background: 'var(--c-brand)', color: '#fff', fontWeight: '700' }}>
          Go to Student Directory
        </Link>
      </div>
    );
  }

  return (
    <section className="view-section active">
      {/* Student Profile Banner */}
      <div style={{ background: 'var(--card-bg, #ffffff)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '16px', padding: '26px', marginBottom: '16px', boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '18px' }}>
          <div style={{ display: 'flex', gap: '22px', alignItems: 'center' }}>
            <div style={{ width: '80px', height: '80px', borderRadius: '50%', background: 'var(--c-brand)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px', fontWeight: '700', boxShadow: '0 6px 16px rgba(124, 58, 237, 0.3)' }}>
              {student.first_name?.[0]}{student.last_name?.[0]}
            </div>
            <div>
              <h2 style={{ margin: '0', fontSize: '20px', fontWeight: '700', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '12px' }}>
                {student.first_name} {student.last_name}
                <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.15)', color: 'var(--c-success-fg)', fontSize: '12px', fontWeight: '700', padding: '4px 12px', borderRadius: '20px' }}>
                  {student.status || 'Active'}
                </span>
              </h2>
              <div style={{ marginTop: '8px', color: 'var(--text-muted)', fontSize: '13px', display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                <span><i className="fa-solid fa-id-badge me-1" style={{ color: 'var(--c-brand)' }}></i> Roll: <strong>{student.roll_number}</strong></span>
                {student.university_reg_no && (
                  <span><i className="fa-solid fa-building-columns me-1" style={{ color: 'var(--c-brand)' }}></i> Univ. Reg. No.: <strong>{student.university_reg_no}</strong></span>
                )}
                {student.apaar_id && (
                  <span><i className="fa-solid fa-fingerprint me-1" style={{ color: 'var(--c-success-fg)' }}></i> APAAR ID: <strong style={{ fontFamily: 'monospace' }}>{student.apaar_id}</strong></span>
                )}
                <span><i className="fa-solid fa-graduation-cap me-1" style={{ color: 'var(--c-brand)' }}></i> {student.program_name}</span>
                <span><i className="fa-solid fa-users-rectangle me-1" style={{ color: 'var(--c-brand)' }}></i> Cohort: <strong>{student.cohort_name}</strong></span>
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {String(student.status || '').toLowerCase() === 'detained' && (
              <button
                type="button"
                onClick={openReadmitModal}
                className="btn btn-primary"
                style={{ background: '#059669', border: 'none', color: '#fff', padding: '9px 18px', borderRadius: '10px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
              >
                <i className="fa-solid fa-rotate-left"></i> Re-admit
              </button>
            )}
            <Link 
              to={`/unilms/org/students/create_edit?id=${student.id}`} 
              className="btn btn-primary"
              style={{ background: 'var(--c-brand)', border: 'none', color: '#fff', padding: '9px 18px', borderRadius: '10px', fontWeight: '700', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '8px', boxShadow: '0 4px 12px rgba(124, 58, 237, 0.25)' }}
            >
              <i className="fa-solid fa-pen"></i> Edit Profile
            </Link>
            <Link 
              to="/unilms/org/students" 
              className="btn btn-outline"
              style={{ padding: '9px 18px', borderRadius: '10px', fontWeight: '600', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              <i className="fa-solid fa-arrow-left"></i> Back
            </Link>
          </div>
        </div>

        {/* 360 Metric Highlights */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginTop: '16px', paddingTop: '22px', borderTop: '1px solid var(--border-color, var(--c-border))' }}>
          <div style={{ background: 'rgba(99, 102, 241, 0.05)', border: '1px solid rgba(99, 102, 241, 0.15)', borderRadius: '12px', padding: '16px 20px' }}>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.5px' }}>Attendance Rate</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: student.attendance_pct ? '#4f46e5' : '#94a3b8', marginTop: '4px' }}>
              {student.attendance_pct ? `${student.attendance_pct}%` : '—'}
            </div>
            <div style={{ fontSize: '12px', color: student.attendance_pct ? '#059669' : 'var(--text-muted)', marginTop: '2px', fontWeight: '600' }}>
              {student.attendance_summary || 'No Attendance Records'}
            </div>
          </div>

          <div style={{ background: 'rgba(16, 185, 129, 0.05)', border: '1px solid rgba(16, 185, 129, 0.15)', borderRadius: '12px', padding: '16px 20px' }}>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.5px' }}>Cumulative GPA</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: student.cgpa ? '#059669' : '#94a3b8', marginTop: '4px' }}>
              {student.cgpa ? `${student.cgpa} / 10` : '—'}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
              {student.total_credits ? `Total ${student.total_credits} Earned Credits` : 'Awaiting Grading'}
            </div>
            {student.admission_type === 'LATERAL_ENTRY' && Number(student.entry_semester) > 1 && (
              <div style={{ fontSize: '12px', color: 'var(--accent)', marginTop: '4px', fontWeight: 600 }}>
                Lateral entry (Sem {student.entry_semester}): skipped Sem 1–{Number(student.entry_semester) - 1} credits
              </div>
            )}
          </div>

          <div style={{ background: 'rgba(245, 158, 11, 0.05)', border: '1px solid rgba(245, 158, 11, 0.15)', borderRadius: '12px', padding: '16px 20px' }}>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.5px' }}>Active Backlogs</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: (Number(student.backlogs_count) || 0) > 0 ? '#ef4444' : '#10b981', marginTop: '4px' }}>
              {student.backlogs_count !== undefined ? student.backlogs_count : 0}
            </div>
            <div style={{ fontSize: '12px', color: (Number(student.backlogs_count) || 0) > 0 ? '#ef4444' : '#059669', marginTop: '2px', fontWeight: '600' }}>
              {(Number(student.backlogs_count) || 0) > 0 ? 'Remedial coursework required' : 'All registered courses cleared'}
            </div>
          </div>

          <div style={{ background: 'rgba(59, 130, 246, 0.05)', border: '1px solid rgba(59, 130, 246, 0.15)', borderRadius: '12px', padding: '16px 20px' }}>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.5px' }}>Fee Balance Due</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: '#2563eb', marginTop: '4px' }}>
              {student.fee_balance !== undefined ? `₹${Number(student.fee_balance).toLocaleString('en-IN')}` : '₹0.00'}
            </div>
            <div style={{ fontSize: '12px', color: (Number(student.fee_balance) || 0) > 0 ? '#d97706' : '#059669', marginTop: '2px', fontWeight: '600' }}>
              {(Number(student.fee_balance) || 0) > 0 ? 'Dues Outstanding' : 'All Term Fees Cleared'}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '12px', borderBottom: '1px solid var(--border-color)', marginBottom: '22px' }}>
        {[
          { key: 'overview', label: 'Biographical & Contacts', icon: 'fa-user' },
          { key: 'academics', label: 'Academic Courses & Grades', icon: 'fa-book' },
          { key: 'attendance', label: 'Attendance', icon: 'fa-calendar-check' },
          { key: 'fees', label: 'Fee Transactions', icon: 'fa-receipt' },
          { key: 'facilities', label: 'Transport & Hostel', icon: 'fa-bus' },
          { key: 'guardian', label: 'Parent / Guardian Portal', icon: 'fa-people-roof' },
          { key: 'activities', label: 'Activities', icon: 'fa-calendar-star' },
          { key: 'history', label: `Academic History (${student.semester_history?.length || 0})`, icon: 'fa-clock-rotate-left' }
        ].map(tab => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key);
              if (tab.key === 'attendance' && !attDetail && !attLoading && student?.id) {
                setAttLoading(true);
                studentsService.getStudentAttendance(student.id)
                  .then((d) => setAttDetail(d))
                  .catch(() => setAttDetail(null))
                  .finally(() => setAttLoading(false));
              }
              if (tab.key === 'activities' && !activitiesLoaded && !activitiesLoading && student?.id) {
                setActivitiesLoading(true);
                eventsService.getStudentActivities(student.id)
                  .then((d) => setActivities(Array.isArray(d) ? d : []))
                  .catch(() => setActivities([]))
                  .finally(() => {
                    setActivitiesLoading(false);
                    setActivitiesLoaded(true);
                  });
              }
            }}
            style={{
              padding: '12px 18px',
              border: 'none',
              background: 'none',
              cursor: 'pointer',
              fontWeight: '700',
              fontSize: '13px',
              color: activeTab === tab.key ? '#7c3aed' : 'var(--text-muted)',
              borderBottom: activeTab === tab.key ? '3px solid #7c3aed' : '3px solid transparent',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <i className={`fa-solid ${tab.icon}`}></i> {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '22px' }}>
          <div className="card" style={{ padding: '18px', borderRadius: '14px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)' }}>
            <h4 style={{ fontSize: '14px', fontWeight: '700', marginBottom: '18px', color: 'var(--c-brand)' }}>
              <i className="fa-solid fa-address-card me-2"></i> Personal Information
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '13px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Full Name:</span>
                <span style={{ fontWeight: '700' }}>{student.first_name} {student.last_name}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Gender / DOB:</span>
                <span style={{ fontWeight: '600' }}>{student.gender || '—'} • {student.dob || '—'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Category:</span>
                <span style={{ fontWeight: '600' }}>{student.admissionCategory || student.admission_category || student.category || '—'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Blood Group:</span>
                <span style={{ fontWeight: '700', color: 'var(--c-danger-fg)' }}>{student.blood_group || 'O+'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>National ID (Aadhaar):</span>
                <span style={{ fontWeight: '600', fontFamily: 'monospace' }}>{student.aadhar_number || '8745 2314 9081'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Primary Email:</span>
                <span style={{ fontWeight: '600', color: 'var(--c-brand)' }}>{student.email}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Mobile Number:</span>
                <span style={{ fontWeight: '600' }}>{student.phone}</span>
              </div>
            </div>
          </div>

          <div className="card" style={{ padding: '18px', borderRadius: '14px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)' }}>
            <h4 style={{ fontSize: '14px', fontWeight: '700', marginBottom: '18px', color: 'var(--c-brand)' }}>
              <i className="fa-solid fa-location-dot me-2"></i> Residential & Family Details
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '13px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Father / Guardian:</span>
                <span style={{ fontWeight: '700' }}>{student.parent_name || 'Ramesh Verma'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Mother Name:</span>
                <span style={{ fontWeight: '700' }}>{student.mother_name || 'Meena Verma'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Parent Mobile:</span>
                <span style={{ fontWeight: '600' }}>{student.parent_phone || '+91 98765 00001'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Address:</span>
                <span style={{ fontWeight: '600', textAlign: 'right' }}>{student.address || 'Prestige Greenfields, Sector 4'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>City, State:</span>
                <span style={{ fontWeight: '600' }}>{student.city || 'Bengaluru'}, {student.state || 'Karnataka'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Postal Pincode:</span>
                <span style={{ fontWeight: '600' }}>{student.pincode || '560100'}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Academics */}
      {activeTab === 'academics' && (
        <div className="card" style={{ padding: '18px', borderRadius: '14px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)' }}>
          <h4 style={{ fontSize: '14px', fontWeight: '700', marginBottom: '16px', color: 'var(--c-brand)' }}>
            Enrolled Core Courses & Assessment Attainment
          </h4>
          <div className="table-responsive" style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
<table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--bg-main, #f8fafc)', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700' }}>Course Code</th>
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700' }}>Subject Title</th>
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700' }}>Credits</th>
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700' }}>Internal Marks</th>
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700' }}>Attendance</th>
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700' }}>Grade</th>
              </tr>
            </thead>
            <tbody>
              {Array.isArray(student.courses) && student.courses.length > 0 ? (
                student.courses.map((c, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '14px 16px', fontWeight: '700', color: 'var(--c-brand)' }}>{c.code}</td>
                    <td style={{ padding: '14px 16px', fontWeight: '600' }}>{c.title}</td>
                    <td style={{ padding: '14px 16px' }}>{c.credits}</td>
                    <td style={{ padding: '14px 16px', fontWeight: '700' }}>{c.internalMarks || '—'}</td>
                    <td style={{ padding: '14px 16px', color: 'var(--c-success-fg)', fontWeight: '700' }}>{c.attendancePct ? `${c.attendancePct}%` : '—'}</td>
                    <td style={{ padding: '14px 16px' }}>
                      <span className="badge" style={{ background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', fontWeight: '700' }}>{c.grade || '—'}</span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>
                    No enrolled course records found for this student.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
</div>
        </div>
      )}

      {/* Tab 3: Fees */}
      {activeTab === 'fees' && (
        <div className="card" style={{ padding: '18px', borderRadius: '14px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)' }}>
          <h4 style={{ fontSize: '14px', fontWeight: '700', marginBottom: '16px', color: 'var(--c-brand)' }}>
            Fee Invoices & Payment Ledger
          </h4>
          <div className="table-responsive" style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
<table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--bg-main, #f8fafc)', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700' }}>Invoice No</th>
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700' }}>Term / Description</th>
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700' }}>Amount</th>
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700' }}>Payment Date</th>
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700' }}>Mode</th>
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {Array.isArray(student.invoices) && student.invoices.length > 0 ? (
                student.invoices.map((inv, idx) => {
                  const statusUpper = String(inv.status || 'PENDING').toUpperCase();
                  const isPaid = statusUpper === 'PAID';
                  const isPartial = statusUpper === 'PARTIAL';
                  const payDateStr = (inv.payment_date || inv.paymentDate)
                    ? new Date(inv.payment_date || inv.paymentDate).toLocaleDateString('en-GB')
                    : '—';
                  return (
                  <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '14px 16px', fontWeight: '700' }}>{inv.invoice_number || inv.invoiceNumber}</td>
                    <td style={{ padding: '14px 16px' }}>
                      <div>{inv.description || 'Tuition & Academic Fees'}</div>
                      {inv.transactionRef && <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontFamily: 'monospace' }}>Ref: {inv.transactionRef}</div>}
                    </td>
                    <td style={{ padding: '14px 16px', fontWeight: '700' }}>
                      ₹{Number(inv.amount || 0).toLocaleString('en-IN')}
                      {Number(inv.paidAmount || 0) > 0 && Number(inv.balance || 0) > 0 && (
                        <div style={{ fontSize: '12px', color: 'var(--c-success-fg)' }}>Paid: ₹{Number(inv.paidAmount).toLocaleString('en-IN')}</div>
                      )}
                    </td>
                    <td style={{ padding: '14px 16px' }}>{payDateStr}</td>
                    <td style={{ padding: '14px 16px' }}>{inv.payment_mode || inv.paymentMode || '—'}</td>
                    <td style={{ padding: '14px 16px' }}>
                      <span className="badge" style={{ background: isPaid ? '#dcfce7' : isPartial ? '#fef3c7' : '#fee2e2', color: isPaid ? '#15803d' : isPartial ? '#b45309' : '#dc2626', fontWeight: '700' }}>
                        {inv.status || 'PENDING'}
                      </span>
                    </td>
                  </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>
                    No fee invoices or transactions recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
</div>
        </div>
      )}

      {/* Tab 4: Transport & Hostel */}
      {activeTab === 'facilities' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '22px' }}>
          <div className="card" style={{ padding: '18px', borderRadius: '14px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)' }}>
            <h4 style={{ fontSize: '14px', fontWeight: '700', marginBottom: '16px', color: 'var(--c-brand)' }}>
              <i className="fa-solid fa-bus me-2"></i> Transport Pass &amp; Route
            </h4>
            {Array.isArray(student.transportSubscriptions) && student.transportSubscriptions.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
                {student.transportSubscriptions.map((sub, idx) => (
                  <div key={sub.id || idx} style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-main, #f8fafc)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ fontWeight: '700' }}>{sub.route?.routeName || 'Transport Route'}</span>
                      <span className="badge" style={{ background: String(sub.status).toLowerCase() === 'active' ? '#dcfce7' : '#fef3c7', color: String(sub.status).toLowerCase() === 'active' ? '#15803d' : '#b45309', fontWeight: '700' }}>
                        {sub.status || 'Active'}
                      </span>
                    </div>
                    <div style={{ color: 'var(--text-muted)' }}>Boarding Stop: <strong style={{ color: 'var(--text-primary)' }}>{sub.stop?.stopName || '—'}</strong></div>
                    <div style={{ color: 'var(--text-muted)', marginTop: '4px' }}>Pass Fee: <strong style={{ color: 'var(--text-primary)' }}>₹{Number(sub.feeAmount || sub.stop?.stopFee || 0).toLocaleString('en-IN')}</strong></div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: '13px', padding: '16px 0' }}>No transport pass assigned to this student.</div>
            )}
          </div>

          <div className="card" style={{ padding: '18px', borderRadius: '14px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)' }}>
            <h4 style={{ fontSize: '14px', fontWeight: '700', marginBottom: '16px', color: 'var(--c-brand)' }}>
              <i className="fa-solid fa-bed me-2"></i> Hostel Accommodation
            </h4>
            {Array.isArray(student.hostelAllocations) && student.hostelAllocations.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
                {student.hostelAllocations.map((alloc, idx) => (
                  <div key={alloc.id || idx} style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-main, #f8fafc)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ fontWeight: '700' }}>{alloc.room?.hostel?.name || 'Campus Hostel'}</span>
                      <span className="badge" style={{ background: String(alloc.status).toLowerCase() === 'active' ? '#dcfce7' : '#f1f5f9', color: String(alloc.status).toLowerCase() === 'active' ? '#15803d' : '#64748b', fontWeight: '700' }}>
                        {alloc.status || 'Active'}
                      </span>
                    </div>
                    <div style={{ color: 'var(--text-muted)' }}>Room No: <strong style={{ color: 'var(--text-primary)' }}>{alloc.room?.roomNumber || '—'}</strong></div>
                    <div style={{ color: 'var(--text-muted)', marginTop: '4px' }}>Monthly Fee: <strong style={{ color: 'var(--text-primary)' }}>₹{Number(alloc.room?.monthlyFee || 0).toLocaleString('en-IN')}</strong></div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: '13px', padding: '16px 0' }}>No hostel room allocated to this student.</div>
            )}
          </div>
        </div>
      )}

      {/* Tab 5: Guardian */}
      {activeTab === 'guardian' && (
        <div className="card" style={{ padding: '18px', borderRadius: '14px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <h4 style={{ fontSize: '14px', fontWeight: '700', margin: 0, color: 'var(--c-brand)' }}>
              Parent Portal Credentials & Access Status
            </h4>
            <Link
              to="/unilms/org/students/parents"
              className="btn btn-primary"
              style={{ padding: '7px 14px', borderRadius: '8px', fontSize: '12.5px', fontWeight: '700', textDecoration: 'none', background: 'var(--c-brand)', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <i className="fa-solid fa-user-plus"></i> Manage / Create Parent Login
            </Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '540px', fontSize: '13.5px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Registered Guardian:</span>
              <span style={{ fontWeight: '700' }}>{student.parent_name || '—'}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Contact Mobile:</span>
              <span style={{ fontWeight: '600' }}>{student.parent_phone || '—'}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Parent Portal Login:</span>
              <span className="badge" style={{ background: student.parentAccounts?.length > 0 ? '#dcfce7' : '#fef3c7', color: student.parentAccounts?.length > 0 ? '#15803d' : '#b45309', fontWeight: '700' }}>
                {student.parentAccounts?.length > 0 ? `${student.parentAccounts.length} Account(s) Linked` : 'Not Created Yet'}
              </span>
            </div>
            {Array.isArray(student.parentAccounts) && student.parentAccounts.length > 0 && (
              <div style={{ marginTop: '8px', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-main, #f8fafc)' }}>
                {student.parentAccounts.map((pa) => (
                  <div key={pa.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', padding: '4px 0' }}>
                    <span><strong>{pa.fatherName}</strong> ({pa.relationship})</span>
                    <span style={{ color: 'var(--c-brand)', fontWeight: '600' }}>{pa.email} • {pa.phone}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: ATTENDANCE (C8) */}
      {activeTab === 'attendance' && (
        <div className="card" style={{ background: 'var(--card-bg, #fff)', borderRadius: '16px', padding: '18px', border: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '700' }}>
              <i className="fa-solid fa-calendar-check me-2" style={{ color: 'var(--c-brand)' }}></i> Attendance &amp; Condonation Summary
            </h4>
            {attDetail?.eligibility && (
              <span style={{
                padding: '5px 12px',
                borderRadius: '999px',
                fontSize: '12px',
                fontWeight: '700',
                background: attDetail.eligibility.status === 'ELIGIBLE' ? '#DCFCE7' : attDetail.eligibility.status === 'CONDONATION_POSSIBLE' ? '#FEF3C7' : '#FEE2E2',
                color: attDetail.eligibility.status === 'ELIGIBLE' ? '#166534' : attDetail.eligibility.status === 'CONDONATION_POSSIBLE' ? '#92400E' : '#991B1B',
              }}>
                {attDetail.eligibility.status.replace(/_/g, ' ')} {attDetail.eligibility.reason ? `· ${attDetail.eligibility.reason}` : ''}
              </span>
            )}
          </div>

          {attLoading ? (
            <div style={{ padding: '18px', color: 'var(--text-muted)' }}>Loading attendance details...</div>
          ) : !attDetail ? (
            <div style={{ padding: '18px', color: 'var(--text-muted)' }}>No attendance records found.</div>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', marginBottom: '20px' }}>
                <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--c-surface-subtle)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Overall Attendance</div>
                  <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--c-brand)', marginTop: '4px' }}>
                    {attDetail.overall?.total > 0 ? `${attDetail.overall.percentage}%` : '—'}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{attDetail.overall?.present || 0} / {attDetail.overall?.total || 0} sessions</div>
                </div>
                <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--c-surface-subtle)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Condonation Granted</div>
                  <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--c-success-fg)', marginTop: '4px' }}>
                    {attDetail.overall?.condonedSessions || 0} sessions
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    {attDetail.condonations?.length > 0 ? `${attDetail.condonations.length} entry(ies)` : 'None recorded'}
                  </div>
                </div>
              </div>

              <h5 style={{ margin: '0 0 10px', fontSize: '13.5px', fontWeight: '700' }}>Subject-wise Breakdown</h5>
              <div style={{ overflowX: 'auto', marginBottom: '20px' }}>
                <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '1px solid var(--border-color)', textAlign: 'left', fontSize: '12px' }}>
                      <th style={{ padding: '10px 12px' }}>Subject</th>
                      <th style={{ padding: '10px 12px', textAlign: 'center' }}>Attended / Held</th>
                      <th style={{ padding: '10px 12px', textAlign: 'center' }}>Percentage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(attDetail.subjects || []).length === 0 ? (
                      <tr><td colSpan="3" style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)' }}>No subject sessions recorded yet.</td></tr>
                    ) : (
                      (attDetail.subjects || []).map((s) => (
                        <tr key={s.subjectId} style={{ borderBottom: '1px solid var(--border-color)', fontSize: '13px' }}>
                          <td style={{ padding: '10px 12px', fontWeight: '600' }}>{s.subjectCode} — {s.subjectName}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'center' }}>{s.present} / {s.total}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: '700', color: s.percentage >= (attDetail.rules?.attendanceThresholdPct || 75) ? '#059669' : '#DC2626' }}>
                            {s.total > 0 ? `${s.percentage}%` : '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <h5 style={{ margin: '0 0 10px', fontSize: '13.5px', fontWeight: '700' }}>Date-wise Session Log</h5>
              <div style={{ overflowX: 'auto' }}>
                <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '1px solid var(--border-color)', textAlign: 'left', fontSize: '12px' }}>
                      <th style={{ padding: '10px 12px' }}>Date</th>
                      <th style={{ padding: '10px 12px' }}>Period</th>
                      <th style={{ padding: '10px 12px' }}>Subject</th>
                      <th style={{ padding: '10px 12px' }}>Topic</th>
                      <th style={{ padding: '10px 12px' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(attDetail.recentRecords || []).length === 0 ? (
                      <tr><td colSpan="5" style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)' }}>No session attendance logs found.</td></tr>
                    ) : (
                      (attDetail.recentRecords || []).map((r) => (
                        <tr key={r.id} style={{ borderBottom: '1px solid var(--border-color)', fontSize: '13px' }}>
                          <td style={{ padding: '8px 12px' }}>{r.date ? new Date(r.date).toLocaleDateString('en-GB') : '—'}</td>
                          <td style={{ padding: '8px 12px' }}>P{r.periodNumber || 1}</td>
                          <td style={{ padding: '8px 12px' }}>{r.subjectCode} {r.subjectName}</td>
                          <td style={{ padding: '8px 12px', color: 'var(--text-muted)' }}>{r.topic || '—'}</td>
                          <td style={{ padding: '8px 12px', fontWeight: '700', color: r.status === 'ABSENT' ? '#DC2626' : '#059669' }}>{r.status}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 6: ACADEMIC HISTORY */}
      {activeTab === 'history' && (
        <div className="card" style={{ background: 'var(--card-bg, #fff)', borderRadius: '16px', padding: '18px', border: '1px solid var(--border-color)' }}>
          <h4 style={{ margin: '0 0 16px 0', fontSize: '14px', fontWeight: '700' }}>
            <i className="fa-solid fa-clock-rotate-left me-2" style={{ color: 'var(--c-brand)' }}></i> Semester Academic History
          </h4>
          {student.semester_history?.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {student.semester_history.map((h) => (
                <div key={h.id} style={{ padding: '12px 16px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--c-surface-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ fontWeight: '700', fontSize: '13.5px', color: 'var(--c-text-strong)' }}>
                      {termLabel(h.semester, student.term_type)} &middot; {h.academicYear} &middot; {h.cohortName || student.cohort_name}
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--c-text)', marginTop: '2px' }}>
                      {h.regulationCode ? `Regulation ${h.regulationCode} · ` : ''}{h.reason || 'Recorded'} {h.doneBy ? `· By ${h.doneBy}` : ''}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="badge" style={{
                      background: h.result === 'Detained' ? '#FEE2E2' : (h.result === 'Condoned' || h.result === 'Re-joined' ? '#FEF3C7' : '#DCFCE7'),
                      color: h.result === 'Detained' ? '#991B1B' : (h.result === 'Condoned' || h.result === 'Re-joined' ? '#92400E' : '#166534'),
                      fontWeight: '700',
                      padding: '4px 10px',
                      borderRadius: '14px',
                      fontSize: '12px',
                    }}>
                      {h.result}
                    </span>
                    <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '4px' }}>
                      {new Date(h.recordedAt).toLocaleDateString('en-GB')}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '13px' }}>No semester history recorded yet.</p>
          )}
        </div>
      )}

      {activeTab === 'activities' && (
        <div className="dashboard-card" style={{ padding: '18px' }}>
          <h4 style={{ margin: '0 0 14px', fontSize: '14px', fontWeight: '700', color: 'var(--text-main)' }}>
            Co-Curricular, Extension &amp; Event Activities
          </h4>
          {activitiesLoading ? (
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '13px' }}>Loading activities...</p>
          ) : activities.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '13px' }}>
              No event or extension activity participation recorded for this student yet.
            </p>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Event</th>
                    <th>Type</th>
                    <th>Role</th>
                    <th>Date</th>
                    <th>Venue</th>
                    <th>Academic Year</th>
                  </tr>
                </thead>
                <tbody>
                  {activities.map((act) => (
                    <tr key={act.participantId}>
                      <td className="fw-semibold">{act.title}</td>
                      <td><span className="badge bg-info-subtle text-info">{act.type}</span></td>
                      <td><span className="badge bg-primary-subtle text-primary">{act.role}</span></td>
                      <td className="small">{formatDate(act.startDate)}</td>
                      <td className="small text-muted">{act.venue || '—'}</td>
                      <td className="small">{act.academicYear}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {student?.id && <div style={{ marginTop: '22px' }}><PeerTeachingList studentId={student.id} /></div>}
        </div>
      )}

      {/* RE-ADMIT DETAINED STUDENT MODAL */}
      {isReadmitOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(4px)', zIndex: 10050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
          onClick={() => setIsReadmitOpen(false)}
        >
          <div
            style={{ background: 'var(--c-surface)', borderRadius: '16px', maxWidth: '560px', width: '100%', padding: '18px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 45px rgba(0,0,0,0.25)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 6px', fontSize: '15px', fontWeight: '700' }}>Re-admit Detained Student</h3>
            <p style={{ margin: '0 0 14px', fontSize: '13px', color: 'var(--c-text)' }}>
              <strong>{student.first_name} {student.last_name}</strong> ({student.roll_number}) &mdash; roll number will be preserved.
            </p>
            {readmitError && (
              <div style={{ background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', padding: '10px 12px', borderRadius: '8px', marginBottom: '12px', fontSize: '12.5px', fontWeight: '600' }}>
                {readmitError}
              </div>
            )}
            <form onSubmit={handleConfirmReadmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', marginBottom: '4px' }}>Target Junior Batch *</label>
                <select className="form-control" required value={readmitBatchId} onChange={(e) => handleReadmitBatchChange(e.target.value)}>
                  <option value="">-- Select Junior Batch ({termLabel(student.current_semester, student.term_type)}) --</option>
                  {(readmitPreview?.eligibleBatches || []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.regulation?.code || 'Reg'}) &mdash; {b.semesterName}
                    </option>
                  ))}
                </select>
              </div>
              {readmitBatchId && (
                <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', fontSize: '12.5px' }}>
                  <div style={{ fontWeight: '700', marginBottom: '6px' }}>
                    Regulation Comparison ({readmitPreview?.regulationDiff?.targetRegulationCode || 'Target'})
                  </div>
                  <div style={{ color: 'var(--c-success-fg)', marginBottom: '4px' }}>
                    <strong>Exempted (already passed):</strong>{' '}
                    {readmitPreview?.regulationDiff?.exemptedSubjects?.length > 0
                      ? readmitPreview.regulationDiff.exemptedSubjects.map((s) => s.code).join(', ')
                      : 'None'}
                  </div>
                  <div style={{ color: '#1E40AF' }}>
                    <strong>Subjects to take:</strong>{' '}
                    {readmitPreview?.regulationDiff?.newSubjects?.length > 0
                      ? readmitPreview.regulationDiff.newSubjects.map((s) => s.code).join(', ')
                      : 'Same as current curriculum'}
                  </div>
                </div>
              )}
              <div>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', marginBottom: '4px' }}>Re-joining Fee (₹, optional)</label>
                <input type="number" min="0" className="form-control" value={readmitFee} onChange={(e) => setReadmitFee(e.target.value)} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', marginBottom: '4px' }}>Remarks / Reason</label>
                <input type="text" className="form-control" placeholder="e.g. Re-admitted to 2027 batch for Semester 1" value={readmitReason} onChange={(e) => setReadmitReason(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setIsReadmitOpen(false)}>Cancel</button>
                <button type="submit" disabled={readmitting || !readmitBatchId} className="btn btn-primary" style={{ background: '#059669', color: '#fff', border: 'none', padding: '8px 18px', borderRadius: '8px', fontWeight: '700' }}>
                  {readmitting ? 'Processing...' : 'Confirm Re-admission'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

export default OrgStudentsProfile;