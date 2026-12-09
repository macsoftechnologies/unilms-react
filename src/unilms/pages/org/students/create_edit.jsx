import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import studentsService from '../../../services/students.service';
import academicsService from '../../../services/academics.service';

const OrgStudentsCreateEdit = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const editId = searchParams.get('id');

  const [programsList, setProgramsList] = useState([]);
  const [cohortsList, setCohortsList] = useState([]);
  const [sectionsList, setSectionsList] = useState([]);
  const [loading, setLoading] = useState(true);

  const [formData, setFormData] = useState({
    roll_number: '',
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
    mother_name: '',
    blood_group: 'B+',
    aadhar_number: '',
    emergency_contact: '',
    address: '',
    city: '',
    state: '',
    pincode: ''
  });

  const [savedSuccess, setSavedSuccess] = useState(false);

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
            setFormData({
              roll_number: st.rollNumber || st.roll_number || '',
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
              mother_name: st.motherName || st.mother_name || '',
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
            roll_number: `26CSE${String(count).padStart(3, '0')}`,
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
    if (!formData.roll_number.trim() || !formData.first_name.trim()) return;

    if (formData.phone && !/^\d{10}$/.test(formData.phone)) {
      alert('Student Mobile Number must be exactly 10 digits.');
      return;
    }
    if (formData.parent_phone && !/^\d{10}$/.test(formData.parent_phone)) {
      alert('Parent / Guardian Phone must be exactly 10 digits.');
      return;
    }
    if (formData.emergency_contact && !/^\d{10}$/.test(formData.emergency_contact)) {
      alert('Emergency Contact must be exactly 10 digits.');
      return;
    }
    if (formData.aadhar_number && !/^\d{12}$/.test(formData.aadhar_number)) {
      alert('Aadhaar / National ID must be exactly 12 digits.');
      return;
    }
    if (formData.pincode && !/^\d{6}$/.test(formData.pincode)) {
      alert('Pincode / Postal Code must be exactly 6 digits.');
      return;
    }

    try {
      const payload = {
        rollNumber: formData.roll_number,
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
        motherName: formData.mother_name,
        bloodGroup: formData.blood_group,
        aadharNumber: formData.aadhar_number,
        emergencyContact: formData.emergency_contact,
        address: formData.address,
        city: formData.city,
        state: formData.state,
        pincode: formData.pincode
      };

      if (editId) {
        await studentsService.updateStudent(editId, payload);
      } else {
        await studentsService.createStudent(payload);
      }

      setSavedSuccess(true);
      setTimeout(() => {
        navigate('/unilms/org/students');
      }, 1200);
    } catch (err) {
      console.error('Save student error:', err);
      alert(err.response?.data?.message || err.message || 'Operation failed');
    }
  };

  return (
    <section className="view-section active">
      {savedSuccess && (
        <div style={{ background: '#10B981', color: '#fff', padding: '14px 20px', borderRadius: '10px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '700', boxShadow: '0 4px 14px rgba(16, 185, 129, 0.25)' }}>
          <i className="fa-solid fa-circle-check" style={{ fontSize: '18px' }}></i>
          Student master record saved successfully! Redirecting to directory...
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
              fontSize: '22px',
              boxShadow: '0 4px 14px rgba(37, 99, 235, 0.3)'
            }}
          >
            <i className="fa-solid fa-user-plus"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '20px', fontWeight: '800', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
              {editId ? 'Edit Student Record' : 'Register New Student (Full Form)'}
            </h2>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
              Enter comprehensive student master academic credentials, portal login, and biographical profile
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
        <h4 style={{ fontSize: '15px', fontWeight: '800', color: '#7c3aed', marginBottom: '20px', borderBottom: '2px solid rgba(124, 58, 237, 0.12)', paddingBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <i className="fa-solid fa-id-card"></i> 1. Academic & Identification Information
        </h4>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '18px', marginBottom: '28px' }}>
          <div className="form-group">
            <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Roll Number / Admission No. *</label>
            <input 
              type="text" 
              required
              value={formData.roll_number}
              onChange={(e) => setFormData({ ...formData, roll_number: e.target.value })}
              className="form-control" 
              placeholder="e.g. 23CSE004"
              style={{ fontWeight: '700', borderRadius: '8px' }} 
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
            {!isEditMode && formData.cohort_id && (() => {
              const ch = cohortsList.find(c => c.id === formData.cohort_id);
              return ch ? (
                <small style={{ color: '#475569', fontSize: '12px', marginTop: '4px', display: 'block' }}>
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
            <input
              type="date"
              value={formData.dob}
              onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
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
        <h4 style={{ fontSize: '15px', fontWeight: '800', color: '#7c3aed', marginBottom: '20px', borderBottom: '2px solid rgba(124, 58, 237, 0.12)', paddingBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <i className="fa-solid fa-lock"></i> 2. Portal Login & Contact Details
        </h4>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '18px', marginBottom: '28px' }}>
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
        <h4 style={{ fontSize: '15px', fontWeight: '800', color: '#7c3aed', marginBottom: '20px', borderBottom: '2px solid rgba(124, 58, 237, 0.12)', paddingBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <i className="fa-solid fa-users"></i> 3. Guardian & Biographical Information
        </h4>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '18px', marginBottom: '28px' }}>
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
              background: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)', 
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