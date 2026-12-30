import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTenant } from '../../../context/TenantContext';
import apiClient from '../../../services/api';
import { confirmDialog, notify } from '../../../utils/notify';

const OrgAdministrationCollegeDetails = () => {
  const navigate = useNavigate();
  const { currentTenant, updateCurrentTenant } = useTenant();
  const initialDetails = {
    name: currentTenant?.name || '',
    affiliation: '',
    aishe_code: '',
    naac_grade: '',
    contact_email: currentTenant?.contactEmail || '',
    contact_phone: currentTenant?.contactPhone || '',
    logo_url: currentTenant?.logoUrl || '',
    address: currentTenant?.address || '',
  };
  const [details, setDetails] = useState(initialDetails);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState(details);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    const fetchTenantDetails = async () => {
      setLoading(true);
      try {
        const [res, detailsRes] = await Promise.all([
          apiClient.get('/tenants/branding').catch(() => null),
          apiClient.get('/tenants/settings/org_college_details').catch(() => null)
        ]);
        const data = (res && res.data) ? res.data : res;
        const collegeSetting = (detailsRes && detailsRes.data) ? detailsRes.data : detailsRes;

        const live = {
          name: data?.name || currentTenant?.name || '',
          affiliation: collegeSetting?.affiliation || data?.affiliation || '',
          aishe_code: collegeSetting?.aishe_code || collegeSetting?.aisheCode || data?.aisheCode || '',
          naac_grade: collegeSetting?.naac_grade || collegeSetting?.naacGrade || data?.naacGrade || '',
          contact_email: collegeSetting?.contact_email || data?.contactEmail || data?.email || currentTenant?.contactEmail || '',
          contact_phone: collegeSetting?.contact_phone || data?.contactPhone || data?.phone || currentTenant?.contactPhone || '',
          logo_url: data?.logoUrl || collegeSetting?.logo_url || currentTenant?.logoUrl || '',
          address: collegeSetting?.address || data?.address || currentTenant?.address || ''
        };
        setDetails(live);
        setFormData(live);
      } catch (e) {
        console.warn('Could not load tenant details from server:', e);
      } finally {
        setLoading(false);
      }
    };
    fetchTenantDetails();
  }, [currentTenant]);

  const isDirty = useMemo(
    () => isEditing && JSON.stringify(formData) !== JSON.stringify(details),
    [isEditing, formData, details],
  );

  // Warn on tab close / browser refresh when there are unsaved edits
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  // Warn in-page before leaving via sidebar / header links when there are unsaved edits
  useEffect(() => {
    if (!isDirty) return;
    const onDocClick = async (e) => {
      const anchor = e.target?.closest?.('a[href]');
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#') || anchor.target === '_blank') return;
      e.preventDefault();
      e.stopPropagation();
      const ok = await confirmDialog({
        title: 'Unsaved Changes',
        message: 'You have unsaved changes on College Details. Discard changes and leave this page?',
        confirmText: 'Discard Changes',
        cancelText: 'Stay on Page',
        variant: 'warning',
      });
      if (ok) {
        setIsEditing(false);
        if (href.startsWith('http')) window.location.href = href;
        else navigate(href);
      }
    };
    document.addEventListener('click', onDocClick, true);
    return () => document.removeEventListener('click', onDocClick, true);
  }, [isDirty, navigate]);

  const handleEditClick = () => {
    setFormData(details);
    setIsEditing(true);
  };

  const handleCancel = async () => {
    if (isDirty) {
      const ok = await confirmDialog({
        title: 'Discard Unsaved Changes?',
        message: 'You have unsaved changes on College Details. Discard them?',
        confirmText: 'Discard',
        cancelText: 'Keep Editing',
        variant: 'warning',
      });
      if (!ok) return;
    }
    setIsEditing(false);
  };

  const handleLogoChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        showToast('File size exceeds the 2 MB limit. Please select an image file under 2 MB.', 'error');
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          // Optimize dimensions to max 512px to guarantee smooth saving through Nginx/backend
          const maxDim = 512;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const optimizedDataUrl = canvas.toDataURL(file.type || 'image/png', 0.92);
          setFormData(prev => ({ ...prev, logo_url: optimizedDataUrl }));
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (formData.contact_phone && formData.contact_phone.length !== 10) {
      showToast('Official Contact Phone must be exactly 10 digits.', 'error');
      return;
    }
    setLoading(true);
    try {
      const payload = {
        name: formData.name,
        affiliation: formData.affiliation,
        aishe_code: formData.aishe_code,
        naac_grade: formData.naac_grade,
        contact_email: formData.contact_email,
        contact_phone: formData.contact_phone,
        address: formData.address,
        logo_url: formData.logo_url
      };
      await apiClient.patch('/tenants/settings', payload);
      setDetails(formData);
      updateCurrentTenant({ name: formData.name, logoUrl: formData.logo_url });
      setIsEditing(false);
      showToast('College details saved.', 'success');
      notify('College details saved successfully.', 'success');
    } catch (err) {
      console.error('Error saving college details to database:', err);
      const msg = err.response?.data?.message || err.message || 'Server error occurred while saving details.';
      showToast('Failed to save college details: ' + msg, 'error');
      return;
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {toast && (
        <div style={{ position: 'fixed', top: '24px', right: '24px', zIndex: 10000, background: toast.type === 'error' ? '#EF4444' : '#10B981', color: '#fff', padding: '12px 20px', borderRadius: '10px', boxShadow: '0 10px 25px rgba(0,0,0,0.15)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', fontWeight: '600' }}>
          <i className={`fa-solid ${toast.type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check'}`}></i>
          <span>{toast.msg}</span>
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
              background: 'linear-gradient(135deg, #475569, #334155)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '22px',
              boxShadow: '0 4px 14px rgba(51, 65, 85, 0.3)'
            }}
          >
            <i className="fa-solid fa-building"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '20px', fontWeight: '800', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
              Institutional Profile &amp; Accreditation Details
            </h2>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
              Manage official institutional information, AICTE/UGC codes, logo, and contact channels
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <Link
            to="/unilms/org/administration"
            className="btn btn-outline"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', padding: '10px 18px', borderRadius: '10px', textDecoration: 'none', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)', color: 'var(--text-primary)', whiteSpace: 'nowrap' }}
          >
            <i className="fa-solid fa-sitemap" style={{ color: '#475569' }}></i>
            <span>Admin Setup</span>
          </Link>
          <Link
            to="/unilms/org/administration/lecture_halls"
            className="btn btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', padding: '10px 18px', borderRadius: '10px', background: 'linear-gradient(135deg, #475569 0%, #334155 100%)', color: '#fff', textDecoration: 'none', boxShadow: '0 4px 14px rgba(51, 65, 85, 0.25)', whiteSpace: 'nowrap' }}
          >
            <i className="fa-solid fa-chalkboard"></i>
            <span>Infrastructure</span>
          </Link>
        </div>
      </div>

      {/* 1. READ-ONLY VIEW MODE */}
      {!isEditing && (
        <div id="profileViewCard" className="card" style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', maxWidth: '900px', margin: '0 auto', padding: '28px', boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
          {/* Top Header Banner inside card */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '20px', borderBottom: '1px solid var(--border-color)', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              {details.logo_url ? (
                <img 
                  src={details.logo_url} 
                  alt="College Logo" 
                  style={{ maxHeight: '56px', maxWidth: '80px', objectFit: 'contain', borderRadius: '10px', border: '1px solid var(--border-color)', padding: '4px', background: 'linear-gradient(135deg, #cbd5e1 0%, #94a3b8 100%)' }} 
                />
              ) : (
                <div style={{ width: '52px', height: '52px', borderRadius: '12px', background: 'linear-gradient(135deg, #7C3AED 0%, #4C1D95 100%)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>
                  <i className="fa-solid fa-building-columns"></i>
                </div>
              )}
              <div>
                <h2 style={{ margin: '0 0 4px', fontSize: '20px', fontWeight: '800', color: 'var(--text-primary)' }}>
                  {details.name}
                </h2>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  {details.affiliation && (
                    <span className="badge" style={{ background: 'rgba(124, 58, 237, 0.12)', color: '#7C3AED', fontWeight: '700', fontSize: '12px', padding: '3px 8px', borderRadius: '6px' }}>
                      {details.affiliation}
                    </span>
                  )}
                  {details.naac_grade && (
                    <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#059669', fontWeight: '700', fontSize: '12px', padding: '3px 8px', borderRadius: '6px' }}>
                      {details.naac_grade}
                    </span>
                  )}
                  {!details.affiliation && !details.naac_grade && (
                    <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Awaiting affiliation &amp; accreditation setup</span>
                  )}
                </div>
              </div>
            </div>

            <button 
              type="button" 
              className="btn btn-primary" 
              onClick={handleEditClick} 
              style={{ background: 'linear-gradient(135deg, #7C3AED 0%, #4C1D95 100%)', color: '#ffffff', border: 'none', padding: '10px 18px', fontWeight: '700', borderRadius: '10px', display: 'inline-flex', alignItems: 'center', gap: '8px', boxShadow: '0 4px 14px rgba(124, 58, 237, 0.25)', cursor: 'pointer' }}
            >
              <i className="fa-solid fa-pen-to-square"></i> Edit Profile
            </button>
          </div>

          {/* Info Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', gap: '20px', marginBottom: '20px' }}>
            <div style={{ background: 'var(--bg-main, #f8fafc)', padding: '14px 16px', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '11.5px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                <i className="fa-solid fa-envelope" style={{ color: '#7C3AED', marginRight: '6px' }}></i> Official Contact Email
              </div>
              <strong style={{ fontSize: '14px', color: details.contact_email ? 'var(--text-primary)' : 'var(--text-secondary)', wordBreak: 'break-all' }}>
                {details.contact_email || 'Not Configured'}
              </strong>
            </div>

            <div style={{ background: 'var(--bg-main, #f8fafc)', padding: '14px 16px', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '11.5px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                <i className="fa-solid fa-phone" style={{ color: '#7C3AED', marginRight: '6px' }}></i> Official Contact Phone
              </div>
              <strong style={{ fontSize: '14px', color: details.contact_phone ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                {details.contact_phone || 'Not Configured'}
              </strong>
            </div>

            <div style={{ background: 'var(--bg-main, #f8fafc)', padding: '14px 16px', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '11.5px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                <i className="fa-solid fa-award" style={{ color: '#7C3AED', marginRight: '6px' }}></i> Approval Code / NAAC
              </div>
              <strong style={{ fontSize: '14px', color: details.naac_grade ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                {details.naac_grade || 'Not Configured'}
              </strong>
            </div>

            <div style={{ background: 'var(--bg-main, #f8fafc)', padding: '14px 16px', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '11.5px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                <i className="fa-solid fa-certificate" style={{ color: '#7C3AED', marginRight: '6px' }}></i> Affiliated University
              </div>
              <strong style={{ fontSize: '14px', color: details.affiliation ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                {details.affiliation || 'Not Configured'}
              </strong>
            </div>

            <div style={{ background: 'var(--bg-main, #f8fafc)', padding: '14px 16px', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '11.5px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                <i className="fa-solid fa-fingerprint" style={{ color: '#7C3AED', marginRight: '6px' }}></i> AISHE Code
              </div>
              <strong style={{ fontSize: '14px', color: details.aishe_code ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                {details.aishe_code || 'Not Configured'}
              </strong>
            </div>

            <div style={{ gridColumn: '1 / -1', background: 'var(--bg-main, #f8fafc)', padding: '14px 16px', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '11.5px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                <i className="fa-solid fa-location-dot" style={{ color: '#7C3AED', marginRight: '6px' }}></i> Campus Physical Address
              </div>
              <div style={{ fontSize: '13.5px', color: details.address ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: '600', lineHeight: '1.5' }}>
                {details.address || 'Not Configured'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. EDIT FORM MODE - Matching Image 1 Exactly */}
      {isEditing && (
        <div id="profileEditCard" className="card" style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', maxWidth: '900px', margin: '0 auto', padding: '28px', boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '16px', borderBottom: '1px solid var(--border-color)', marginBottom: '20px' }}>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '700', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-pen-to-square" style={{ color: '#7C3AED' }}></i> Edit College Details
            </h3>
            <button 
              type="button" 
              className="btn btn-outline" 
              onClick={handleCancel} 
              style={{ padding: '6px 14px', fontSize: '13px', fontWeight: '600', borderRadius: '8px', cursor: 'pointer' }}
            >
              Cancel
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
              {/* Row 1, Col 1: College Name */}
              <div className="form-group" style={{ margin: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
                    College / Institution Legal Name <span style={{ color: '#ef4444' }}>*</span>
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
                  placeholder="e.g. National Institute of Technology"
                  style={{ width: '100%', fontSize: '14px', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-subtle, #f8fafc)', color: 'var(--text-secondary, #64748b)', cursor: 'not-allowed' }}
                />
              </div>

              {/* Row 1, Col 2: Affiliated University */}
              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '6px', display: 'block' }}>
                  Affiliated University / Board
                </label>
                <input 
                  type="text" 
                  value={formData.affiliation} 
                  onChange={(e) => setFormData({ ...formData, affiliation: e.target.value })} 
                  className="form-control" 
                  placeholder="e.g. State Autonomous Technical University"
                  style={{ width: '100%', fontSize: '14px', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-color)' }}
                />
              </div>

              {/* Row 2, Col 1: NAAC Grade */}
              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '6px', display: 'block' }}>
                  NAAC Grade / AICTE Approval Code
                </label>
                <input 
                  type="text" 
                  value={formData.naac_grade} 
                  onChange={(e) => setFormData({ ...formData, naac_grade: e.target.value })} 
                  className="form-control" 
                  placeholder="e.g. A+ / 1-3512891"
                  style={{ width: '100%', fontSize: '14px', padding: '10px 14px', borderRadius: '8px', border: '1.5px solid #7C3AED', outline: 'none' }}
                />
              </div>

              {/* AISHE Code */}
              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '6px', display: 'block' }}>
                  AISHE Code
                </label>
                <input 
                  type="text" 
                  value={formData.aishe_code || ''} 
                  onChange={(e) => setFormData({ ...formData, aishe_code: e.target.value })} 
                  className="form-control" 
                  placeholder="e.g. C-12345"
                  style={{ width: '100%', fontSize: '14px', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-color)' }}
                />
              </div>

              {/* Row 2, Col 2: Official Contact Email */}
              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '6px', display: 'block' }}>
                  Official Contact Email <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input 
                  type="email" 
                  value={formData.contact_email} 
                  onChange={(e) => setFormData({ ...formData, contact_email: e.target.value })} 
                  className="form-control" 
                  required 
                  placeholder="e.g. principal@vapex.edu.in"
                  style={{ width: '100%', fontSize: '14px', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-color)' }}
                />
              </div>

              {/* Row 3, Col 1: Official Contact Phone */}
              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '6px', display: 'block' }}>
                  Official Contact Phone
                </label>
                <input 
                  type="tel" 
                  inputMode="numeric"
                  maxLength={10}
                  pattern="[0-9]{10}"
                  value={formData.contact_phone} 
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                    setFormData(prev => ({ ...prev, contact_phone: val }));
                  }} 
                  className="form-control" 
                  placeholder="e.g. 9876543210 (10 digits only)"
                  style={{ width: '100%', fontSize: '14px', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-color)' }}
                />
              </div>

              {/* Row 3, Col 2: College Logo / Crest (Choose File) */}
              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '6px', display: 'block' }}>
                  College Logo / Crest
                </label>
                <input 
                  type="file" 
                  id="college_logo" 
                  accept="image/png, image/jpeg, image/jpg, image/webp, image/svg+xml"
                  onChange={handleLogoChange}
                  className="form-control" 
                  style={{ 
                    width: '100%', 
                    fontSize: '13px', 
                    padding: '7px 12px', 
                    borderRadius: '8px', 
                    border: '1px solid var(--border-color)',
                    backgroundColor: '#ffffff'
                  }} 
                />
                <small style={{ display: 'block', marginTop: '4px', fontSize: '11px', color: 'var(--text-muted, #64748b)' }}>
                  Accepted: PNG, JPG, JPEG, SVG &bull; Max file size: 2 MB
                </small>
                {formData.logo_url && (
                  <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <img 
                      src={formData.logo_url} 
                      alt="Logo Preview" 
                      style={{ maxHeight: '38px', maxWidth: '60px', objectFit: 'contain', borderRadius: '6px', border: '1px solid var(--border-color)', padding: '2px', background: 'linear-gradient(135deg, #cbd5e1 0%, #94a3b8 100%)' }} 
                    />
                    <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Current Logo Uploaded</span>
                    <button 
                      type="button" 
                      onClick={() => setFormData({ ...formData, logo_url: '' })}
                      style={{ border: 'none', background: 'transparent', color: '#ef4444', fontSize: '11px', cursor: 'pointer', padding: 0 }}
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              {/* Row 4: Campus Physical Address (Span full width) */}
              <div className="form-group" style={{ margin: 0, gridColumn: 'span 2' }}>
                <label style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '6px', display: 'block' }}>
                  Campus Physical Address
                </label>
                <textarea 
                  rows="3" 
                  value={formData.address} 
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })} 
                  className="form-control" 
                  placeholder="Street Address, Campus City, State - PIN Code"
                  style={{ width: '100%', fontSize: '14px', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-color)', resize: 'vertical' }}
                ></textarea>
              </div>
            </div>

            {/* Bottom: Save Button matching Image 1 */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', paddingTop: '16px', borderTop: '1px solid var(--border-color)' }}>
              <button 
                type="button" 
                onClick={handleCancel} 
                className="btn btn-outline" 
                style={{ padding: '10px 20px', borderRadius: '8px', fontWeight: '600', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button 
                type="submit" 
                className="btn btn-primary" 
                style={{ 
                  background: '#7C3AED', 
                  color: '#ffffff', 
                  border: 'none', 
                  padding: '11px 26px', 
                  fontSize: '14px', 
                  fontWeight: '700', 
                  borderRadius: '10px', 
                  display: 'inline-flex', 
                  alignItems: 'center', 
                  gap: '8px', 
                  boxShadow: '0 4px 14px rgba(124, 58, 237, 0.25)',
                  cursor: 'pointer'
                }}
              >
                <i className="fa-solid fa-circle-check"></i> Save College Details
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};

export default OrgAdministrationCollegeDetails;