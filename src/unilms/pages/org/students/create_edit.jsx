import React, { useState, useEffect } from 'react';
import { IndianDateInput } from '../../../components';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import studentsService from '../../../services/students.service';
import academicsService from '../../../services/academics.service';
import { confirmApaarIfChanged } from '../../../utils/apaarConfirm';

const OrgStudentsCreateEdit = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const editId = searchParams.get('id');
  const [originalApaar, setOriginalApaar] = useState('');

  const [programsList, setProgramsList] = useState([]);
  const [cohortsList, setCohortsList] = useState([]);
  const [sectionsList, setSectionsList] = useState([]);
  const [loading, setLoading] = useState(true);

  const [formData, setFormData] = useState({
    roll_number: '',
    university_reg_no: '',
    apaar_id: '',
    first_name: '',
    last_name: '',
    gender: '',
    dob: '',
    program_id: '',
    cohort_id: '',
    section_id: '',
    cohort_name: '',
    status: 'Active',
    email: '',
    phone: '',
    password: '',
    parent_name: '',
    parent_phone: '',
    parent_email: '',
    create_parent_login: true,
    mother_name: '',
    intake_type: 'REGULAR',
    previous_institute: '',
    entry_semester: 1,
    blood_group: 'B+',
    aadhar_number: '',
    emergency_contact: '',
    address: '',
    city: '',
    state: '',
    pincode: ''
  });

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const init = async () => {
      try {
        setLoading(true);
        const [progs, chs, secs] = await Promise.all([
          academicsService.getPrograms(),
          academicsService.getCohorts(),
          academicsService.getSections().catch(() => [])
        ]);
        setProgramsList(Array.isArray(progs) ? progs : []);
        setCohortsList(Array.isArray(chs) ? chs : []);
        setSectionsList(Array.isArray(secs) ? secs : []);

        if (editId) {
          const st = await studentsService.getStudentById(editId);
          if (st) {
            setOriginalApaar(st.apaarId || st.apaar_id || '');
            setFormData({
              roll_number: st.rollNumber || st.roll_number || '',
              university_reg_no: st.universityRegNo || st.university_reg_no || '',
              apaar_id: st.apaarId || st.apaar_id || '',
              first_name: st.firstName || st.first_name || '',
              last_name: st.lastName || st.last_name || '',
              gender: st.gender || '',
              dob: st.dob ? String(st.dob).split('T')[0] : '',
              program_id: st.programId || st.program_id || '',
              cohort_id: st.cohortId || st.cohort_id || '',
              section_id: st.sectionId || st.section_id || '',
              cohort_name: st.cohort?.name || st.cohort_name || '',
              status: st.status || 'Active',
              email: st.email || '',
              phone: st.phone || '',
              password: '',
              parent_name: st.parentName || st.parent_name || '',
              parent_phone: st.parentPhone || st.parent_phone || '',
              parent_email: st.parentEmail || st.parent_email || '',
              mother_name: st.motherName || st.mother_name || '',
              intake_type: st.intakeType || 'REGULAR',
              previous_institute: st.previousInstitute || '',
              // F04-09: a lateral-entry student never joins in semester 1; old rows saved with 1 show 3.
              entry_semester: (st.intakeType === 'LATERAL_ENTRY' && Number(st.entrySemester || 1) < 2) ? 3 : (st.entrySemester || 1),
              blood_group: st.bloodGroup || 'B+',
              aadhar_number: st.aadharNumber || st.aadhar_number || '',
              emergency_contact: st.emergencyContact || st.emergency_contact || '',
              address: st.address || '',
              city: st.city || '',
              state: st.state || '',
              pincode: st.pincode || ''
            });
          }
        } else {
          const allSt = await studentsService.getStudents();
          const count = (Array.isArray(allSt) ? allSt.length : 0) + 1;
          setFormData(prev => ({
            ...prev,
            program_id: progs.length > 0 ? progs[0].id : '',
            cohort_id: chs.length > 0 ? chs[0].id : ''
          }));
        }
      } catch (err) {
        console.error('Load student form error:', err);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [editId]);

  const handleProgramChange = (e) => {
    const progId = e.target.value;
    setFormData(prev => ({
      ...prev,
      program_id: progId
    }));
  };

  const digitsOnly = (value, maxLen) => value.replace(/\D/g, '').slice(0, maxLen);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!formData.roll_number.trim() || !formData.first_name.trim()) return;

    if (formData.phone && !/^\d{10}$/.test(formData.phone)) {
      setFormError('Student Mobile Number must be exactly 10 digits.');
      return;
    }
    if (formData.parent_phone && !/^\d{10}$/.test(formData.parent_phone)) {
      setFormError('Parent / Guardian Phone must be exactly 10 digits.');
      return;
    }
    if (formData.emergency_contact && !/^\d{10}$/.test(formData.emergency_contact)) {
      setFormError('Emergency Contact must be exactly 10 digits.');
      return;
    }
    if (formData.aadhar_number && !/^\d{12}$/.test(formData.aadhar_number)) {
      setFormError('Aadhaar / National ID must be exactly 12 digits.');
      return;
    }
    if (formData.pincode && !/^\d{6}$/.test(formData.pincode)) {
      setFormError('Pincode / Postal Code must be exactly 6 digits.');
      return;
    }
    if (!editId && formData.parent_email && formData.create_parent_login && (!formData.parent_name.trim() || !formData.parent_phone)) {
      setFormError('To create the parent login, fill in the parent / guardian name and phone too (or untick "Create parent login").');
      return;
    }
    if (formData.apaar_id && !/^\d{12}$/.test(formData.apaar_id)) {
      setFormError('APAAR / ABC ID must be exactly 12 digits.');
      return;
    }
    // A1: confirm a new or changed APAAR ID before saving.
    const apaarOk = await confirmApaarIfChanged({
      apaar: formData.apaar_id,
      original: originalApaar,
      studentName: `${formData.first_name || ''} ${formData.last_name || ''}`,
      rollNumber: formData.roll_number.trim().toUpperCase(),
      inputSelector: 'input[name="apaarId"]',
    });
    if (!apaarOk) return;

    try {
      const payload = {
        rollNumber: formData.roll_number.trim().toUpperCase(),
        universityRegNo: formData.university_reg_no.trim().toUpperCase() || null,
        apaarId: formData.apaar_id.trim() || null,
        firstName: formData.first_name,
        lastName: formData.last_name,
        gender: formData.gender || undefined,
        dob: formData.dob || undefined,
        programId: formData.program_id || null,
        cohortId: formData.cohort_id || null,
        sectionId: formData.section_id || null,
        status: formData.status,
        email: formData.email,
        phone: formData.phone,
        password: formData.password || undefined,
        parentName: formData.parent_name,
        parentPhone: formData.parent_phone,
        parentEmail: formData.parent_email || null,
        ...(!editId && formData.parent_email && formData.create_parent_login ? { createParentLogin: true } : {}),
        motherName: formData.mother_name,
        intakeType: formData.intake_type || 'REGULAR',
        previousInstitute: formData.previous_institute || null,
        entrySemester: formData.intake_type === 'LATERAL_ENTRY' ? Math.max(2, Number(formData.entry_semester) || 3) : (Number(formData.entry_semester) || 1),
        bloodGroup: formData.blood_group,
        aadharNumber: formData.aadhar_number,
        emergencyContact: formData.emergency_contact,
        address: formData.address,
        city: formData.city,
        state: formData.state,
        pincode: formData.pincode
      };

      let createdRes = null;
      if (editId) {
        await studentsService.updateStudent(editId, payload);
      } else {
        createdRes = await studentsService.createStudent(payload);
      }

      const tempPwd = createdRes?.temporaryPassword || createdRes?.data?.temporaryPassword;
      const parentLogin = createdRes?.parentLogin || createdRes?.data?.parentLogin;
      const parentLoginError = createdRes?.parentLoginError || createdRes?.data?.parentLoginError;
      // D1: tell the admin about the parent login as well.
      const parentNote = parentLogin?.temporaryPassword
        ? ` Parent login (${parentLogin.email}) one-time password: ${parentLogin.temporaryPassword}.`
        : parentLogin?.linkedExisting
          ? ` Linked to the existing parent login ${parentLogin.email}.`
          : parentLoginError ? ` ${parentLoginError}` : '';
      if (tempPwd || parentNote) {
        setSavedSuccess(`Student created!${tempPwd ? ` Student one-time password: ${tempPwd} (share with student; expires on first login).` : ''}${parentNote}`);
      } else {
        setSavedSuccess(true);
        setTimeout(() => {
          navigate('/unilms/org/students');
        }, 1200);
      }
    } catch (err) {
      console.error('Save student error:', err);
      setFormError(err.response?.data?.message || err.message || 'Operation failed');
    }
  };

  return (
    <section className="view-section active">
      {formError && (
        <div style={{ background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', padding: '12px 16px', borderRadius: '10px', marginBottom: '16px', fontSize: '13px', fontWeight: 600 }}>
          <i className="fa-solid fa-circle-exclamation me-2"></i>
          {formError}
        </div>
      )}
      {savedSuccess && (
        <div style={{ background: '#10B981', color: '#fff', padding: '14px 20px', borderRadius: '10px', marginBottom: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', fontWeight: '700', boxShadow: '0 4px 14px rgba(16, 185, 129, 0.25)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <i className="fa-solid fa-circle-check" style={{ fontSize: '18px' }}></i>
            <span>{typeof savedSuccess === 'string' ? savedSuccess : 'Student master record saved successfully! Redirecting to directory...'}</span>
          </div>
          {typeof savedSuccess === 'string' && (
            <button type="button" onClick={() => navigate('/unilms/org/students')} style={{ background: 'var(--c-surface)', color: 'var(--c-success-fg)', border: 'none', borderRadius: '6px', padding: '6px 12px', fontWeight: '700', cursor: 'pointer' }}>
              Go to Directory
            </button>
          )}
        </div>
      )}

      {/* Top Header Card matching Reference UI (Image 1 & 2) */}
      <div
        style={{
          background: 'var(--card-bg, #fff)',
          border: '1px solid var(--border-color)',
          borderRadius: '16px',
          padding: 'clamp(16px, 3vw, 22px) clamp(18px, 3vw, 26px)',
          marginBottom: '20px',
          boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '46px',
              height: '46px',
              minWidth: '46px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #2563EB, #1D4ED8)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '20px',
              boxShadow: '0 4px 14px rgba(37, 99, 235, 0.3)'
            }}
          >
            <i className="fa-solid fa-user-plus"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
              {editId ? 'Edit Student Record' : 'Register New Student (Full Form)'}
            </h2>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
              Student details and portal login.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <Link to="/unilms/org/students" className="btn btn-outline" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 18px', borderRadius: '10px', textDecoration: 'none', fontWeight: '700', color: 'var(--text-primary)', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)', whiteSpace: 'nowrap' }}>
          <i className="fa-solid fa-arrow-left" style={{ color: '#2563EB' }}></i>
          <span>Student Directory</span>
        </Link>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="card" style={{ padding: '30px', borderRadius: '14px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
        {/* Section 1 */}
        <h4 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-brand)', marginBottom: '20px', borderBottom: '2px solid rgba(124, 58, 237, 0.12)', paddingBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <i className="fa-solid fa-id-card"></i> 1. Academic & Identification Information
        </h4>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '18px', marginBottom: '18px' }}>
          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Roll Number / Admission No. *</label>
            <input 
              type="text" 
              required
              value={formData.roll_number}
              onChange={(e) => setFormData({ ...formData, roll_number: e.target.value.toUpperCase() })}
              className="form-control" 
              placeholder="e.g. 22A31A0501"
              style={{ fontWeight: '700', borderRadius: '8px' }} 
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>University Register No. <span style={{ color: 'var(--c-text-muted)', fontWeight: 500 }}>(Optional)</span></label>
            <input 
              type="text" 
              value={formData.university_reg_no || ''}
              onChange={(e) => setFormData({ ...formData, university_reg_no: e.target.value.toUpperCase() })}
              className="form-control" 
              placeholder="e.g. USN / JNTU Reg. No."
              style={{ borderRadius: '8px' }} 
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>APAAR / ABC ID <span style={{ color: 'var(--c-text-muted)', fontWeight: 500 }}>(12 digits, Optional)</span></label>
            <input
              type="text"
              maxLength={12}
              pattern="\d{12}"
              title="APAAR / ABC ID must be exactly 12 digits"
              name="apaarId"
              value={formData.apaar_id || ''}
              onChange={(e) => setFormData({ ...formData, apaar_id: e.target.value.replace(/\D/g, '').slice(0, 12) })}
              className="form-control"
              placeholder="e.g. 123456789012"
              style={{ borderRadius: '8px', fontFamily: 'monospace' }}
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>First Name *</label>
            <input 
              type="text" 
              required
              value={formData.first_name}
              onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
              className="form-control" 
              placeholder="First Name" 
              style={{ borderRadius: '8px' }}
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Last Name</label>
            <input 
              type="text" 
              value={formData.last_name}
              onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
              className="form-control" 
              placeholder="Last Name" 
              style={{ borderRadius: '8px' }}
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Program Assignment *</label>
            <select 
              value={formData.program_id}
              onChange={handleProgramChange}
              className="form-control" 
              style={{ borderRadius: '8px' }}
            >
              <option value="">-- Choose Degree Program --</option>
              {programsList.map(p => (
                <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Cohort / Batch Assignment</label>
            <select 
              value={formData.cohort_id}
              onChange={(e) => {
                const ch = cohortsList.find(c => c.id === e.target.value);
                setFormData({
                  ...formData,
                  cohort_id: e.target.value,
                  cohort_name: ch?.name || '',
                  program_id: formData.program_id || ch?.programId || ch?.program_id || '',
                });
              }}
              className="form-control" 
              style={{ borderRadius: '8px' }}
            >
              <option value="">-- Select Cohort --</option>
              {cohortsList.map(c => (
                <option key={c.id} value={c.id}>{c.name} ({c.semesterName || 'Semester 1'})</option>
              ))}
            </select>
            {!editId && formData.cohort_id && (() => {
              const ch = cohortsList.find(c => c.id === formData.cohort_id);
              return ch ? (
                <small style={{ color: 'var(--c-text)', fontSize: '12px', marginTop: '4px', display: 'block' }}>
                  Student will start in <strong>{ch.semesterName || 'Semester 1'}</strong> (matching this batch).
                </small>
              ) : null;
            })()}
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Section Assignment</label>
            <select
              value={formData.section_id}
              onChange={(e) => setFormData({ ...formData, section_id: e.target.value })}
              className="form-control"
              style={{ borderRadius: '8px' }}
            >
              <option value="">-- Select Section --</option>
              {sectionsList
                .filter((s) => !formData.cohort_id || s.cohortId === formData.cohort_id)
                .map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
            </select>
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Gender</label>
            <select
              value={formData.gender}
              onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
              className="form-control"
              style={{ borderRadius: '8px' }}
            >
              <option value="">-- Select Gender --</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Date of Birth</label>
            <IndianDateInput
              value={formData.dob}
              onChange={(val) => setFormData({ ...formData, dob: val })}
              className="form-control"
              style={{ borderRadius: '8px' }}
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Enrollment Status</label>
            <select 
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              className="form-control"
              style={{ borderRadius: '8px' }}
            >
              <option value="Active">Active</option>
              <option value="Promoted">Promoted</option>
              <option value="Detained">Detained</option>
              <option value="Graduated">Graduated</option>
              <option value="Dropped">Dropped Out</option>
            </select>
          </div>
        </div>

        {/* Section 2 */}
        <h4 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-brand)', marginBottom: '20px', borderBottom: '2px solid rgba(124, 58, 237, 0.12)', paddingBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <i className="fa-solid fa-lock"></i> 2. Portal Login & Contact Details
        </h4>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '18px', marginBottom: '18px' }}>
          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Student Email Address *</label>
            <input 
              type="email" 
              required
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="form-control" 
              placeholder="student@college.edu" 
              style={{ borderRadius: '8px' }}
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Student Mobile Number</label>
            <input 
              type="text" 
              inputMode="numeric"
              maxLength={10}
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: digitsOnly(e.target.value, 10) })}
              className="form-control" 
              placeholder="10-digit mobile number" 
              style={{ borderRadius: '8px' }}
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>
              {editId ? 'Reset Password (Leave blank to keep current)' : 'Initial Password'}
            </label>
            <input 
              type="password" 
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              className="form-control"  
              placeholder="••••••••" 
              style={{ borderRadius: '8px' }}
            />
          </div>
        </div>

        {/* Section 3 */}
        <h4 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-brand)', marginBottom: '20px', borderBottom: '2px solid rgba(124, 58, 237, 0.12)', paddingBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <i className="fa-solid fa-users"></i> 3. Guardian & Biographical Information
        </h4>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '18px', marginBottom: '18px' }}>
          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Father / Guardian Name</label>
            <input 
              type="text" 
              value={formData.parent_name}
              onChange={(e) => setFormData({ ...formData, parent_name: e.target.value })}
              className="form-control" 
              placeholder="Father or Guardian Name" 
              style={{ borderRadius: '8px' }}
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Parent / Guardian Phone</label>
            <input 
              type="text" 
              inputMode="numeric"
              maxLength={10}
              value={formData.parent_phone}
              onChange={(e) => setFormData({ ...formData, parent_phone: digitsOnly(e.target.value, 10) })}
              className="form-control" 
              placeholder="10-digit mobile number" 
              style={{ borderRadius: '8px' }}
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Mother Name</label>
            <input 
              type="text" 
              value={formData.mother_name}
              onChange={(e) => setFormData({ ...formData, mother_name: e.target.value })}
              className="form-control" 
              placeholder="Mother Name" 
              style={{ borderRadius: '8px' }}
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Parent / Guardian Email</label>
            <input 
              type="email" 
              value={formData.parent_email}
              onChange={(e) => setFormData({ ...formData, parent_email: e.target.value })}
              className="form-control" 
              placeholder="parent@example.com" 
              style={{ borderRadius: '8px' }}
            />
            {!editId && formData.parent_email && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px', fontSize: '12.5px', fontWeight: 600, color: 'var(--c-text)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  name="createParentLogin"
                  checked={Boolean(formData.create_parent_login)}
                  onChange={(e) => setFormData({ ...formData, create_parent_login: e.target.checked })}
                />
                Create parent login (one-time password shown after saving)
              </label>
            )}
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Intake / Entry Type</label>
            <select 
              value={formData.intake_type}
              onChange={(e) => setFormData({ ...formData, intake_type: e.target.value, entry_semester: e.target.value === 'LATERAL_ENTRY' && Number(formData.entry_semester) < 2 ? 3 : formData.entry_semester })}
              className="form-control"
              style={{ borderRadius: '8px' }}
            >
              <option value="REGULAR">Regular (First Year)</option>
              <option value="LATERAL_ENTRY">Lateral Entry / Transfer</option>
            </select>
          </div>

          {formData.intake_type === 'LATERAL_ENTRY' && (
            <>
              <div className="form-group">
                <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Previous Institute</label>
                <input 
                  type="text" 
                  value={formData.previous_institute}
                  onChange={(e) => setFormData({ ...formData, previous_institute: e.target.value })}
                  className="form-control" 
                  placeholder="Previous polytechnic / college" 
                  style={{ borderRadius: '8px' }}
                />
              </div>
              <div className="form-group">
                <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Entry Semester</label>
                <input 
                  type="number" 
                  min="2"
                  max="10"
                  value={formData.entry_semester}
                  onChange={(e) => setFormData({ ...formData, entry_semester: Number(e.target.value) || 3 })}
                  className="form-control" 
                  style={{ borderRadius: '8px' }}
                />
              </div>
            </>
          )}

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Blood Group</label>
            <select 
              value={formData.blood_group}
              onChange={(e) => setFormData({ ...formData, blood_group: e.target.value })}
              className="form-control"
              style={{ borderRadius: '8px' }}
            >
              <option value="A+">A+</option>
              <option value="A-">A-</option>
              <option value="B+">B+</option>
              <option value="B-">B-</option>
              <option value="O+">O+</option>
              <option value="O-">O-</option>
              <option value="AB+">AB+</option>
              <option value="AB-">AB-</option>
            </select>
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Aadhaar / National ID</label>
            <input 
              type="text" 
              inputMode="numeric"
              maxLength={12}
              value={formData.aadhar_number}
              onChange={(e) => setFormData({ ...formData, aadhar_number: digitsOnly(e.target.value, 12) })}
              className="form-control" 
              placeholder="12-digit Aadhaar number" 
              style={{ borderRadius: '8px' }}
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Emergency Contact</label>
            <input 
              type="text" 
              inputMode="numeric"
              maxLength={10}
              value={formData.emergency_contact}
              onChange={(e) => setFormData({ ...formData, emergency_contact: digitsOnly(e.target.value, 10) })}
              className="form-control" 
              placeholder="10-digit emergency phone" 
              style={{ borderRadius: '8px' }}
            />
          </div>

          <div className="form-group" style={{ gridColumn: 'span 2' }}>
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Street Address</label>
            <input 
              type="text" 
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className="form-control" 
              placeholder="House / Flat No., Street, Area" 
              style={{ borderRadius: '8px' }}
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>City</label>
            <input 
              type="text" 
              value={formData.city}
              onChange={(e) => setFormData({ ...formData, city: e.target.value })}
              className="form-control" 
              placeholder="City" 
              style={{ borderRadius: '8px' }}
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>State</label>
            <input 
              type="text" 
              value={formData.state}
              onChange={(e) => setFormData({ ...formData, state: e.target.value })}
              className="form-control" 
              placeholder="State" 
              style={{ borderRadius: '8px' }}
            />
          </div>

          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Pincode / Postal Code</label>
            <input 
              type="text" 
              inputMode="numeric"
              maxLength={6}
              value={formData.pincode}
              onChange={(e) => setFormData({ ...formData, pincode: digitsOnly(e.target.value, 6) })}
              className="form-control" 
              placeholder="6-digit pincode (e.g. 560001)" 
              style={{ borderRadius: '8px' }}
            />
          </div>
        </div>

        <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '20px', display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
          <Link to="/unilms/org/students" className="btn btn-outline" style={{ borderRadius: '10px', padding: '10px 20px', fontWeight: '600', textDecoration: 'none', color: 'var(--text-primary)' }}>
            Cancel
          </Link>
          <button 
            type="submit" 
            className="btn btn-primary" 
            style={{ 
              padding: '10px 28px', 
              borderRadius: '10px', 
              fontWeight: '700', 
              background: 'var(--c-brand)', 
              border: 'none', 
              boxShadow: '0 4px 14px rgba(124, 58, 237, 0.25)', 
              color: '#fff', 
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <i className="fa-solid fa-floppy-disk"></i> {editId ? 'Update Student Record' : 'Save Student Record'}
          </button>
        </div>
      </form>
    </section>
  );
};

export default OrgStudentsCreateEdit;