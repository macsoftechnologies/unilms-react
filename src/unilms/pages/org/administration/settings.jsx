import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import academicsService from '../../../services/academics.service';
import apiClient from '../../../services/api';
import { settingValue } from '../../../utils/settings';
import { notify } from '../../../utils/notify';

const OrgAdministrationSettings = () => {
  const [academicYears, setAcademicYears] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [savingRules, setSavingRules] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState('');
  const [rulesSavedMsg, setRulesSavedMsg] = useState('');
  const [saveError, setSaveError] = useState('');

  const [formData, setFormData] = useState({
    default_academic_year: '',
    timezone: 'Asia/Kolkata',
    sms_api_key: '',
    pg_api_key: '',
    attendance_grace_period_mins: '15',
    hall_ticket_auto_release: true
  });
  const [acadRules, setAcadRules] = useState({
    attendanceThresholdPct: 75,
    attendanceBasis: 'SUBJECT',
    condonationMinPct: 65,
    onDutyCapPct: 10,
    hallTicketOnShortage: 'BLOCK',
    attendanceEditWindowDays: 7,
    internalAssessment: { maxMarks: 30, weightage: 40 },
    assignment: { maxMarks: 20, weightage: 20, maxFileSizeMb: 10 },
  });

  useEffect(() => {
    const loadSettings = async () => {
      try {
        setLoading(true);
        const [yearsRes, settingsRes, acadRulesRes] = await Promise.all([
          academicsService.getAcademicYears().catch(() => ({ data: [] })),
          apiClient.get('/tenants/settings/org_general_settings').catch(() => null),
          apiClient.get('/tenants/settings/acad_rules').catch(() => null),
        ]);

        const years = Array.isArray(yearsRes?.data) ? yearsRes.data : (Array.isArray(yearsRes) ? yearsRes : []);
        setAcademicYears(years);

        const savedGeneral = settingValue(settingsRes);
        if (savedGeneral && typeof savedGeneral === 'object' && !Array.isArray(savedGeneral)) {
          setFormData((prev) => ({ ...prev, ...savedGeneral }));
        } else if (years.length > 0) {
          const activeYear = years.find((y) => y.status === 'Active' || y.isCurrent) || years[0];
          setFormData((prev) => ({ ...prev, default_academic_year: activeYear.name || activeYear.year || '' }));
        }
        const acadPayload = settingValue(acadRulesRes);
        if (acadPayload && typeof acadPayload === 'object') {
          setAcadRules((prev) => ({
            attendanceThresholdPct: Number(acadPayload.attendanceThresholdPct ?? prev.attendanceThresholdPct),
            attendanceBasis: acadPayload.attendanceBasis === 'OVERALL' ? 'OVERALL' : 'SUBJECT',
            condonationMinPct: Number(acadPayload.condonationMinPct ?? prev.condonationMinPct),
            onDutyCapPct: Number(acadPayload.onDutyCapPct ?? prev.onDutyCapPct),
            hallTicketOnShortage: acadPayload.hallTicketOnShortage === 'PROVISIONAL' ? 'PROVISIONAL' : 'BLOCK',
            attendanceEditWindowDays: Number(acadPayload.attendanceEditWindowDays ?? prev.attendanceEditWindowDays),
            internalAssessment: { ...prev.internalAssessment, ...(acadPayload.internalAssessment || {}) },
            assignment: { ...prev.assignment, ...(acadPayload.assignment || {}) },
          }));
        }
      } catch (err) {
        console.error('Failed to load administration settings', err);
      } finally {
        setLoading(false);
      }
    };

    loadSettings();
  }, []);

  const handleSaveGeneral = async (e) => {
    e.preventDefault();
    setSavingGeneral(true);
    setSaveError('');
    setSaveSuccess('');
    try {
      await apiClient.post('/tenants/settings/org_general_settings', { value: formData });
      setSaveSuccess('General administration settings saved.');
      setTimeout(() => setSaveSuccess(''), 3000);
    } catch (err) {
      setSaveError(err?.response?.data?.message || 'Failed to save general settings.');
    } finally {
      setSavingGeneral(false);
    }
  };

  const handleSaveAcademicRules = async (e) => {
    e.preventDefault();
    setSavingRules(true);
    setSaveError('');
    setSaveSuccess('');
    setRulesSavedMsg('');
    try {
      await apiClient.post('/tenants/settings/acad_rules', acadRules);
      setSaveSuccess('Academic rules saved.');
      setRulesSavedMsg('Academic rules saved.');
      notify('Academic rules saved.', 'success');
      setTimeout(() => { setSaveSuccess(''); setRulesSavedMsg(''); }, 3500);
    } catch (err) {
      setSaveError(err?.response?.data?.message || 'Failed to save academic rules.');
    } finally {
      setSavingRules(false);
    }
  };

  return (
    <>
      {/* Top Header Card */}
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
              background: 'linear-gradient(135deg, #6366F1, #4F46E5)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '22px',
              boxShadow: '0 4px 14px rgba(79, 70, 229, 0.3)'
            }}
          >
            <i className="fa-solid fa-gears"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '20px', fontWeight: '800', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
              Campus Administration &amp; General Settings
            </h2>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
              Institution configuration, timezone, default academic year &amp; system parameters
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <Link
            to="/unilms/org/administration/college_details"
            className="btn btn-primary"
            style={{
              background: 'linear-gradient(135deg, #6366F1 0%, #4F46E5 100%)',
              color: '#fff',
              border: 'none',
              padding: '10px 18px',
              borderRadius: '10px',
              fontWeight: '700',
              fontSize: '13px',
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 4px 14px rgba(79, 70, 229, 0.25)',
              whiteSpace: 'nowrap'
            }}
          >
            <i className="fa-solid fa-building"></i>
            <span>College Profile</span>
          </Link>
          <Link
            to="/unilms/org/administration"
            className="btn btn-outline"
            style={{
              background: 'var(--card-bg, #fff)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-color)',
              padding: '10px 18px',
              borderRadius: '10px',
              fontWeight: '700',
              fontSize: '13px',
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              whiteSpace: 'nowrap'
            }}
          >
            <i className="fa-solid fa-arrow-left" style={{ color: '#4F46E5' }}></i>
            <span>Admin Hub</span>
          </Link>
        </div>
      </div>

      <div className="content-body" style={{ padding: '10px 0' }}>
        <div
          className="card"
          style={{
            background: 'var(--bg-surface, #fff)',
            padding: '28px',
            borderRadius: '16px',
            maxWidth: '820px',
            margin: '0 auto',
            border: '1px solid var(--border-color)',
            boxShadow: '0 4px 20px rgba(0,0,0,0.04)'
          }}
        >
          {saveSuccess && (
            <div style={{ background: '#DCFCE7', border: '1px solid #86EFAC', color: '#166534', padding: '12px 16px', borderRadius: '10px', marginBottom: '20px', fontSize: '14px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-circle-check"></i>
              {saveSuccess}
            </div>
          )}

          {saveError && (
            <div style={{ background: '#FEE2E2', border: '1px solid #FCA5A5', color: '#991B1B', padding: '12px 16px', borderRadius: '10px', marginBottom: '20px', fontSize: '14px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-circle-exclamation"></i>
              {saveError}
            </div>
          )}

          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              <i className="fa-solid fa-circle-notch fa-spin fa-2x mb-3" style={{ color: '#4F46E5' }}></i>
              <p>Loading administrative configuration...</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '28px' }}>
              <form onSubmit={handleSaveGeneral}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                <div className="form-group">
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Default Academic Year *</label>
                  <select
                    className="form-control"
                    value={formData.default_academic_year}
                    onChange={(e) => setFormData({ ...formData, default_academic_year: e.target.value })}
                    required={academicYears.length > 0}
                  >
                    {academicYears.map((ay) => (
                      <option key={ay.id} value={ay.name || ay.year}>
                        {ay.name || ay.year} {ay.status ? `(${ay.status})` : ''}
                      </option>
                    ))}
                    {academicYears.length === 0 && (
                      <option value="">No Academic Years Configured</option>
                    )}
                  </select>
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Campus Timezone *</label>
                  <select
                    className="form-control"
                    value={formData.timezone}
                    onChange={(e) => setFormData({ ...formData, timezone: e.target.value })}
                    required
                  >
                    <option value="Asia/Kolkata">Asia/Kolkata (IST - UTC+05:30)</option>
                    <option value="Asia/Dubai">Asia/Dubai (GST - UTC+04:00)</option>
                    <option value="UTC">UTC (Coordinated Universal Time)</option>
                    <option value="America/New_York">America/New_York (EST)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Attendance Grace Period (Minutes)</label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    className="form-control"
                    value={formData.attendance_grace_period_mins}
                    onChange={(e) => setFormData({ ...formData, attendance_grace_period_mins: e.target.value })}
                  />
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>Permissible student late entry window before marked absent.</div>
                </div>

                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginTop: '12px' }}>
                    <input
                      type="checkbox"
                      checked={formData.hall_ticket_auto_release}
                      onChange={(e) => setFormData({ ...formData, hall_ticket_auto_release: e.target.checked })}
                      style={{ width: '18px', height: '18px' }}
                    />
                    <span style={{ fontSize: '13px', fontWeight: '600' }}>Auto-Release Hall Tickets on Fee Clearance</span>
                  </label>
                </div>

                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Institutional SMS Gateway API Key (Optional)</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. key_sms_live_9928340182"
                    value={formData.sms_api_key}
                    onChange={(e) => setFormData({ ...formData, sms_api_key: e.target.value })}
                  />
                </div>

                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Campus Payment Gateway Key (Razorpay / Stripe)</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. rzp_live_9843912085"
                    value={formData.pg_api_key}
                    onChange={(e) => setFormData({ ...formData, pg_api_key: e.target.value })}
                  />
                </div>
                </div>
                <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <Link to="/unilms/org/administration" className="btn btn-outline">Cancel</Link>
                  <button
                    type="submit"
                    disabled={savingGeneral}
                    className="btn btn-primary"
                    style={{
                      background: 'linear-gradient(135deg, #6366F1, #4F46E5)',
                      border: 'none',
                      padding: '10px 24px',
                      borderRadius: '8px',
                      color: 'white',
                      fontWeight: '700',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}
                  >
                    {savingGeneral ? 'Saving...' : 'Save General Settings'}
                  </button>
                </div>
              </form>

              <form onSubmit={handleSaveAcademicRules} style={{ paddingTop: '20px', borderTop: '1px solid var(--border-color)' }}>
                <h4 style={{ fontSize: '15px', fontWeight: 700, margin: '0 0 14px', color: 'var(--text-primary)' }}>
                  Academic Rules (Attendance Threshold &amp; Default Marks)
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>

                <div className="form-group">
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Minimum Attendance Threshold (%)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    className="form-control"
                    value={acadRules.attendanceThresholdPct}
                    onChange={(e) => setAcadRules((r) => ({ ...r, attendanceThresholdPct: Number(e.target.value) || 75 }))}
                  />
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Attendance Shortage Basis</label>
                  <select
                    className="form-control"
                    value={acadRules.attendanceBasis}
                    onChange={(e) => setAcadRules((r) => ({ ...r, attendanceBasis: e.target.value }))}
                  >
                    <option value="SUBJECT">Subject-wise (default)</option>
                    <option value="OVERALL">Overall aggregate</option>
                  </select>
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Condonation Minimum (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    className="form-control"
                    value={acadRules.condonationMinPct}
                    onChange={(e) => setAcadRules((r) => ({ ...r, condonationMinPct: Number(e.target.value) || 0 }))}
                  />
                  {Number(acadRules.condonationMinPct) >= Number(acadRules.attendanceThresholdPct) && (
                    <div style={{ color: '#DC2626', fontSize: '12px', fontWeight: '600', marginTop: '4px' }}>
                      Condonation minimum must be lower than the minimum attendance threshold.
                    </div>
                  )}
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>On-Duty (OD) Cap per Subject (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    className="form-control"
                    value={acadRules.onDutyCapPct}
                    onChange={(e) => setAcadRules((r) => ({ ...r, onDutyCapPct: Number(e.target.value) || 0 }))}
                  />
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Hall Ticket on Attendance Shortage</label>
                  <select
                    className="form-control"
                    value={acadRules.hallTicketOnShortage}
                    onChange={(e) => setAcadRules((r) => ({ ...r, hallTicketOnShortage: e.target.value }))}
                  >
                    <option value="BLOCK">Block hall ticket</option>
                    <option value="PROVISIONAL">Issue marked Provisional</option>
                  </select>
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Attendance Back-date / Edit Window (Days)</label>
                  <input
                    type="number"
                    min="0"
                    max="365"
                    className="form-control"
                    value={acadRules.attendanceEditWindowDays}
                    onChange={(e) => setAcadRules((r) => ({ ...r, attendanceEditWindowDays: Number(e.target.value) || 0 }))}
                  />
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Internal Assessment Default Max Marks</label>
                  <input
                    type="number"
                    min="1"
                    max="1000"
                    className="form-control"
                    value={acadRules.internalAssessment.maxMarks}
                    onChange={(e) => setAcadRules((r) => ({ ...r, internalAssessment: { ...r.internalAssessment, maxMarks: Number(e.target.value) || 30 } }))}
                  />
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Internal Assessment Weightage (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    className="form-control"
                    value={acadRules.internalAssessment.weightage}
                    onChange={(e) => setAcadRules((r) => ({ ...r, internalAssessment: { ...r.internalAssessment, weightage: Number(e.target.value) || 0 } }))}
                  />
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Assignment Default Max Marks</label>
                  <input
                    type="number"
                    min="1"
                    max="1000"
                    className="form-control"
                    value={acadRules.assignment.maxMarks}
                    onChange={(e) => setAcadRules((r) => ({ ...r, assignment: { ...r.assignment, maxMarks: Number(e.target.value) || 20 } }))}
                  />
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Assignment Weightage (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    className="form-control"
                    value={acadRules.assignment.weightage}
                    onChange={(e) => setAcadRules((r) => ({ ...r, assignment: { ...r.assignment, weightage: Number(e.target.value) || 0 } }))}
                  />
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'block', marginBottom: '6px' }}>Assignment Max Upload Size (MB)</label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    className="form-control"
                    value={acadRules.assignment.maxFileSizeMb}
                    onChange={(e) => setAcadRules((r) => ({ ...r, assignment: { ...r.assignment, maxFileSizeMb: Number(e.target.value) || 10 } }))}
                  />
                </div>
              </div>

              <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                {rulesSavedMsg && (
                  <span style={{ fontSize: '13px', fontWeight: '700', color: '#059669', background: '#ECFDF5', border: '1px solid #A7F3D0', padding: '6px 12px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <i className="fa-solid fa-circle-check"></i> {rulesSavedMsg}
                  </span>
                )}
                <button
                  type="submit"
                  disabled={savingRules || Number(acadRules.condonationMinPct) >= Number(acadRules.attendanceThresholdPct)}
                  className="btn btn-primary"
                  style={{
                    background: 'linear-gradient(135deg, #059669, #047857)',
                    border: 'none',
                    padding: '10px 24px',
                    borderRadius: '8px',
                    color: 'white',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                >
                  {savingRules ? 'Saving...' : 'Save Academic Rules'}
                </button>
              </div>
            </form>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default OrgAdministrationSettings;
