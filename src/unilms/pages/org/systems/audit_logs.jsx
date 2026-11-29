import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { systemsService } from '../../../services/systems.service';

const MODULE_META = {
  'Users & Security': { icon: 'fa-user-shield', color: '#7C3AED', bg: '#EDE9FE' },
  'Access Groups': { icon: 'fa-shield-halved', color: '#6D28D9', bg: '#F3E8FF' },
  'Academics': { icon: 'fa-building-columns', color: '#0284C7', bg: '#E0F2FE' },
  'Admissions & CRM': { icon: 'fa-user-plus', color: '#7C3AED', bg: '#EDE9FE' },
  'HR & Staff': { icon: 'fa-users-gear', color: '#DB2777', bg: '#FCE7F3' },
  'Leave Management': { icon: 'fa-calendar-minus', color: '#EA580C', bg: '#FFEDD5' },
  'Payroll': { icon: 'fa-money-check-dollar', color: '#059669', bg: '#D1FAE5' },
  'Examinations & Marks': { icon: 'fa-file-pen', color: '#059669', bg: '#D1FAE5' },
  'Faculty Workspace': { icon: 'fa-chalkboard-user', color: '#4F46E5', bg: '#E0E7FF' },
  'OBE': { icon: 'fa-bullseye', color: '#4338CA', bg: '#EEF2FF' },
  'Fees & Finance': { icon: 'fa-indian-rupee-sign', color: '#D97706', bg: '#FEF3C7' },
  'Accounts & Finance': { icon: 'fa-credit-card', color: '#4F46E5', bg: '#E0E7FF' },
  'Attendance': { icon: 'fa-clipboard-user', color: '#0D9488', bg: '#CCFBF1' },
  'Hostel': { icon: 'fa-bed', color: '#D97706', bg: '#FEF3C7' },
  'Transport': { icon: 'fa-bus', color: '#0D9488', bg: '#CCFBF1' },
  'Library': { icon: 'fa-book-bookmark', color: '#059669', bg: '#ECFDF5' },
  'LMS': { icon: 'fa-laptop-code', color: '#2563EB', bg: '#DBEAFE' },
  'Placements & Internships': { icon: 'fa-briefcase', color: '#EA580C', bg: '#FFEDD5' },
  'Student Self-Service': { icon: 'fa-user-graduate', color: '#0284C7', bg: '#E0F2FE' },
  'Front Office': { icon: 'fa-headset', color: '#0284C7', bg: '#F0F9FF' },
  'CBT': { icon: 'fa-list-check', color: '#7C3AED', bg: '#F5F3FF' },
  'Administration & Settings': { icon: 'fa-gear', color: '#475569', bg: '#F1F5F9' },
  'Parent Portal': { icon: 'fa-people-roof', color: '#DB2777', bg: '#FCE7F3' },
};

const ACTION_BADGES = {
  CREATE: { bg: '#DCFCE7', color: '#166534', border: '#BBF7D0', icon: 'fa-plus' },
  UPDATE: { bg: '#FEF3C7', color: '#92400E', border: '#FDE68A', icon: 'fa-pen' },
  DELETE: { bg: '#FEE2E2', color: '#991B1B', border: '#FECACA', icon: 'fa-trash' },
  APPROVE: { bg: '#D1FAE5', color: '#065F46', border: '#A7F3D0', icon: 'fa-check' },
  REJECT: { bg: '#FFE4E6', color: '#9F1239', border: '#FECDD3', icon: 'fa-xmark' },
  PROVISION: { bg: '#E0E7FF', color: '#3730A3', border: '#C7D2FE', icon: 'fa-key' },
  RESET: { bg: '#F3E8FF', color: '#6B21A8', border: '#E9D5FF', icon: 'fa-rotate' },
  LOGIN: { bg: '#F1F5F9', color: '#334155', border: '#E2E8F0', icon: 'fa-right-to-bracket' },
};

function getModuleMeta(modName) {
  return MODULE_META[modName] || { icon: 'fa-layer-group', color: '#64748B', bg: '#F1F5F9' };
}

function getActionBadge(action) {
  const key = String(action || 'UPDATE').toUpperCase();
  return ACTION_BADGES[key] || { bg: '#F1F5F9', color: '#334155', border: '#E2E8F0', icon: 'fa-circle-dot' };
}

function formatDateTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatRelative(ts) {
  if (!ts) return '';
  const diffSec = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function getPresetRange(preset) {
  const now = new Date();
  const toISO = (d) => d.toISOString().split('T')[0];
  if (preset === 'today') {
    const t = toISO(now);
    return { startDate: t, endDate: t };
  }
  if (preset === '7d') {
    const start = new Date(now);
    start.setDate(start.getDate() - 6);
    return { startDate: toISO(start), endDate: toISO(now) };
  }
  if (preset === '30d') {
    const start = new Date(now);
    start.setDate(start.getDate() - 29);
    return { startDate: toISO(start), endDate: toISO(now) };
  }
  return { startDate: '', endDate: '' };
}

const OrgSystemsAuditLogs = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [rbacChecked, setRbacChecked] = useState(false);
  const [hasAccess, setHasAccess] = useState(true);

  const [summary, setSummary] = useState({ totalCount: 0, todayCount: 0, modules: [] });
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [subModules, setSubModules] = useState([]);
  const [actors, setActors] = useState([]);

  const [selectedModule, setSelectedModule] = useState('ALL');
  const [selectedSubModule, setSelectedSubModule] = useState('ALL');
  const [selectedAction, setSelectedAction] = useState('ALL');
  const [selectedActor, setSelectedActor] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [datePreset, setDatePreset] = useState('30d');
  const [customStart, setCustomStart] = useState(() => getPresetRange('30d').startDate);
  const [customEnd, setCustomEnd] = useState(() => getPresetRange('30d').endDate);

  const [loadingSummary, setLoadingSummary] = useState(true);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Record History Side Drawer state
  const [drawerRecord, setDrawerRecord] = useState(null);
  const [drawerHistory, setDrawerHistory] = useState([]);
  const [drawerLoading, setDrawerLoading] = useState(false);

  // Verify Organization Admin OR sys_audit_logs permission
  useEffect(() => {
    let active = true;
    const verifyAccess = async () => {
      const currentUser = (() => {
        try {
          const s = localStorage.getItem('unilms_user');
          return s ? { ...(user || {}), ...JSON.parse(s) } : user;
        } catch {
          return user;
        }
      })();

      if (!currentUser) {
        if (active) setRbacChecked(true);
        return;
      }

      const roleLower = String(currentUser.role || '').toLowerCase();
      const isOrgAdmin =
        roleLower === 'super_admin' ||
        currentUser.email?.toLowerCase().startsWith('vorg@') ||
        Boolean(currentUser.is_org_admin) ||
        (Array.isArray(currentUser.access_groups) &&
          currentUser.access_groups.some((g) => {
            const s = String(typeof g === 'string' ? g : g?.name || '').trim().toLowerCase();
            return s === 'admin / college administrator' || s === 'college administrator' || s === 'super admin';
          }));

      if (isOrgAdmin) {
        if (active) {
          setHasAccess(true);
          setRbacChecked(true);
        }
        return;
      }

      const groups = Array.isArray(currentUser.access_groups) ? currentUser.access_groups : [];
      let permitted = groups.some((g) => {
        const gName = String(typeof g === 'string' ? g : g?.name || '').trim();
        const stored = localStorage.getItem(`unilms_perms_${gName}`) || localStorage.getItem(`unilms_perms_${g?.id}`);
        if (stored) {
          try {
            const arr = JSON.parse(stored);
            return Array.isArray(arr) && arr.includes('sys_audit_logs');
          } catch {}
        }
        return false;
      });

      if (!permitted && groups.length > 0) {
        try {
          const allGroups = await systemsService.getAccessGroups();
          const groupNames = new Set(groups.map((g) => String(typeof g === 'string' ? g : g?.name || '').trim().toLowerCase()));
          for (const g of allGroups) {
            if (groupNames.has(String(g.name || '').trim().toLowerCase())) {
              const match = (g.description || '').match(/<!--PERMS:(.*?)-->/);
              if (match && match[1]) {
                const arr = JSON.parse(match[1]);
                if (Array.isArray(arr) && arr.includes('sys_audit_logs')) {
                  permitted = true;
                  break;
                }
              }
            }
          }
        } catch {}
      }

      if (active) {
        setHasAccess(permitted);
        setRbacChecked(true);
        if (!permitted) {
          navigate('/unilms/org/systems/users', { replace: true });
        }
      }
    };

    verifyAccess();
    return () => {
      active = false;
    };
  }, [user, navigate]);

  // Debounce search term
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const activeDates = useMemo(() => {
    if (datePreset === 'custom') {
      return { startDate: customStart, endDate: customEnd };
    }
    return getPresetRange(datePreset);
  }, [datePreset, customStart, customEnd]);

  const fetchSummary = useCallback(async () => {
    if (!rbacChecked || !hasAccess) return;
    setLoadingSummary(true);
    try {
      const params = {};
      if (activeDates.startDate) params.startDate = activeDates.startDate;
      if (activeDates.endDate) params.endDate = activeDates.endDate;
      const res = await systemsService.getAuditLogSummary(params);
      setSummary({
        totalCount: res?.totalCount || 0,
        todayCount: res?.todayCount || 0,
        modules: Array.isArray(res?.modules) ? res.modules : [],
      });
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to load module audit summary.');
    } finally {
      setLoadingSummary(false);
    }
  }, [rbacChecked, hasAccess, activeDates]);

  const fetchLogs = useCallback(async () => {
    if (!rbacChecked || !hasAccess) return;
    setLoadingLogs(true);
    setErrorMsg('');
    try {
      const params = { page, limit: 25 };
      if (selectedModule !== 'ALL') params.module = selectedModule;
      if (selectedSubModule !== 'ALL') params.subModule = selectedSubModule;
      if (selectedAction !== 'ALL') params.action = selectedAction;
      if (selectedActor) params.performedBy = selectedActor;
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (activeDates.startDate) params.startDate = activeDates.startDate;
      if (activeDates.endDate) params.endDate = activeDates.endDate;

      const res = await systemsService.getAuditLogs(params);
      setLogs(Array.isArray(res?.items) ? res.items : []);
      setTotal(res?.total || 0);
      setTotalPages(res?.totalPages || 1);
      setSubModules(Array.isArray(res?.subModules) ? res.subModules : []);
      setActors(Array.isArray(res?.actors) ? res.actors : []);
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to load audit trail logs.');
      setLogs([]);
    } finally {
      setLoadingLogs(false);
    }
  }, [
    rbacChecked,
    hasAccess,
    page,
    selectedModule,
    selectedSubModule,
    selectedAction,
    selectedActor,
    debouncedSearch,
    activeDates,
  ]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleSelectModule = (mod) => {
    setSelectedModule(mod);
    setSelectedSubModule('ALL');
    setPage(1);
  };

  const handleOpenRecordHistory = async (row) => {
    setDrawerRecord(row);
    if (!row?.recordId) {
      setDrawerHistory([row]);
      return;
    }
    setDrawerLoading(true);
    try {
      const res = await systemsService.getAuditLogs({ recordId: row.recordId, limit: 50, page: 1 });
      setDrawerHistory(Array.isArray(res?.items) && res.items.length > 0 ? res.items : [row]);
    } catch {
      setDrawerHistory([row]);
    } finally {
      setDrawerLoading(false);
    }
  };

  const handleExportCsv = () => {
    if (!logs.length) return;
    const headers = ['Date & Time', 'Module', 'Section', 'Action', 'Record', 'Changed By', 'Field', 'Old Value', 'New Value', 'IP'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = logs.map((r) => [
      formatDateTime(r.performedAt),
      r.module,
      r.subModule || '',
      r.action,
      r.recordLabel || r.recordId || '',
      r.performedBy,
      r.fieldChanged || '',
      r.oldValue || '',
      r.newValue || '',
      r.ipAddress || '',
    ]);
    const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `unilms-audit-trail-${selectedModule.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!rbacChecked || !hasAccess) {
    return null;
  }

  return (
    <section className="view-section active" style={{ position: 'relative' }}>
      {/* Header Card */}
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
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              minWidth: '48px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #7C3AED, #4F46E5)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '21px',
              boxShadow: '0 4px 14px rgba(124, 58, 237, 0.3)',
            }}
          >
            <i className="fa-solid fa-clock-rotate-left"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '20px', fontWeight: '800', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
              Security &amp; Activity Audit Trail
            </h2>
            <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
              Module-wise accountability history — click any module card to inspect who created, updated, approved, or deleted records
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div
            style={{
              padding: '8px 14px',
              borderRadius: '10px',
              background: '#F5F3FF',
              color: '#6D28D9',
              fontSize: '12px',
              fontWeight: '700',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <i className="fa-solid fa-bolt"></i>
            <span>Today: {summary.todayCount}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              fetchSummary();
              fetchLogs();
            }}
            style={{
              border: '1px solid var(--border-color)',
              background: 'var(--card-bg, #fff)',
              color: 'var(--text-primary)',
              padding: '9px 14px',
              borderRadius: '10px',
              fontWeight: '700',
              fontSize: '13px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <i className="fa-solid fa-rotate"></i>
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!logs.length}
            style={{
              background: logs.length ? 'linear-gradient(135deg, #8B5CF6 0%, #7C3AED 100%)' : '#E2E8F0',
              color: logs.length ? '#fff' : '#94A3B8',
              border: 'none',
              padding: '9px 16px',
              borderRadius: '10px',
              fontWeight: '700',
              fontSize: '13px',
              cursor: logs.length ? 'pointer' : 'not-allowed',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <i className="fa-solid fa-file-csv"></i>
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Level 1: Module-Wise Explorer Grid */}
      <div style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
          <span style={{ fontSize: '12px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.6px', color: 'var(--text-secondary, #64748b)' }}>
            Browse by Module ({summary.modules.length} Active Modules)
          </span>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { id: 'today', label: 'Today' },
              { id: '7d', label: 'Last 7 Days' },
              { id: '30d', label: 'Last 30 Days' },
              { id: 'all', label: 'All Time' },
              { id: 'custom', label: 'Custom' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setDatePreset(p.id);
                  setPage(1);
                }}
                style={{
                  padding: '5px 11px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  border: datePreset === p.id ? '1px solid #7C3AED' : '1px solid var(--border-color)',
                  background: datePreset === p.id ? '#EDE9FE' : 'var(--card-bg, #fff)',
                  color: datePreset === p.id ? '#6D28D9' : 'var(--text-secondary, #64748b)',
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {datePreset === 'custom' && (
          <div style={{ display: 'flex', gap: '10px', marginBottom: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="date"
              value={customStart}
              onChange={(e) => {
                setCustomStart(e.target.value);
                setPage(1);
              }}
              style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px' }}
            />
            <span style={{ color: 'var(--text-secondary)', fontSize: '12px', fontWeight: '600' }}>to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => {
                setCustomEnd(e.target.value);
                setPage(1);
              }}
              style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px' }}
            />
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(215px, 1fr))',
            gap: '12px',
          }}
        >
          {/* All Modules Card */}
          <button
            type="button"
            onClick={() => handleSelectModule('ALL')}
            style={{
              textAlign: 'left',
              background: selectedModule === 'ALL' ? '#F5F3FF' : 'var(--card-bg, #fff)',
              border: selectedModule === 'ALL' ? '2px solid #7C3AED' : '1px solid var(--border-color)',
              borderRadius: '14px',
              padding: '14px 16px',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                <div style={{ width: '32px', height: '32px', borderRadius: '9px', background: '#EDE9FE', color: '#7C3AED', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' }}>
                  <i className="fa-solid fa-layer-group"></i>
                </div>
                <span style={{ fontWeight: '800', fontSize: '13px', color: 'var(--text-primary)' }}>All Modules</span>
              </div>
              <span style={{ fontSize: '12px', fontWeight: '800', background: '#7C3AED', color: '#fff', padding: '2px 8px', borderRadius: '999px' }}>
                {summary.totalCount}
              </span>
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--text-secondary, #64748b)' }}>
              Combined campus-wide audit stream
            </div>
          </button>

          {/* Per-Module Cards */}
          {!loadingSummary &&
            summary.modules.map((m) => {
              const meta = getModuleMeta(m.module);
              const isActive = selectedModule === m.module;
              return (
                <button
                  key={m.module}
                  type="button"
                  onClick={() => handleSelectModule(m.module)}
                  style={{
                    textAlign: 'left',
                    background: isActive ? meta.bg : 'var(--card-bg, #fff)',
                    border: isActive ? `2px solid ${meta.color}` : '1px solid var(--border-color)',
                    borderRadius: '14px',
                    padding: '14px 16px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
                      <div style={{ width: '32px', height: '32px', minWidth: '32px', borderRadius: '9px', background: meta.bg, color: meta.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' }}>
                        <i className={`fa-solid ${meta.icon}`}></i>
                      </div>
                      <span style={{ fontWeight: '800', fontSize: '13px', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {m.module}
                      </span>
                    </div>
                    <span style={{ fontSize: '12px', fontWeight: '800', background: meta.bg, color: meta.color, border: `1px solid ${meta.color}33`, padding: '2px 8px', borderRadius: '999px' }}>
                      {m.count}
                    </span>
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-secondary, #64748b)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    Last: <strong>{m.lastPerformedBy || 'System'}</strong> · {formatRelative(m.lastPerformedAt)}
                  </div>
                </button>
              );
            })}
        </div>
      </div>

      {/* Level 2: Filters & Sub-Module Drill-Down */}
      <div
        className="card"
        style={{
          background: 'var(--card-bg, #fff)',
          border: '1px solid var(--border-color)',
          borderRadius: '16px',
          padding: '16px 20px',
          marginBottom: '18px',
        }}
      >
        {selectedModule !== 'ALL' && subModules.length > 0 && (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '14px', paddingBottom: '12px', borderBottom: '1px solid var(--border-color)' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', marginRight: '4px' }}>
              Section in {selectedModule}:
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedSubModule('ALL');
                setPage(1);
              }}
              style={{
                padding: '4px 10px',
                borderRadius: '999px',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                border: selectedSubModule === 'ALL' ? '1px solid #7C3AED' : '1px solid var(--border-color)',
                background: selectedSubModule === 'ALL' ? '#7C3AED' : 'transparent',
                color: selectedSubModule === 'ALL' ? '#fff' : 'var(--text-primary)',
              }}
            >
              All Sections
            </button>
            {subModules.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => {
                  setSelectedSubModule(sub);
                  setPage(1);
                }}
                style={{
                  padding: '4px 10px',
                  borderRadius: '999px',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  border: selectedSubModule === sub ? '1px solid #7C3AED' : '1px solid var(--border-color)',
                  background: selectedSubModule === sub ? '#7C3AED' : 'transparent',
                  color: selectedSubModule === sub ? '#fff' : 'var(--text-primary)',
                }}
              >
                {sub}
              </button>
            ))}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '5px' }}>
              Search Record / Value
            </label>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="e.g. STU-001, FEE-001, name..."
              style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid var(--border-color)', fontSize: '13px', background: 'var(--input-bg, #fff)', color: 'var(--text-primary)' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '5px' }}>
              Changed By (Staff)
            </label>
            <select
              value={selectedActor}
              onChange={(e) => {
                setSelectedActor(e.target.value);
                setPage(1);
              }}
              style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid var(--border-color)', fontSize: '13px', background: 'var(--input-bg, #fff)', color: 'var(--text-primary)' }}
            >
              <option value="">All Users</option>
              {actors.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '5px' }}>
              Action Type
            </label>
            <select
              value={selectedAction}
              onChange={(e) => {
                setSelectedAction(e.target.value);
                setPage(1);
              }}
              style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid var(--border-color)', fontSize: '13px', background: 'var(--input-bg, #fff)', color: 'var(--text-primary)' }}
            >
              <option value="ALL">All Actions</option>
              <option value="CREATE">CREATE (Added)</option>
              <option value="UPDATE">UPDATE (Modified)</option>
              <option value="DELETE">DELETE (Removed)</option>
              <option value="APPROVE">APPROVE</option>
              <option value="REJECT">REJECT</option>
              <option value="PROVISION">PROVISION (Credentials)</option>
              <option value="RESET">RESET (Password)</option>
              <option value="LOGIN">LOGIN</option>
            </select>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div style={{ padding: '12px 16px', borderRadius: '10px', background: '#FEE2E2', color: '#991B1B', fontSize: '13px', fontWeight: '600', marginBottom: '16px' }}>
          <i className="fa-solid fa-triangle-exclamation" style={{ marginRight: '8px' }}></i>
          {errorMsg}
        </div>
      )}

      {/* Level 3: Paginated Audit Log Table */}
      <div
        className="card"
        style={{
          background: 'var(--card-bg, #fff)',
          border: '1px solid var(--border-color)',
          borderRadius: '16px',
          overflow: 'hidden',
        }}
      >
        <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ fontWeight: '800', fontSize: '14px', color: 'var(--text-primary)' }}>
            {selectedModule === 'ALL' ? 'All Module Events' : `${selectedModule} History`}
            <span style={{ marginLeft: '8px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' }}>
              ({total} matching record{total === 1 ? '' : 's'})
            </span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            Click any row to view full timeline for that record
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--table-header-bg, #F8FAFC)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                <th style={{ padding: '12px 16px', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>When</th>
                <th style={{ padding: '12px 16px', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Module / Section</th>
                <th style={{ padding: '12px 16px', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Action</th>
                <th style={{ padding: '12px 16px', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Record</th>
                <th style={{ padding: '12px 16px', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Performed By</th>
                <th style={{ padding: '12px 16px', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Field / Change</th>
                <th style={{ padding: '12px 16px', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-secondary)', textAlign: 'right' }}>History</th>
              </tr>
            </thead>
            <tbody>
              {loadingLogs ? (
                <tr>
                  <td colSpan={7} style={{ padding: '40px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                    <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '8px' }}></i>
                    Loading audit trail...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                    <i className="fa-solid fa-clock-rotate-left" style={{ fontSize: '28px', marginBottom: '10px', opacity: 0.4, display: 'block' }}></i>
                    No audit trail records found for the current filters.
                  </td>
                </tr>
              ) : (
                logs.map((row) => {
                  const badge = getActionBadge(row.action);
                  const meta = getModuleMeta(row.module);
                  return (
                    <tr
                      key={row.id}
                      onClick={() => handleOpenRecordHistory(row)}
                      style={{
                        borderBottom: '1px solid var(--border-color)',
                        cursor: 'pointer',
                        transition: 'background 0.12s ease',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = 'var(--hover-bg, #F8FAFC)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = 'transparent';
                      }}
                    >
                      <td style={{ padding: '12px 16px', whiteSpace: 'nowrap', color: 'var(--text-secondary)', fontSize: '12px' }}>
                        <div style={{ fontWeight: '700', color: 'var(--text-primary)' }}>{formatDateTime(row.performedAt)}</div>
                        <div style={{ fontSize: '11px' }}>{formatRelative(row.performedAt)}</div>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: '700', color: 'var(--text-primary)' }}>
                          <i className={`fa-solid ${meta.icon}`} style={{ color: meta.color }}></i>
                          <span>{row.module}</span>
                        </div>
                        {row.subModule && (
                          <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>{row.subModule}</div>
                        )}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '3px 9px',
                            borderRadius: '999px',
                            fontSize: '11px',
                            fontWeight: '800',
                            background: badge.bg,
                            color: badge.color,
                            border: `1px solid ${badge.border}`,
                          }}
                        >
                          <i className={`fa-solid ${badge.icon}`} style={{ fontSize: '10px' }}></i>
                          {row.action}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', maxWidth: '280px' }}>
                        <div style={{ fontWeight: '600', color: 'var(--text-primary)', wordBreak: 'break-word' }}>
                          {row.recordLabel || row.recordId || '—'}
                        </div>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontWeight: '700', color: '#6D28D9' }}>{row.performedBy}</div>
                        {row.ipAddress && (
                          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>IP: {row.ipAddress}</div>
                        )}
                      </td>
                      <td style={{ padding: '12px 16px', maxWidth: '240px', fontSize: '12px' }}>
                        {row.fieldChanged ? (
                          <div>
                            <span style={{ fontWeight: '700', color: 'var(--text-primary)' }}>{row.fieldChanged}: </span>
                            {row.oldValue && (
                              <span style={{ color: '#DC2626', textDecoration: 'line-through', marginRight: '4px' }}>
                                {row.oldValue}
                              </span>
                            )}
                            {row.oldValue && row.newValue && <span style={{ marginRight: '4px' }}>→</span>}
                            {row.newValue && <span style={{ color: '#059669', fontWeight: '700' }}>{row.newValue}</span>}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-secondary)' }}>{row.newValue || row.oldValue || '—'}</span>
                        )}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenRecordHistory(row);
                          }}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '8px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--card-bg, #fff)',
                            color: '#7C3AED',
                            fontSize: '11.5px',
                            fontWeight: '700',
                            cursor: 'pointer',
                          }}
                        >
                          Timeline
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            Page {page} of {totalPages}
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--card-bg, #fff)',
                cursor: page <= 1 ? 'not-allowed' : 'pointer',
                opacity: page <= 1 ? 0.5 : 1,
                fontSize: '12px',
                fontWeight: '700',
              }}
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--card-bg, #fff)',
                cursor: page >= totalPages ? 'not-allowed' : 'pointer',
                opacity: page >= totalPages ? 0.5 : 1,
                fontSize: '12px',
                fontWeight: '700',
              }}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Record History Slide-Over Drawer */}
      {drawerRecord && (
        <div
          onClick={() => setDrawerRecord(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            zIndex: 9999,
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 'min(520px, 100vw)',
              height: '100%',
              background: 'var(--card-bg, #fff)',
              padding: '22px 24px',
              overflowY: 'auto',
              boxShadow: '-12px 0 32px rgba(0,0,0,0.18)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', paddingBottom: '14px', borderBottom: '1px solid var(--border-color)' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', color: '#7C3AED' }}>
                  Full Record History Timeline
                </div>
                <h3 style={{ margin: '4px 0 0', fontSize: '17px', fontWeight: '800', color: 'var(--text-primary)' }}>
                  {drawerRecord.recordLabel || drawerRecord.recordId}
                </h3>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Module: <strong>{drawerRecord.module}</strong> {drawerRecord.subModule ? `· ${drawerRecord.subModule}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerRecord(null)}
                style={{
                  border: '1px solid var(--border-color)',
                  background: 'transparent',
                  borderRadius: '8px',
                  width: '32px',
                  height: '32px',
                  cursor: 'pointer',
                  fontSize: '15px',
                  color: 'var(--text-primary)',
                }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div style={{ marginTop: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {drawerLoading ? (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '8px' }}></i>
                  Loading record timeline...
                </div>
              ) : (
                drawerHistory.map((item) => {
                  const badge = getActionBadge(item.action);
                  return (
                    <div
                      key={item.id}
                      style={{
                        border: '1px solid var(--border-color)',
                        borderLeft: `4px solid ${badge.color}`,
                        borderRadius: '12px',
                        padding: '12px 14px',
                        background: 'var(--table-header-bg, #F8FAFC)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            padding: '2px 8px',
                            borderRadius: '999px',
                            fontSize: '11px',
                            fontWeight: '800',
                            background: badge.bg,
                            color: badge.color,
                          }}
                        >
                          {item.action}
                        </span>
                        <span style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                          {formatDateTime(item.performedAt)}
                        </span>
                      </div>
                      <div style={{ marginTop: '8px', fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)' }}>
                        {item.recordLabel}
                      </div>
                      <div style={{ marginTop: '4px', fontSize: '12px', color: '#6D28D9', fontWeight: '700' }}>
                        By: {item.performedBy}
                        {item.ipAddress ? ` · IP ${item.ipAddress}` : ''}
                      </div>
                      {(item.fieldChanged || item.oldValue || item.newValue) && (
                        <div style={{ marginTop: '8px', padding: '8px 10px', borderRadius: '8px', background: 'var(--card-bg, #fff)', fontSize: '12px', border: '1px solid var(--border-color)' }}>
                          {item.fieldChanged && <strong>{item.fieldChanged}: </strong>}
                          {item.oldValue && <span style={{ color: '#DC2626', textDecoration: 'line-through', marginRight: '6px' }}>{item.oldValue}</span>}
                          {item.oldValue && item.newValue && <span style={{ marginRight: '6px' }}>→</span>}
                          {item.newValue && <span style={{ color: '#059669', fontWeight: '700' }}>{item.newValue}</span>}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default OrgSystemsAuditLogs;
