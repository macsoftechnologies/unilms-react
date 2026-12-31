import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../../components';
import notificationsService from '../../../services/notifications.service';
import academicsService from '../../../services/academics.service';
import { formatDateTime } from '../../../utils/date';
import {
  loadTemplates,
  loadFestivals
} from './correspondenceData';

const OrgCorrespondenceIndex = () => {
  const [notifications, setNotifications] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [festivals, setFestivals] = useState([]);
  const [sections, setSections] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');

  // Search state
  const [searchQuery, setSearchQuery] = useState('');

  // Quick Broadcast Drawer State
  const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [broadcastForm, setBroadcastForm] = useState({
    audience: 'ALL_STUDENTS',
    sectionId: '',
    cohortId: '',
    title: '',
    message: '',
    sendSms: false,
  });

  // Log Detail Modal State
  const [selectedLog, setSelectedLog] = useState(null);

  // Computed KPI Metrics
  const totalLogs = notifications.length;
  const totalTemplates = templates.length;
  const totalCampaigns = festivals.length;

  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [notifRes, secRes, cohRes, tplList, festList] = await Promise.all([
        notificationsService.getBroadcasts(),
        academicsService.getSections(),
        academicsService.getCohorts(),
        loadTemplates().catch(() => []),
        loadFestivals().catch(() => []),
      ]);
      const list = Array.isArray(notifRes?.data) ? notifRes.data : (Array.isArray(notifRes) ? notifRes : []);
      setNotifications(
        list.map((n) => ({
          id: n.id,
          recipient_name: `${n.targetLabel || n.audience || 'Campus'} (${n.sentCount ?? 0})`,
          title: n.title,
          message: n.message,
          created_at: n.createdAt ? formatDateTime(n.createdAt) : '',
          is_read: n.isRead ? 1 : 0,
          channel: 'In-App',
        })),
      );
      setSections(Array.isArray(secRes) ? secRes : []);
      setCohorts(Array.isArray(cohRes) ? cohRes : []);
      setTemplates(Array.isArray(tplList) ? tplList : []);
      setFestivals(Array.isArray(festList) ? festList : []);
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Failed to load correspondence history.');
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Filtered Notifications
  const filteredNotifications = useMemo(() => {
    return notifications.filter(item => {
      const q = searchQuery.toLowerCase().trim();
      return (
        (item.recipient_name && item.recipient_name.toLowerCase().includes(q)) ||
        (item.title && item.title.toLowerCase().includes(q)) ||
        (item.message && item.message.toLowerCase().includes(q))
      );
    });
  }, [notifications, searchQuery]);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedNotifications,
    totalItems
  } = useTablePagination(filteredNotifications, 10);

  useEffect(() => {
    setCurrentPage(1);
    setLoading(true);
    const timer = setTimeout(() => {
      setLoading(false);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery, setCurrentPage]);

  const handleSendBroadcast = async (e) => {
    e.preventDefault();
    if (!broadcastForm.title.trim() || !broadcastForm.message.trim()) {
      setErrorMsg('Please fill in both Subject/Title and Message Body.');
      return;
    }
    if (broadcastForm.audience === 'SECTION' && !broadcastForm.sectionId) {
      setErrorMsg('Please select a target section.');
      return;
    }
    if (broadcastForm.audience === 'COHORT' && !broadcastForm.cohortId) {
      setErrorMsg('Please select a target cohort.');
      return;
    }

    setSending(true);
    setErrorMsg('');
    try {
      await notificationsService.createNotification({
        title: broadcastForm.title.trim(),
        message: broadcastForm.message.trim(),
        audience: broadcastForm.audience,
        ...(broadcastForm.audience === 'SECTION' ? { sectionId: broadcastForm.sectionId } : {}),
        ...(broadcastForm.audience === 'COHORT' ? { cohortId: broadcastForm.cohortId } : {}),
        type: 'info',
        ...(broadcastForm.sendSms ? { sendSms: true } : {}),
      });
      setIsBroadcastModalOpen(false);
      setBroadcastForm({
        audience: 'ALL_STUDENTS',
        sectionId: '',
        cohortId: '',
        title: '',
        message: '',
        sendSms: false,
      });
      await loadAll();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Failed to send in-app announcement.');
    } finally {
      setSending(false);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr.replace(' ', 'T'));
      if (isNaN(d.getTime())) return dateStr;
      const pad = (n) => String(n).padStart(2, '0');
      const hours = d.getHours();
      const ampm = hours >= 12 ? 'PM' : 'AM';
      const formattedHours = pad(hours % 12 || 12);
      return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${formattedHours}:${pad(d.getMinutes())} ${ampm}`;
    } catch {
      return dateStr;
    }
  };

  return (
    <>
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
              background: 'linear-gradient(135deg, #F43F5E, #E11D48)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '20px',
              boxShadow: '0 4px 14px rgba(225, 29, 72, 0.3)'
            }}
          >
            <i className="fa-solid fa-bullhorn"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
              Notices and circulars
            </h2>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
              Send notices and circulars.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button 
            type="button" 
            className="btn btn-primary" 
            onClick={() => setIsBroadcastModalOpen(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'linear-gradient(135deg, #F43F5E 0%, #E11D48 100%)', color: '#ffffff', fontWeight: '700', fontSize: '13px', padding: '10px 18px', borderRadius: '10px', border: 'none', cursor: 'pointer', boxShadow: '0 4px 14px rgba(225, 29, 72, 0.25)', whiteSpace: 'nowrap' }}
          >
            <i className="fa-solid fa-paper-plane"></i>
            <span>Quick Broadcast</span>
          </button>
        </div>
      </div>

      {/* KPI Statistical Summary Cards - Border-left Accent Model (Image 1) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '14px', marginBottom: '22px' }}>
        {/* Total Broadcasts */}
        <div 
          className="card" 
          style={{ 
            padding: '12px 16px', 
            borderLeft: '4px solid #E11D48', 
            borderTop: '1px solid var(--border-color, var(--c-border))', 
            borderRight: '1px solid var(--border-color, var(--c-border))', 
            borderBottom: '1px solid var(--border-color, var(--c-border))', 
            borderRadius: '12px', 
            background: 'var(--card-bg, #FFFFFF)', 
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)' 
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
            Total Dispatch Logs
          </div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: '#E11D48', marginTop: '3px', lineHeight: '1.2' }}>
            {totalLogs} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>Entries</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--success, #10B981)', fontWeight: '700', marginTop: '4px' }}>
            <i className="fa-solid fa-circle-check me-1"></i> Dispatched Broadcasts
          </div>
        </div>

        {/* Message Templates */}
        <Link to="/unilms/org/correspondence/templates" style={{ textDecoration: 'none' }}>
          <div 
            className="card" 
            style={{ 
              padding: '12px 16px', 
              borderLeft: '4px solid #06B6D4', 
              borderTop: '1px solid var(--border-color, var(--c-border))', 
              borderRight: '1px solid var(--border-color, var(--c-border))', 
              borderBottom: '1px solid var(--border-color, var(--c-border))', 
              borderRadius: '12px', 
              background: 'var(--card-bg, #FFFFFF)', 
              boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
              cursor: 'pointer' 
            }}
          >
            <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              Active Templates
            </div>
            <div style={{ fontSize: '18px', fontWeight: '700', color: '#06B6D4', marginTop: '3px', lineHeight: '1.2' }}>
              {totalTemplates} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>Templates</span>
            </div>
            <div style={{ fontSize: '12px', color: '#06B6D4', fontWeight: '700', marginTop: '4px' }}>
              <i className="fa-solid fa-layer-group me-1"></i> Reusable Broadcast Formats
            </div>
          </div>
        </Link>

        {/* Festival Greetings */}
        <Link to="/unilms/org/correspondence/festivals" style={{ textDecoration: 'none' }}>
          <div 
            className="card" 
            style={{ 
              padding: '12px 16px', 
              borderLeft: '4px solid var(--success, #10B981)', 
              borderTop: '1px solid var(--border-color, var(--c-border))', 
              borderRight: '1px solid var(--border-color, var(--c-border))', 
              borderBottom: '1px solid var(--border-color, var(--c-border))', 
              borderRadius: '12px', 
              background: 'var(--card-bg, #FFFFFF)', 
              boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
              cursor: 'pointer' 
            }}
          >
            <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              Festival Campaigns
            </div>
            <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--success, #10B981)', marginTop: '3px', lineHeight: '1.2' }}>
              {totalCampaigns} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>Campaigns</span>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--success, #10B981)', fontWeight: '700', marginTop: '4px' }}>
              <i className="fa-solid fa-calendar-check me-1"></i> Scheduled &amp; Dispatched
            </div>
          </div>
        </Link>
      </div>

      {/* Main Table Card */}
      <div className="card" style={{ padding: '18px', borderRadius: '12px', border: '1px solid var(--border-color)', background: 'var(--card-bg, #ffffff)' }}>
        
        {/* Table Header and Filters */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '20px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>
              Recent notifications
            </h2>
            <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
              Showing {filteredNotifications.length} of {totalLogs} correspondence events
            </p>
          </div>

          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            {/* Search */}
            <div style={{ position: 'relative', minWidth: '240px' }}>
              <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: '13px' }}></i>
              <input 
                type="text" 
                className="form-control" 
                placeholder="Search recipient, title..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ paddingLeft: '34px', fontSize: '13px', height: '38px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-main)' }}
              />
            </div>
          </div>
        </div>

        {/* Data Table */}
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--border-color)', textAlign: 'left' }}>
                <th style={{ padding: '12px 14px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-secondary)' }}>Date & Time</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-secondary)' }}>Recipient</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-secondary)' }}>Subject / Title</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-secondary)' }}>Message Snippet</th>
                <th style={{ padding: '12px 14px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-secondary)', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={5} rows={pageSize || 5} />
              ) : paginatedNotifications.length > 0 ? (
                paginatedNotifications.map((log) => (
                  <tr key={log.id} style={{ borderBottom: '1px solid var(--border-color)', transition: 'background 0.15s ease' }}>
                    <td style={{ padding: '12px 14px', color: 'var(--text-muted)', fontSize: '13px', whiteSpace: 'nowrap' }}>
                      {log.created_at || '—'}
                    </td>
                    <td style={{ padding: '12px 14px', fontWeight: '600', fontSize: '13px', color: 'var(--text-primary)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: log.is_read ? '#10B981' : '#F59E0B' }}></span>
                        {log.recipient_name}
                      </div>
                    </td>
                    <td style={{ padding: '12px 14px', fontWeight: 'bold', color: 'var(--primary, #7C3AED)', fontSize: '13px' }}>
                      <span 
                        onClick={() => setSelectedLog(log)} 
                        style={{ cursor: 'pointer', textDecoration: 'none' }}
                        title="Click to view details"
                      >
                        {log.title}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '12px', color: 'var(--text-muted)', maxWidth: '300px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {log.message}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button 
                        type="button" 
                        className="btn btn-outline" 
                        onClick={() => setSelectedLog(log)}
                        title="View Details"
                        style={{ padding: '4px 9px', fontSize: '12px', borderRadius: '6px', cursor: 'pointer' }}
                      >
                        <i className="fa-solid fa-eye"></i>
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                    <div style={{ fontSize: '24px', marginBottom: '8px', color: 'var(--c-text-muted)' }}>
                      <i className="fa-solid fa-inbox"></i>
                    </div>
                    <div style={{ fontSize: '13.5px', fontWeight: '600' }}>No correspondence logs found.</div>
                    <p style={{ fontSize: '12px', margin: '4px 0 0 0' }}>Adjust search criteria or dispatch a new broadcast message.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          currentPage={currentPage}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          itemName="correspondence events"
        />
      </div>

      {/* Quick Broadcast Drawer (Offcanvas) */}
      <div 
        className={`drawer-overlay ${isBroadcastModalOpen ? 'active' : ''}`}
        onClick={(e) => {
          if (e.target.classList.contains('drawer-overlay')) setIsBroadcastModalOpen(false);
        }}
      >
        <div className="drawer-content" style={{ maxWidth: '580px' }}>
          <form onSubmit={handleSendBroadcast}>
            <div className="drawer-header" style={{ background: 'var(--c-brand)', color: '#ffffff', padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700' }}>
                  <i className="fa-solid fa-paper-plane" style={{ marginRight: '8px' }}></i> Quick Broadcast Notice
                </h3>
                <small style={{ color: 'rgba(255,255,255,0.85)', fontSize: '12px' }}>
                  Dispatch instant notifications to students, faculty or staff
                </small>
              </div>
              <button 
                type="button" 
                className="btn-close" 
                onClick={() => setIsBroadcastModalOpen(false)}
                style={{ background: 'transparent', border: 'none', color: '#ffffff', fontSize: '18px', cursor: 'pointer' }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div className="drawer-body" style={{ padding: '18px' }}>
              {errorMsg && (
                <div style={{ marginBottom: '14px', padding: '10px 14px', borderRadius: '8px', background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', fontSize: '12.5px', fontWeight: '600' }}>
                  {errorMsg}
                </div>
              )}
              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>
                  Target Audience <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                </label>
                <select
                  className="form-control"
                  value={broadcastForm.audience}
                  onChange={(e) => setBroadcastForm({ ...broadcastForm, audience: e.target.value })}
                  required
                  style={{ width: '100%', height: '40px', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '0 12px' }}
                >
                  <option value="ALL_STUDENTS">All Students</option>
                  <option value="SECTION">Specific Section</option>
                  <option value="COHORT">Specific Cohort</option>
                  <option value="STAFF">All Staff &amp; Faculty</option>
                  <option value="PARENTS">All Parents &amp; Guardians</option>
                </select>
              </div>

              {broadcastForm.audience === 'SECTION' && (
                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>
                    Section <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <select
                    className="form-control"
                    value={broadcastForm.sectionId}
                    onChange={(e) => setBroadcastForm({ ...broadcastForm, sectionId: e.target.value })}
                    required
                    style={{ width: '100%', height: '40px', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '0 12px' }}
                  >
                    <option value="">Select section...</option>
                    {sections.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
              )}

              {broadcastForm.audience === 'COHORT' && (
                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>
                    Cohort <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <select
                    className="form-control"
                    value={broadcastForm.cohortId}
                    onChange={(e) => setBroadcastForm({ ...broadcastForm, cohortId: e.target.value })}
                    required
                    style={{ width: '100%', height: '40px', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '0 12px' }}
                  >
                    <option value="">Select cohort...</option>
                    {cohorts.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>
                  Channel
                </label>
                <input
                  type="text"
                  readOnly
                  value="In-App Notification"
                  className="form-control"
                  style={{ width: '100%', height: '40px', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '0 12px', background: 'var(--c-surface-subtle)', color: 'var(--c-text)' }}
                />
                <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13px', marginTop: '8px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={broadcastForm.sendSms} onChange={(e) => setBroadcastForm({ ...broadcastForm, sendSms: e.target.checked })} data-testid="broadcast-sms" />
                  Also send SMS (only if SMS is set up and the &quot;Announcement&quot; message is switched on)
                </label>
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>
                  Subject / Title <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                </label>
                <input 
                  type="text" 
                  className="form-control"
                  placeholder="e.g. Urgent Notice: Campus Closure for Election"
                  value={broadcastForm.title}
                  onChange={(e) => setBroadcastForm({ ...broadcastForm, title: e.target.value })}
                  required
                  style={{ width: '100%', height: '40px', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '0 12px' }}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>
                  Message Content <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                </label>
                <textarea 
                  className="form-control"
                  rows={6}
                  placeholder="Enter full announcement details here..."
                  value={broadcastForm.message}
                  onChange={(e) => setBroadcastForm({ ...broadcastForm, message: e.target.value })}
                  required
                  style={{ width: '100%', borderRadius: '8px', border: '1px solid var(--border-color)', padding: '12px' }}
                />
              </div>

              <div style={{ background: 'var(--bg-main, #F8FAFC)', padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <i className="fa-solid fa-circle-info" style={{ color: 'var(--c-brand)', fontSize: '16px' }}></i>
                <small style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>
                  Notifications will be dispatched in real-time to active sessions and recorded in the audit log.
                </small>
              </div>
            </div>

            <div className="drawer-footer" style={{ padding: '16px 24px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button 
                type="button" 
                className="btn btn-secondary" 
                onClick={() => setIsBroadcastModalOpen(false)}
                style={{ padding: '9px 18px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--c-surface-subtle)', color: 'var(--c-text)', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button 
                type="submit" 
                className="btn btn-primary"
                style={{ padding: '9px 20px', borderRadius: '8px', border: 'none', background: 'var(--c-brand)', color: '#ffffff', fontWeight: '600', cursor: 'pointer' }}
              >
                Dispatch Broadcast
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Detail Modal */}
      {selectedLog && (
        <div 
          className="drawer-overlay active"
          onClick={(e) => {
            if (e.target.classList.contains('drawer-overlay')) setSelectedLog(null);
          }}
        >
          <div className="drawer-content" style={{ maxWidth: '540px' }}>
            <div className="drawer-header" style={{ background: 'var(--c-brand)', color: '#ffffff', padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700' }}>Notification Details</h3>
                <small style={{ color: 'rgba(255,255,255,0.85)', fontSize: '12px' }}>ID #{selectedLog.id}</small>
              </div>
              <button 
                type="button" 
                className="btn-close" 
                onClick={() => setSelectedLog(null)}
                style={{ background: 'transparent', border: 'none', color: '#ffffff', fontSize: '18px', cursor: 'pointer' }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div className="drawer-body" style={{ padding: '18px' }}>
              <div style={{ marginBottom: '16px' }}>
                <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Subject / Title</span>
                <h4 style={{ margin: '4px 0 0 0', fontSize: '14px', color: 'var(--c-brand)', fontWeight: '700' }}>{selectedLog.title}</h4>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))', gap: '16px', marginBottom: '16px', background: 'var(--bg-main, #F8FAFC)', padding: '14px', borderRadius: '8px' }}>
                <div>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Recipient</span>
                  <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-primary)', marginTop: '2px' }}>{selectedLog.recipient_name}</div>
                </div>
                <div>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Date & Time</span>
                  <div style={{ fontSize: '13px', color: 'var(--text-primary)', marginTop: '2px' }}>{formatDate(selectedLog.created_at)}</div>
                </div>
                <div>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Status</span>
                  <div style={{ marginTop: '4px' }}>
                    <span style={{ background: 'rgba(16, 185, 129, 0.12)', color: 'var(--c-success-fg)', padding: '3px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '700' }}>DISPATCHED</span>
                  </div>
                </div>
                <div>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Channel</span>
                  <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px' }}>{selectedLog.channel || 'In-App Notification'}</div>
                </div>
              </div>

              <div>
                <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Message Body</span>
                <div style={{ marginTop: '6px', padding: '16px', background: 'var(--bg-main, #F1F5F9)', borderRadius: '8px', fontSize: '13px', lineHeight: '1.6', color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
                  {selectedLog.message}
                </div>
              </div>
            </div>

            <div className="drawer-footer" style={{ padding: '16px 24px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
              <button 
                type="button" 
                className="btn btn-primary" 
                onClick={() => setSelectedLog(null)}
                style={{ padding: '8px 18px', borderRadius: '6px', border: 'none', background: 'var(--c-brand)', color: '#ffffff', fontWeight: '600', cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default OrgCorrespondenceIndex;