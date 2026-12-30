import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTenant } from '../../../context/TenantContext';
import { useAuth } from '../../../context/AuthContext';
import apiClient from '../../../services/api';import { notify } from '../../../utils/notify';


const OrgSystemsSettings = () => {
  const { currentTenant } = useTenant();
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate();

  // College profile & contact details: administrators and holders of "Update the college profile".
  const canEdit = hasPermission('sys_college_details');
  useEffect(() => {
    if (user && !canEdit) {
      navigate('/unilms/org/dashboard', { replace: true });
    }
  }, [user, canEdit, navigate]);

  const [formData, setFormData] = useState({
    name: currentTenant?.name || '',
    admin_email: '',
    org_phone: '',
    org_address: ''
  });

  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const contactRes = await apiClient.get('/tenants/settings/org_contact_details').catch(() => null);
        const contactData = contactRes?.data || contactRes;

        const res = await apiClient.get('/tenants/branding').catch(() => null);
        const b = res?.data || res;
        if (b || contactData) {
          setFormData(prev => ({
            ...prev,
            name: b?.name || currentTenant?.name || prev.name || '',
            admin_email: contactData?.admin_email || b?.adminEmail || b?.settings?.contact_email || '',
            org_phone: contactData?.org_phone || b?.settings?.phone || '',
            org_address: contactData?.org_address || b?.settings?.address || '',
          }));
        }
      } catch (err) {
        console.warn('Could not load tenant settings:', err);
      }
    };
    fetchSettings();
  }, [currentTenant]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (formData.org_phone && formData.org_phone.length !== 10) {
      notify('Contact Phone Number must be exactly 10 digits.', 'warning');
      return;
    }
    try {
      await apiClient.post('/tenants/settings/org_contact_details', {
        admin_email: formData.admin_email,
        org_phone: formData.org_phone,
        org_address: formData.org_address,
      });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err) {
      notify(err?.response?.data?.message || err?.message || 'Could not save the contact details.', 'error');
    }
  };

  return (
    <>
      <section className="view-section active">
        <div style={{ background: '#EEF2FF', border: '1px solid #C7D2FE', color: '#3730A3', padding: '10px 14px', borderRadius: '10px', marginBottom: '16px', fontSize: '13px', fontWeight: '600' }}>
          <i className="fa-solid fa-sliders me-2"></i>
          Attendance, condonation and marks rules are in{' '}
          <Link to="/unilms/org/administration/settings" style={{ color: '#4F46E5', fontWeight: '700', textDecoration: 'underline' }}>
            Administration &rarr; Campus Settings &amp; Academic Rules
          </Link>.
        </div>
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
                background: 'linear-gradient(135deg, #8B5CF6, #6D28D9)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '22px',
                boxShadow: '0 4px 14px rgba(109, 40, 217, 0.3)'
              }}
            >
              <i className="fa-solid fa-gear"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '20px', fontWeight: '800', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                System Profile &amp; Global Settings
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Core contact details, institutional identity &amp; campus communication channels
              </p>
            </div>
          </div>
        </div>

        {savedSuccess && (
          <div style={{ background: 'rgba(16, 185, 129, 0.12)', border: '1px solid #10b981', color: '#059669', padding: '12px 18px', borderRadius: '8px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '600', maxWidth: '640px' }}>
            <i className="fa-solid fa-circle-check"></i> Organization profile settings successfully saved and applied.
          </div>
        )}

        <div className="card" style={{ maxWidth: '640px', background: 'var(--card-bg, #ffffff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '24px' }}>
          <form onSubmit={handleSubmit}>
            <div className="form-group" style={{ marginBottom: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <label style={{ fontWeight: '600', fontSize: '13px', margin: 0 }}>
                  Organization Legal Name <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <span style={{ fontSize: '11px', color: '#6366f1', background: 'rgba(99, 102, 241, 0.08)', padding: '2px 8px', borderRadius: '4px', fontWeight: '600' }}>
                  <i className="fa-solid fa-lock me-1"></i> Managed by Super Admin
                </span>
              </div>
              <input 
                type="text" 
                value={formData.name} 
                disabled
                readOnly
                className="form-control" 
                style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border-color)', borderRadius: '8px', fontSize: '14px', background: 'var(--bg-subtle, #f8fafc)', color: 'var(--text-secondary, #64748b)', cursor: 'not-allowed' }} 
              />
              <small style={{ color: 'var(--text-muted, #94a3b8)', display: 'block', marginTop: '6px', fontSize: '12px' }}>
                The legal institution name is bound to your enterprise subscription license and can only be amended by the Platform Super Administrator.
              </small>
            </div>
            
            <div className="form-group" style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', fontSize: '13px' }}>
                Official Email Address <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input 
                type="email" 
                value={formData.admin_email} 
                onChange={(e) => setFormData({ ...formData, admin_email: e.target.value })} 
                placeholder="e.g. admin@campus.edu"
                className="form-control" 
                required 
                style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border-color)', borderRadius: '8px', fontSize: '14px' }} 
              />
              <small style={{ color: 'var(--text-muted)', display: 'block', marginTop: '6px', fontSize: '12px' }}>
                This is your institution's public contact email displayed on fee receipts, marks cards, and official emails.
              </small>
            </div>
            
            <div className="form-group" style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', fontSize: '13px' }}>
                Contact Phone Number
              </label>
              <input 
                type="tel" 
                inputMode="numeric"
                pattern="[0-9]{10}" 
                maxLength={10} 
                value={formData.org_phone} 
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                  setFormData(prev => ({ ...prev, org_phone: val }));
                }} 
                placeholder="e.g. 9876543210 (10 digits only)"
                className="form-control" 
                style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border-color)', borderRadius: '8px', fontSize: '14px' }} 
              />
            </div>
            
            <div className="form-group" style={{ marginBottom: '24px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', fontSize: '13px' }}>
                Campus Physical Address
              </label>
              <textarea 
                rows="4" 
                value={formData.org_address} 
                onChange={(e) => setFormData({ ...formData, org_address: e.target.value })} 
                placeholder="e.g. Knowledge City Campus, Tech Zone IV"
                className="form-control" 
                style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--border-color)', borderRadius: '8px', resize: 'vertical', fontSize: '14px' }}
              ></textarea>
            </div>
            
            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '16px', borderTop: '1px solid var(--border-color)' }}>
              <button 
                type="submit" 
                className="btn btn-primary"
                style={{ background: '#7C3AED', color: '#fff', border: 'none', padding: '10px 24px', borderRadius: '8px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
              >
                <i className="fa-solid fa-save"></i> Save Profile
              </button>
            </div>
          </form>
        </div>
      </section>
    </>
  );
};

export default OrgSystemsSettings;