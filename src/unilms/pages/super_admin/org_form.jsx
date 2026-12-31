import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import superAdminService, { PAYMENT_METHODS, DEFAULT_PAYMENT_METHOD } from '../../services/superAdmin.service';
import { LMS_FEATURE_CATALOG, cleanLmsFeaturesPayload } from '../../utils/lmsFeatures';
import { IndianDateInput } from '../../components';
import { formatDate } from '../../utils/date';

const SuperAdminOrgForm = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const editId = searchParams.get('id');
    const isEdit = Boolean(editId);

    const [plans, setPlans] = useState([]);
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [domain, setDomain] = useState('');
    const [adminEmail, setAdminEmail] = useState('');
    // F01-07 / F01-10: admin name, address and subscription dates.
    const [adminName, setAdminName] = useState('');
    const [address, setAddress] = useState('');
    const [subStart, setSubStart] = useState('');
    const [subEnd, setSubEnd] = useState('');
    const [adminPassword, setAdminPassword] = useState('');
    const [showAdminPassword, setShowAdminPassword] = useState(false);
    const [successModal, setSuccessModal] = useState(null);
    const [cmsEnabled, setCmsEnabled] = useState(true);
    const [lmsEnabled, setLmsEnabled] = useState(true);
    const [lmsFeaturesCatalog, setLmsFeaturesCatalog] = useState(LMS_FEATURE_CATALOG);
    const [lmsFeatures, setLmsFeatures] = useState({});
    const [selectedPlanId, setSelectedPlanId] = useState(null);
    const [confirmPayment, setConfirmPayment] = useState(true);
    const [paymentMethod, setPaymentMethod] = useState(DEFAULT_PAYMENT_METHOD);
    const [logoFile, setLogoFile] = useState(null);
    const [logoPreview, setLogoPreview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [initialLoading, setInitialLoading] = useState(isEdit);
    const [error, setError] = useState(null);
    // Offered degrees: which catalogue degrees this college may run (the college adds its own departments and branches).
    const [degreeCatalog, setDegreeCatalog] = useState([]);
    const [offerMode, setOfferMode] = useState('SELECTED');
    const [offerCodes, setOfferCodes] = useState([]);
    const [allowOther, setAllowOther] = useState(false);
    const [usedDegrees, setUsedDegrees] = useState({});

    const todayIST = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const computePlanEndDate = (startStr, plan) => {
        if (!plan) return '';
        const months = Number(plan.duration_months || plan.durationMonths || 1);
        const base = startStr ? new Date(`${startStr}T00:00:00`) : new Date(`${todayIST()}T00:00:00`);
        if (Number.isNaN(base.getTime())) return '';
        const end = new Date(base);
        end.setMonth(end.getMonth() + (months > 0 ? months : 1));
        const y = end.getFullYear();
        const m = String(end.getMonth() + 1).padStart(2, '0');
        const d = String(end.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    };

    useEffect(() => {
        superAdminService.getPlans().then(res => {
            if (Array.isArray(res) && res.length > 0) {
                setPlans(res);
                // New organization: pre-select the first real plan and auto-fill subscription dates
                setSelectedPlanId(prev => prev ?? res[0].id);
                if (!editId) {
                    const start = todayIST();
                    setSubStart(prev => prev || start);
                    setSubEnd(prev => prev || computePlanEndDate(start, res[0]));
                }
            }
        }).catch(err => console.warn('Could not load plans from backend:', err));
        superAdminService.getLmsFeaturesCatalog().then(res => {
            if (Array.isArray(res) && res.length > 0) setLmsFeaturesCatalog(res);
        }).catch(() => {});
        if (!editId) {
            superAdminService.getDegreeCatalog().then(res => {
                setDegreeCatalog((Array.isArray(res?.catalog) ? res.catalog : []).filter(d => d.active !== false));
            }).catch(() => {});
        }
    }, [editId]);

    useEffect(() => {
        if (editId) {
            setInitialLoading(true);
            superAdminService.getOrganizationById(editId)
                .then(org => {
                    if (org) {
                        setName(org.name || '');
                        setCode(org.code || '');
                        setDomain(org.domain || '');
                        setAdminEmail(org.adminEmail || '');
                        setAdminName(org.adminName || '');
                        setAddress(org.address || '');
                        setSubStart(org.subscriptionStartDate ? new Date(org.subscriptionStartDate).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : '');
                        setSubEnd(org.subscriptionEndDate ? new Date(org.subscriptionEndDate).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : '');
                        setSelectedPlanId(org.planId ?? null);
                        setCmsEnabled(org.cmsEnabled ?? true);
                        setLmsEnabled(org.lmsEnabled ?? true);
                        setLmsFeatures(org.lmsFeatures && typeof org.lmsFeatures === 'object' ? org.lmsFeatures : {});
                        setLogoPreview(org.logoUrl || null);
                        setAdminPassword(''); // Leave blank unless updating
                    }
                })
                .then(() => superAdminService.getOfferedDegrees(editId))
                .then(offer => {
                    if (!offer) return;
                    setDegreeCatalog((offer.catalog || []).filter(d => d.active !== false || (offer.usedByPrograms || {})[d.code]));
                    setOfferMode(offer.mode === 'SELECTED' ? 'SELECTED' : 'ALL');
                    setOfferCodes(Array.isArray(offer.codes) ? offer.codes : []);
                    setAllowOther(offer.allowOther !== false);
                    setUsedDegrees(offer.usedByPrograms || {});
                })
                .catch(err => {
                    console.error('Failed to load org for edit:', err);
                    setError('Could not load the organisation details.');
                })
                .finally(() => setInitialLoading(false));
        }
    }, [editId]);

    const handleLogoChange = (e) => {
        const file = e.target.files?.[0];
        if (file) {
            setLogoFile(file);
            const reader = new FileReader();
            reader.onloadend = () => {
                setLogoPreview(reader.result);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleRemoveLogo = () => {
        setLogoFile(null);
        setLogoPreview(null);
    };

    const selectedPlan = plans.find(p => p.id === selectedPlanId) || plans[0] || { name: 'No plan', price: 0, durationMonths: 0 };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        if (!selectedPlanId) {
            setError('Please create a subscription plan first (Super Admin → Plans), then select it here.');
            return;
        }
        if (offerMode === 'SELECTED' && offerCodes.length === 0 && !allowOther) {
            setError('Choose at least one offered degree (section 4), or select "All degrees".');
            return;
        }
        if (isEdit && adminPassword.trim() && adminPassword.trim().length < 8) {
            setError('The new admin password must be at least 8 characters, or leave it blank.');
            return;
        }
        if (!isEdit && (!adminPassword || adminPassword.trim().length < 8)) {
            setError('Please enter a temporary admin password of at least 8 characters (or click Generate).');
            return;
        }
        if (subStart && subEnd && subEnd <= subStart) {
            setError('Subscription end date must be after the start date.');
            return;
        }
        setLoading(true);

        try {
            if (isEdit) {
                await superAdminService.updateOrganization(editId, {
                    name,
                    domain: domain || `${code.toLowerCase()}.unilms.in`,
                    adminEmail,
                    adminName: adminName.trim() || null,
                    address: address.trim() || null,
                    subscriptionStartDate: subStart || null,
                    subscriptionEndDate: subEnd || undefined,
                    planId: selectedPlanId,
                    cms_enabled: cmsEnabled,
                    lms_enabled: lmsEnabled,
                    obe_enabled: cmsEnabled,
                    lms_features: cleanLmsFeaturesPayload(lmsFeatures),
                    logoUrl: logoPreview || null,
                    adminPassword: adminPassword.trim() || undefined,
                });
                await superAdminService.saveOfferedDegrees(editId, { mode: offerMode, codes: offerCodes, allowOther });
                setSuccessModal({
                    title: 'Organization Updated',
                    message: `Organization "${name}" has been updated successfully.`,
                    code: code.toUpperCase(),
                    adminEmail,
                });
            } else {
                const created = await superAdminService.createOrganization({
                    name,
                    code,
                    domain: domain || `${code.toLowerCase()}.unilms.in`,
                    adminEmail,
                    adminName: adminName.trim() || null,
                    address: address.trim() || null,
                    subscriptionStartDate: subStart || undefined,
                    subscriptionEndDate: subEnd || undefined,
                    adminPassword: adminPassword.trim(),
                    planId: selectedPlanId,
                    cms_enabled: cmsEnabled,
                    lms_enabled: lmsEnabled,
                    obe_enabled: cmsEnabled,
                    lms_features: cleanLmsFeaturesPayload(lmsFeatures),
                    confirmPayment,
                    paymentMethod,
                    logoUrl: logoPreview || null,
                });
                const newId = created?.id || created?.tenant?.id || created?.data?.id;
                if (newId) {
                    try {
                        await superAdminService.saveOfferedDegrees(newId, { mode: offerMode, codes: offerCodes, allowOther });
                    } catch (offerErr) {
                        setError('College created, but the offered degrees were not saved: ' + (offerErr.response?.data?.message || offerErr.message) + ' Open Edit to set them.');
                    }
                }
                setSuccessModal({
                    title: 'Organization Provisioned',
                    message: `Organization "${name}" (${code.toUpperCase()}) was provisioned under the ${selectedPlan.name} plan.`,
                    code: code.toUpperCase(),
                    adminEmail,
                    temporaryPassword: adminPassword.trim(),
                });
            }
        } catch (err) {
            setError(err.response?.data?.message || err.message || 'Failed to save organization');
        } finally {
            setLoading(false);
        }
    };

    return (
        <>
            <section className="view-section active" style={{ padding: 'clamp(12px, 3vw, 24px) clamp(10px, 2.5vw, 20px)' }}>
                {/* Top Header Card matching Reference UI (Image 1) */}
                <div
                    style={{
                        background: 'var(--bg-card, #ffffff)',
                        border: '1px solid var(--border-color, var(--c-border))',
                        borderRadius: '16px',
                        padding: 'clamp(14px, 2.5vw, 20px) clamp(16px, 3vw, 24px)',
                        marginBottom: '22px',
                        boxShadow: 'var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.04))',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '16px'
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                        <div
                            style={{
                                width: '46px',
                                height: '46px',
                                minWidth: '46px',
                                borderRadius: '12px',
                                background: 'var(--c-brand)',
                                color: '#ffffff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '18px',
                                boxShadow: '0 4px 14px rgba(124, 58, 237, 0.3)'
                            }}
                        >
                            <i className={isEdit ? "fa-solid fa-pen" : "fa-solid fa-plus"}></i>
                        </div>
                        <div>
                            <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-main, #1e293b)', letterSpacing: '-0.3px' }}>
                                {isEdit ? 'Edit Organization' : 'Create New Organization'}
                            </h2>
                            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted, #64748b)' }}>
                                {isEdit ? `Update profile, licensed modules, and subscription for ${name || code}.` : 'Provision a new institutional campus, setup administrator credentials, and configure module licenses.'}
                            </p>
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <Link to="/unilms/superadmin/organizations" className="btn btn-outline" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <i className="fa-solid fa-arrow-left"></i> Back to Organizations
                        </Link>
                    </div>
                </div>

                {error && (
                    <div style={{
                        background: 'rgba(239, 68, 68, 0.1)',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                        borderRadius: '12px',
                        padding: '14px 18px',
                        marginBottom: '20px',
                        color: 'var(--c-danger-fg)',
                        fontSize: '13.5px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px'
                    }}>
                        <i className="fa-solid fa-circle-exclamation" style={{ fontSize: '18px' }}></i>
                        <div>
                            <strong>Provisioning Failed: </strong>
                            <span>{error}</span>
                        </div>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="org-form-container" id="org_form">
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
                        gap: '16px',
                        alignItems: 'start'
                    }}>
                        {/* Main Details Column */}
                        <div>
                            {/* 1. Institutional Details Card */}
                            <div className="card" style={{
                                background: 'var(--bg-card, #ffffff)',
                                padding: 'clamp(16px, 3vw, 24px)',
                                borderRadius: '16px',
                                marginBottom: '16px',
                                border: '1px solid var(--border-color, var(--c-border))',
                                boxShadow: 'var(--shadow-sm)'
                            }}>
                                <h3 style={{ marginTop: 0, color: 'var(--text-main, #1e293b)', fontSize: '15px', fontWeight: '700' }}>
                                    1. Institutional Details
                                </h3>
                                <hr style={{ border: 0, borderTop: '1px solid var(--border-color, var(--c-border))', marginBottom: '20px' }} />
                                
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '16px', marginBottom: '16px' }}>
                                    <div className="form-group">
                                        <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', fontSize: '13px', color: 'var(--text-main, #1e293b)' }}>
                                            Organization Name *
                                        </label>
                                        <input 
                                            type="text" 
                                            name="name" 
                                            id="org_name_input" 
                                            className="form-control" 
                                            required 
                                            style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '8px', fontSize: '13.5px', background: 'var(--surface, #ffffff)', color: 'var(--text-main, #1e293b)' }} 
                                            value={name} 
                                            onChange={(e) => setName(e.target.value)}
                                            placeholder="e.g. National Institute of Technology & Science" 
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', fontSize: '13px', color: 'var(--text-main, #1e293b)' }}>
                                            Institution Code / Prefix *
                                        </label>
                                        <input 
                                            type="text" 
                                            name="code" 
                                            id="org_code_input" 
                                            className="form-control" 
                                            required 
                                            disabled={isEdit}
                                            style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '8px', fontWeight: '700', textTransform: 'uppercase', fontSize: '13.5px', background: isEdit ? 'rgba(0,0,0,0.05)' : 'var(--surface, #ffffff)', color: 'var(--text-main, #1e293b)', cursor: isEdit ? 'not-allowed' : 'text' }} 
                                            value={code} 
                                            onChange={(e) => setCode(e.target.value.toUpperCase())}
                                            placeholder="e.g. AIT" 
                                        />
                                    </div>
                                </div>

                                <div className="form-group" style={{ marginBottom: '16px' }}>
                                    <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', fontSize: '13px', color: 'var(--text-main, #1e293b)' }}>
                                        Primary Admin Email *
                                    </label>
                                    <input 
                                        type="email" 
                                        name="admin_email" 
                                        className="form-control" 
                                        required 
                                        style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '8px', fontSize: '13.5px', background: 'var(--surface, #ffffff)', color: 'var(--text-main, #1e293b)' }} 
                                        value={adminEmail} 
                                        onChange={(e) => setAdminEmail(e.target.value)}
                                        placeholder="admin@campus.edu" 
                                    />
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '14px', marginBottom: '16px' }}>
                                    <div className="form-group" style={{ margin: 0 }}>
                                        <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', fontSize: '13px', color: 'var(--text-main, #1e293b)' }}>Admin Name</label>
                                        <input type="text" name="admin_name" className="form-control" style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '8px', fontSize: '13.5px', background: 'var(--surface, #ffffff)', color: 'var(--text-main, #1e293b)' }} value={adminName} onChange={(e) => setAdminName(e.target.value)} placeholder="e.g. Dr. R. Kumar (Registrar)" />
                                    </div>
                                    {/* Hidden for now: UniLMS web address / custom subdomain not used yet.
                                    <div className="form-group" style={{ margin: 0 }}>
                                        <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', fontSize: '13px', color: 'var(--text-main, #1e293b)' }}>UniLMS web address <span style={{ fontWeight: 400, color: 'var(--c-text-muted)' }}>(optional)</span></label>
                                        <input type="text" name="domain" className="form-control" style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '8px', fontSize: '13.5px', background: 'var(--surface, #ffffff)', color: 'var(--text-main, #1e293b)' }} value={domain} onChange={(e) => setDomain(e.target.value.trim().toLowerCase())} placeholder={code ? `${code.toLowerCase()}.unilms.in` : 'college.unilms.in'} />
                                        <div style={{ fontSize: '11.5px', color: 'var(--c-text-muted)', marginTop: '5px' }}>The address this college opens UniLMS on, not its own website. Leave blank to use the college code (e.g. {code ? `${code.toLowerCase()}.unilms.in` : 'abc.unilms.in'}).</div>
                                    </div>
                                    */}
                                </div>

                                <div className="form-group" style={{ marginBottom: '16px' }}>
                                    <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', fontSize: '13px', color: 'var(--text-main, #1e293b)' }}>Address</label>
                                    <textarea name="address" className="form-control" rows="2" style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '8px', fontSize: '13.5px', background: 'var(--surface, #ffffff)', color: 'var(--text-main, #1e293b)' }} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, city, district, state, PIN" />
                                </div>
                                
                                <div className="form-group" style={{ marginBottom: '18px' }}>
                                    <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', fontSize: '13px', color: 'var(--text-main, #1e293b)' }}>
                                        {isEdit ? 'Update Admin Password (Optional)' : 'Temporary Password *'}
                                    </label>
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                        <div style={{ position: 'relative', flex: 1 }}>
                                            <input 
                                                type={showAdminPassword ? 'text' : 'password'} 
                                                name="admin_password" 
                                                autoComplete="new-password"
                                                className="form-control" 
                                                required={!isEdit}
                                                style={{ width: '100%', padding: '10px 38px 10px 12px', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '8px', fontSize: '13.5px', background: 'var(--surface, #ffffff)', color: 'var(--text-main, #1e293b)', boxSizing: 'border-box' }} 
                                                value={adminPassword} 
                                                onChange={(e) => setAdminPassword(e.target.value)}
                                                placeholder={isEdit ? 'Leave blank to retain current password' : 'Enter min 8 chars or click Generate'} 
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowAdminPassword((v) => !v)}
                                                title={showAdminPassword ? 'Hide password' : 'Show password'}
                                                style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--c-text-muted)', cursor: 'pointer', padding: '4px' }}
                                            >
                                                <i className={`fa-solid ${showAdminPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                                            </button>
                                        </div>
                                        {!isEdit && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#';
                                                    let pwd = '';
                                                    for (let i = 0; i < 10; i++) pwd += chars[Math.floor(Math.random() * chars.length)];
                                                    // Always include a letter and a number (server password rule).
                                                    pwd += 'abcdefghijkmnopqrstuvwxyz'[Math.floor(Math.random() * 25)] + '23456789'[Math.floor(Math.random() * 8)];
                                                    setAdminPassword(pwd);
                                                    setShowAdminPassword(true);
                                                }}
                                                className="btn btn-outline"
                                                style={{ whiteSpace: 'nowrap', padding: '10px 14px', borderRadius: '8px', fontSize: '13px', fontWeight: '600' }}
                                            >
                                                <i className="fa-solid fa-wand-magic-sparkles me-1"></i> Generate
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Institution Logo / Emblem Upload Option */}
                                <div className="form-group" style={{ marginBottom: '8px' }}>
                                    <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', fontSize: '13px', color: 'var(--text-main, #1e293b)' }}>
                                        Institution Logo / Emblem
                                    </label>
                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '16px',
                                        padding: '16px',
                                        border: '2px dashed var(--border-color, var(--c-border))',
                                        borderRadius: '12px',
                                        background: 'var(--surface-hover, rgba(0, 0, 0, 0.01))',
                                        flexWrap: 'wrap'
                                    }}>
                                        {logoPreview ? (
                                            <div style={{ position: 'relative', width: '64px', height: '64px', borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--border-color, var(--c-border))', background: 'var(--c-surface)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                <img src={logoPreview} alt="Logo preview" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                                            </div>
                                        ) : (
                                            <div style={{ width: '64px', height: '64px', borderRadius: '12px', background: 'rgba(99, 102, 241, 0.08)', border: '1px solid rgba(99, 102, 241, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary, #6366f1)', fontSize: '20px' }}>
                                                <i className="fa-solid fa-building-columns"></i>
                                            </div>
                                        )}
                                        <div style={{ flex: 1, minWidth: '180px' }}>
                                            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '6px' }}>
                                                <label 
                                                    htmlFor="org_logo_upload"
                                                    style={{
                                                        padding: '7px 14px',
                                                        background: 'var(--primary, #6366f1)',
                                                        color: '#ffffff',
                                                        borderRadius: '8px',
                                                        fontSize: '13px',
                                                        fontWeight: '600',
                                                        cursor: 'pointer',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '6px',
                                                        margin: 0
                                                    }}
                                                >
                                                    <i className="fa-solid fa-cloud-arrow-up"></i>
                                                    {logoPreview ? 'Change Image' : 'Upload Image'}
                                                </label>
                                                <input 
                                                    type="file" 
                                                    id="org_logo_upload" 
                                                    accept="image/png, image/jpeg, image/jpg, image/svg+xml, image/webp" 
                                                    style={{ display: 'none' }} 
                                                    onChange={handleLogoChange}
                                                />
                                                {logoPreview && (
                                                    <button
                                                        type="button"
                                                        onClick={handleRemoveLogo}
                                                        style={{
                                                            padding: '7px 12px',
                                                            background: 'var(--c-danger-bg)',
                                                            color: 'var(--c-danger-fg)',
                                                            border: '1px solid #FECACA',
                                                            borderRadius: '8px',
                                                            fontSize: '12.5px',
                                                            fontWeight: '600',
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '4px'
                                                        }}
                                                    >
                                                        <i className="fa-solid fa-trash-can"></i> Remove
                                                    </button>
                                                )}
                                            </div>
                                            <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>
                                                PNG, JPG, SVG, or WebP (Max 2MB). Recommended square aspect ratio.
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            
                            {/* 2. Module Access Card */}
                            <div className="card" style={{
                                background: 'var(--bg-card, #ffffff)',
                                padding: 'clamp(16px, 3vw, 24px)',
                                borderRadius: '16px',
                                marginBottom: '16px',
                                border: '1px solid var(--border-color, var(--c-border))',
                                boxShadow: 'var(--shadow-sm)'
                            }}>
                                <h3 style={{ marginTop: 0, color: 'var(--text-main, #1e293b)', fontSize: '15px', fontWeight: '700' }}>
                                    2. Licensed Modules
                                </h3>
                                <hr style={{ border: 0, borderTop: '1px solid var(--border-color, var(--c-border))', marginBottom: '20px' }} />
                                
                                <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
                                        <input 
                                            type="checkbox" 
                                            name="cms_enabled" 
                                            id="cms_enabled_checkbox" 
                                            checked={cmsEnabled}
                                            onChange={(e) => setCmsEnabled(e.target.checked)}
                                            style={{ width: '18px', height: '18px', accentColor: 'var(--primary, #6366f1)', cursor: 'pointer' }} 
                                        />
                                        <span style={{ fontWeight: '600', fontSize: '13.5px', color: 'var(--text-main, #1e293b)' }}>CMS Module: Core Base</span>
                                    </label>
                                    
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
                                        <input 
                                            type="checkbox" 
                                            name="lms_enabled" 
                                            id="lms_enabled_checkbox" 
                                            checked={lmsEnabled}
                                            onChange={(e) => setLmsEnabled(e.target.checked)}
                                            style={{ width: '18px', height: '18px', accentColor: 'var(--primary, #6366f1)', cursor: 'pointer' }} 
                                        />
                                        <span style={{ fontWeight: '600', fontSize: '13.5px', color: 'var(--text-main, #1e293b)' }}>Enable LMS &amp; Classroom Engine</span>
                                    </label>
                                </div>

                                <div style={{ marginTop: '14px', padding: '14px', borderRadius: '12px', background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', opacity: lmsEnabled ? 1 : 0.55 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                                        <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-text)' }}>LMS Feature Switches</span>
                                        <div style={{ display: 'flex', gap: '10px', fontSize: '12px' }}>
                                            <button type="button" disabled={!lmsEnabled} onClick={() => setLmsFeatures({})} style={{ background: 'none', border: 'none', color: 'var(--c-brand)', fontWeight: '600', cursor: lmsEnabled ? 'pointer' : 'not-allowed', padding: 0 }}>Select all</button>
                                            <button type="button" disabled={!lmsEnabled} onClick={() => {
                                                const allOff = {};
                                                lmsFeaturesCatalog.forEach(f => { allOff[f.key] = false; });
                                                setLmsFeatures(allOff);
                                            }} style={{ background: 'none', border: 'none', color: 'var(--c-text-muted)', fontWeight: '600', cursor: lmsEnabled ? 'pointer' : 'not-allowed', padding: 0 }}>None</button>
                                        </div>
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                                        {lmsFeaturesCatalog.map((f) => {
                                            const checked = lmsFeatures[f.key] !== false;
                                            return (
                                                <label key={f.key} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '8px 10px', borderRadius: '8px', background: 'var(--c-surface)', border: '1px solid var(--c-border)', cursor: lmsEnabled ? 'pointer' : 'not-allowed' }}>
                                                    <input
                                                        type="checkbox"
                                                        disabled={!lmsEnabled}
                                                        checked={checked}
                                                        onChange={(e) => {
                                                            const next = { ...lmsFeatures };
                                                            if (e.target.checked) delete next[f.key];
                                                            else next[f.key] = false;
                                                            setLmsFeatures(next);
                                                        }}
                                                        style={{ marginTop: '2px', accentColor: '#6366f1' }}
                                                    />
                                                    <div>
                                                        <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text-strong)' }}>{f.label}</div>
                                                        <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{f.description}</div>
                                                    </div>
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                            
                            {/* 3. Assign Plan Card */}
                            <div className="card" style={{
                                background: 'var(--bg-card, #ffffff)',
                                padding: 'clamp(16px, 3vw, 24px)',
                                borderRadius: '16px',
                                border: '1px solid var(--border-color, var(--c-border))',
                                boxShadow: 'var(--shadow-sm)'
                            }}>
                                <h3 style={{ marginTop: 0, color: 'var(--text-main, #1e293b)', fontSize: '15px', fontWeight: '700' }}>
                                    3. Subscription Plan Package
                                </h3>
                                <hr style={{ border: 0, borderTop: '1px solid var(--border-color, var(--c-border))', marginBottom: '20px' }} />
                                
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: '14px' }}>
                                    {(plans || []).map(plan => (
                                        <div 
                                            key={plan.id}
                                            onClick={() => {
                                                setSelectedPlanId(plan.id);
                                                const start = subStart || todayIST();
                                                if (!subStart) setSubStart(start);
                                                setSubEnd(computePlanEndDate(start, plan));
                                            }}
                                            style={{
                                                border: selectedPlanId === plan.id ? '2px solid var(--primary, #6366f1)' : '1px solid var(--border-color, #e2e8f0)',
                                                borderRadius: '12px',
                                                padding: '16px',
                                                cursor: 'pointer',
                                                background: selectedPlanId === plan.id ? 'rgba(99, 102, 241, 0.05)' : 'var(--bg-card, #ffffff)',
                                                transition: 'all 0.2s',
                                                position: 'relative'
                                            }}
                                        >
                                            <div style={{ fontWeight: '700', fontSize: '14px', marginBottom: '6px', color: 'var(--text-main, #1e293b)' }}>{plan.name}</div>
                                            <div style={{ fontSize: '15px', fontWeight: '700', color: 'var(--primary, #6366f1)', marginBottom: '8px' }}>
                                                ₹{(Number(plan.price) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                                <span style={{ fontSize: '12px', fontWeight: '500', color: 'var(--text-muted, #64748b)' }}> / {plan.duration_months || plan.durationMonths || 1}mo</span>
                                            </div>
                                            <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', lineHeight: '1.4' }}>{plan.features}</div>
                                            
                                            {selectedPlanId === plan.id && (
                                                <div style={{ position: 'absolute', top: '12px', right: '12px', color: 'var(--primary, #6366f1)', fontSize: '14px' }}>
                                                    <i className="fa-solid fa-circle-check"></i>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '14px', marginTop: '20px', paddingTop: '18px', borderTop: '1px solid var(--border-color, var(--c-border))' }}>
                                    <div className="form-group" style={{ margin: 0 }}>
                                        <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', fontSize: '13px', color: 'var(--text-main, #1e293b)' }}>Subscription Start</label>
                                        <IndianDateInput
                                            className="form-control"
                                            value={subStart}
                                            onChange={(v) => {
                                                setSubStart(v);
                                                if (v && selectedPlan && selectedPlan.id) {
                                                    setSubEnd(computePlanEndDate(v, selectedPlan));
                                                }
                                            }}
                                        />
                                    </div>
                                    <div className="form-group" style={{ margin: 0 }}>
                                        <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', fontSize: '13px', color: 'var(--text-main, #1e293b)' }}>Subscription End <span style={{ fontWeight: 400, color: 'var(--c-text-muted)' }}>(auto-filled)</span></label>
                                        <IndianDateInput className="form-control" value={subEnd} onChange={(v) => setSubEnd(v)} />
                                    </div>
                                    <div style={{ gridColumn: '1 / -1', fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>
                                        {subEnd
                                            ? `Auto-calculated from ${selectedPlan.name} (${selectedPlan.durationMonths || selectedPlan.duration_months || 1} month(s)) — access ends on ${formatDate(subEnd)}. You can still adjust manually.`
                                            : `Select a plan or start date to auto-calculate the end date.`}
                                    </div>
                                </div>
                            </div>

                            {/* 4. Offered Degrees Card */}
                            <div className="card" style={{
                                background: 'var(--bg-card, #ffffff)',
                                padding: 'clamp(16px, 3vw, 24px)',
                                borderRadius: '16px',
                                border: '1px solid var(--border-color, var(--c-border))',
                                boxShadow: 'var(--shadow-sm)',
                                marginTop: '20px'
                            }}>
                                <h3 style={{ marginTop: 0, color: 'var(--text-main, #1e293b)', fontSize: '15px', fontWeight: '700' }}>
                                    4. Offered Degrees
                                </h3>
                                <p style={{ margin: '-6px 0 12px', fontSize: '12.5px', color: 'var(--text-muted, #64748b)', lineHeight: 1.5 }}>
                                    Which degrees this college may run. The college then adds its own departments and branches (e.g. B.Tech → CSE, ECE) and its standard POs are created automatically.
                                </p>
                                <hr style={{ border: 0, borderTop: '1px solid var(--border-color, var(--c-border))', marginBottom: '14px' }} />
                                <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap', marginBottom: '12px', fontSize: '13px' }}>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                                        <input type="radio" name="offer_mode" checked={offerMode === 'SELECTED'} onChange={() => setOfferMode('SELECTED')} />
                                        <strong>Only the degrees ticked below</strong>
                                    </label>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                                        <input type="radio" name="offer_mode" checked={offerMode === 'ALL'} onChange={() => setOfferMode('ALL')} />
                                        All degrees in the catalogue
                                    </label>
                                </div>
                                {offerMode === 'SELECTED' && (
                                    <>
                                        <div style={{ display: 'flex', gap: '12px', fontSize: '12px', marginBottom: '8px' }}>
                                            <button type="button" onClick={() => setOfferCodes(degreeCatalog.map(d => d.code))} style={{ background: 'none', border: 'none', color: 'var(--c-brand)', fontWeight: 600, cursor: 'pointer', padding: 0 }}>Select all</button>
                                            <button type="button" onClick={() => setOfferCodes(Object.keys(usedDegrees))} style={{ background: 'none', border: 'none', color: 'var(--c-text-muted)', fontWeight: 600, cursor: 'pointer', padding: 0 }}>None</button>
                                            <span style={{ color: 'var(--c-text-muted)' }}>{offerCodes.length} selected</span>
                                        </div>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 210px), 1fr))', gap: '8px' }}>
                                            {degreeCatalog.map(d => {
                                                const checked = offerCodes.includes(d.code);
                                                const locked = Boolean(usedDegrees[d.code]);
                                                return (
                                                    <label key={d.code} title={locked ? `Used by ${usedDegrees[d.code]} program(s) of this college — cannot be removed` : ''} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '8px 10px', borderRadius: '8px', background: checked ? 'rgba(99,102,241,0.06)' : '#fff', border: `1px solid ${checked ? '#c7d2fe' : '#e2e8f0'}`, cursor: locked ? 'not-allowed' : 'pointer' }}>
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            disabled={locked}
                                                            onChange={(e) => setOfferCodes(prev => e.target.checked ? Array.from(new Set([...prev, d.code])) : prev.filter(c => c !== d.code))}
                                                            style={{ marginTop: '2px' }}
                                                        />
                                                        <span style={{ fontSize: '12.5px', lineHeight: 1.35 }}>
                                                            <strong>{d.name}</strong> <span style={{ color: 'var(--c-text-muted)' }}>· {d.durationYears} yrs · {d.termType === 'ANNUAL' ? 'Annual' : 'Semester'}</span>
                                                            <span style={{ display: 'block', color: 'var(--c-text-muted)', fontSize: '12px' }}>{d.fullName}{locked ? ` — used by ${usedDegrees[d.code]} program(s)` : ''}</span>
                                                        </span>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                    </>
                                )}
                                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '12px', fontSize: '12.5px', cursor: 'pointer' }}>
                                    <input type="checkbox" checked={allowOther} onChange={(e) => setAllowOther(e.target.checked)} />
                                    Allow programs that are not in the degree list ("Other") — the college types level, duration and term itself
                                </label>
                            </div>
                        </div>
                        
                        {/* Summary / Confirmation Column */}
                        <div>
                            <div className="card" style={{
                                background: 'var(--bg-card, #ffffff)',
                                padding: 'clamp(16px, 3vw, 24px)',
                                borderRadius: '16px',
                                border: '1px solid var(--border-color, var(--c-border))',
                                boxShadow: 'var(--shadow-sm)',
                                position: 'sticky',
                                top: '20px'
                            }}>
                                <h3 style={{ marginTop: 0, color: 'var(--text-main, #1e293b)', fontSize: '15px', fontWeight: '700', marginBottom: '4px' }}>
                                    Provisioning Summary
                                </h3>
                                <div style={{ fontSize: '13px', color: 'var(--text-muted, #64748b)', marginBottom: '20px' }}>License Review &amp; Order Confirmation</div>
                                
                                {logoPreview && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', background: 'rgba(99, 102, 241, 0.05)', borderRadius: '10px', marginBottom: '16px', border: '1px solid rgba(99, 102, 241, 0.15)' }}>
                                        <img src={logoPreview} alt="Institution logo preview" style={{ width: '42px', height: '42px', objectFit: 'contain', borderRadius: '8px', background: 'var(--c-surface)', padding: '2px', border: '1px solid var(--border-color, var(--c-border))' }} />
                                        <div>
                                            <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-main, #1e293b)' }}>{name || 'New Organization'}</div>
                                            <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>{code ? `Code: ${code}` : 'Emblem Attached'}</div>
                                        </div>
                                    </div>
                                )}

                                <div style={{ background: 'rgba(0, 0, 0, 0.02)', padding: '16px', borderRadius: '12px', marginBottom: '20px', border: '1px solid var(--border-color, var(--c-border))' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '13px' }}>
                                        <span style={{ color: 'var(--text-muted, #64748b)' }}>Selected Plan:</span>
                                        <span style={{ fontWeight: '700', color: 'var(--text-main, #1e293b)' }}>{selectedPlan.name}</span>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '13px' }}>
                                        <span style={{ color: 'var(--text-muted, #64748b)' }}>Billing Duration:</span>
                                        <span style={{ fontWeight: '600', color: 'var(--text-main, #1e293b)' }}>{selectedPlan.durationMonths || selectedPlan.duration_months} Month(s)</span>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '13px' }}>
                                        <span style={{ color: 'var(--text-muted, #64748b)' }}>CMS Feature:</span>
                                        <span style={{ fontWeight: '600', color: cmsEnabled ? '#16a34a' : '#64748b' }}>{cmsEnabled ? 'Enabled' : 'Disabled'}</span>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '13px' }}>
                                        <span style={{ color: 'var(--text-muted, #64748b)' }}>LMS Feature:</span>
                                        <span style={{ fontWeight: '600', color: lmsEnabled ? '#16a34a' : '#64748b' }}>
                                            {lmsEnabled
                                                ? `Enabled · ${lmsFeaturesCatalog.filter(f => lmsFeatures[f.key] !== false).length} of ${lmsFeaturesCatalog.length} features`
                                                : 'Disabled'}
                                        </span>
                                    </div>
                                    <hr style={{ border: 0, borderTop: '1px dashed var(--border-color, var(--c-border))', margin: '14px 0' }} />
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px' }}>
                                        <span style={{ fontWeight: '700', color: 'var(--text-main, #1e293b)' }}>Total Due:</span>
                                        <span style={{ fontWeight: '700', color: 'var(--primary, #6366f1)' }}>
                                            ₹{Number(selectedPlan.price || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                        </span>
                                    </div>
                                </div>
                                
                                {!isEdit && <div style={{ marginBottom: '20px', background: 'rgba(0, 0, 0, 0.02)', padding: '14px', borderRadius: '10px', border: '1px solid var(--border-color, var(--c-border))' }}>
                                    <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer' }}>
                                        <input 
                                            type="checkbox" 
                                            name="confirm_payment" 
                                            checked={confirmPayment}
                                            onChange={(e) => setConfirmPayment(e.target.checked)}
                                            style={{ width: '18px', height: '18px', marginTop: '2px', accentColor: 'var(--primary, #6366f1)' }} 
                                        />
                                        <span style={{ fontSize: '13px', color: 'var(--text-main, #334155)', lineHeight: '1.4' }}>
                                            Record this as an active paid subscription in Payment History.
                                        </span>
                                    </label>
                                    {confirmPayment && <div style={{ marginTop: '12px' }}>
                                        <label htmlFor="new_org_payment_method" style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', color: 'var(--text-main, #334155)' }}>
                                            How was it paid?
                                        </label>
                                        <select
                                            id="new_org_payment_method"
                                            value={paymentMethod}
                                            onChange={(e) => setPaymentMethod(e.target.value)}
                                            className="form-control"
                                            style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-color, var(--c-border))', fontSize: '13px', background: 'var(--bg-card, #fff)' }}
                                        >
                                            {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                                        </select>
                                        <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', marginTop: '5px' }}>
                                            Payments are recorded by hand — no payment gateway is connected yet.
                                        </div>
                                    </div>}
                                </div>}
                                
                                <button 
                                    type="submit" 
                                    disabled={loading}
                                    className="btn btn-primary" 
                                    style={{ width: '100%', padding: '13px', fontSize: '14px', fontWeight: '700', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', cursor: loading ? 'not-allowed' : 'pointer' }}
                                >
                                    <i className={loading ? "fa-solid fa-spinner fa-spin" : "fa-solid fa-check"}></i>
                                    <span>{loading ? (isEdit ? 'Saving changes...' : 'Setting up the college...') : (isEdit ? 'Save Changes' : 'Provision Campus & Launch')}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </form>
            </section>

            {successModal && (
                <div style={{ position: 'fixed', inset: 0, zIndex: 99999, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
                    <div role="dialog" aria-modal="true" style={{ background: 'var(--bg-card, #ffffff)', borderRadius: '18px', maxWidth: '460px', width: '100%', padding: '26px', border: '1px solid var(--border-color, var(--c-border))', boxShadow: '0 24px 48px rgba(0,0,0,0.2)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                            <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.12)', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                                <i className="fa-solid fa-circle-check"></i>
                            </div>
                            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--text-main, #1e293b)' }}>{successModal.title}</h3>
                        </div>
                        <p style={{ margin: '0 0 14px', fontSize: '13px', color: 'var(--text-muted, #64748b)', lineHeight: 1.5 }}>{successModal.message}</p>
                        <div style={{ background: 'rgba(99, 102, 241, 0.06)', border: '1px solid rgba(99, 102, 241, 0.2)', borderRadius: '10px', padding: '12px 14px', marginBottom: '18px', fontSize: '13px' }}>
                            <div><strong>Org Code:</strong> <code>{successModal.code}</code></div>
                            <div><strong>Admin Email:</strong> <code>{successModal.adminEmail}</code></div>
                            {successModal.temporaryPassword && (
                                <div style={{ marginTop: '4px' }}><strong>Temporary Password:</strong> <code>{successModal.temporaryPassword}</code></div>
                            )}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                            <button type="button" className="btn btn-primary" onClick={() => navigate('/unilms/superadmin/organizations')}>
                                Go to Organizations
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default SuperAdminOrgForm;
