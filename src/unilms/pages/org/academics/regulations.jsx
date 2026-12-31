import React, { useState, useEffect, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../../components';
import academicsService from '../../../services/academics.service';
import { notify, confirmDialog, promptText } from '../../../utils/notify';
import apiClient from '../../../services/api';

const OrgAcademicsRegulations = () => {
  const location = useLocation();

  // URL Hash synchronization (#active | #archived)
  const getTabFromHash = () => {
    const hash = window.location.hash.replace('#', '').toLowerCase();
    return hash === 'archived' ? 'archived' : 'active';
  };

  const [regulations, setRegulations] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [programId, setProgramId] = useState('');
  const [gradeScale, setGradeScale] = useState('10_POINT');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(getTabFromHash);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [startYear, setStartYear] = useState(new Date().getFullYear());
  const [totalCredits, setTotalCredits] = useState(160);
  const [passPercentage, setPassPercentage] = useState(40.0);
  const [yearEndCreditRulePct, setYearEndCreditRulePct] = useState('');
  const [maxBacklogsToPromote, setMaxBacklogsToPromote] = useState('');
  const [detainedPolicy, setDetainedPolicy] = useState('JUNIOR_BATCH');
  const [attMin, setAttMin] = useState('');
  const [attCond, setAttCond] = useState('');
  const [attOd, setAttOd] = useState('');
  // Result rules (internal + external). Defaults follow common AICTE / UGC practice.
  const [internalWeightPct, setInternalWeightPct] = useState(40);
  const [internalMethod, setInternalMethod] = useState('AVERAGE');
  const [internalBestOf, setInternalBestOf] = useState(2);
  const [minExternalPct, setMinExternalPct] = useState(35);
  const [minInternalPct, setMinInternalPct] = useState(0);
  const [revaluationRule, setRevaluationRule] = useState('HIGHER');
  const [revaluationWindowDays, setRevaluationWindowDays] = useState(15);
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Sync state if user clicks browser back/forward or hash changes
  useEffect(() => {
    const currentHashTab = getTabFromHash();
    if (currentHashTab !== activeTab) {
      setActiveTab(currentHashTab);
    }
  }, [location.hash]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    window.location.hash = tab;
  };

  const loadRegulations = async () => {
    setLoading(true);
    try {
      const [data, progRes] = await Promise.all([
        academicsService.getRegulations(),
        academicsService.getPrograms().catch(() => []),
      ]);
      setPrograms(Array.isArray(progRes) ? progRes : progRes?.data || []);
      if (Array.isArray(data)) {
        setRegulations(data.map(r => ({
          ...r,
          is_active: r.status === 'active' ? 1 : 0,
          start_year: r.startYear,
          total_credits: r.totalCredits,
          pass_percentage: Number(r.passPercentage || 40),
        })));
      } else {
        setRegulations([]);
      }
    } catch (err) {
      console.error('Failed to load regulations:', err);
      setRegulations([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRegulations();
  }, []);

  const activeCount = useMemo(() => regulations.filter((r) => Boolean(r.is_active)).length, [regulations]);
  const archivedCount = useMemo(() => regulations.filter((r) => !r.is_active).length, [regulations]);

  const filteredRegulations = useMemo(() => {
    if (activeTab === 'archived') return regulations.filter((r) => !r.is_active);
    return regulations.filter((r) => Boolean(r.is_active));
  }, [regulations, activeTab]);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems,
    totalItems
  } = useTablePagination(filteredRegulations, 10);

  useEffect(() => {
    // Reset to page 1 on tab switch
    setCurrentPage(1);
  }, [activeTab]);

  const openAddModal = () => {
    setEditingId(null);
    setCode('');
    setName('');
    setStartYear(new Date().getFullYear());
    setTotalCredits(160);
    setPassPercentage(40.0);
    setYearEndCreditRulePct('');
    setMaxBacklogsToPromote('');
    setDetainedPolicy('JUNIOR_BATCH');
    setAttMin('');
    setAttCond('');
    setAttOd('');
    setInternalWeightPct(40);
    setInternalMethod('AVERAGE');
    setInternalBestOf(2);
    setMinExternalPct(35);
    setMinInternalPct(0);
    setRevaluationRule('HIGHER');
    setRevaluationWindowDays(15);
    setDescription('');
    setIsActive(true);
    setIsModalOpen(true);
  };

  const openEditModal = (reg) => {
    setEditingId(reg.id);
    setCode(reg.code || '');
    setName(reg.name);
    setStartYear(reg.start_year ?? reg.startYear);
    setTotalCredits(reg.total_credits ?? reg.totalCredits);
    setPassPercentage(reg.pass_percentage ?? reg.passPercentage);
    setYearEndCreditRulePct(reg.yearEndCreditRulePct ?? '');
    setMaxBacklogsToPromote(reg.maxBacklogsToPromote ?? '');
    setDetainedPolicy(reg.detainedPolicy || 'JUNIOR_BATCH');
    setAttMin(reg.attendanceThresholdPct ?? '');
    setAttCond(reg.condonationMinPct ?? '');
    setAttOd(reg.onDutyCapPct ?? '');
    setInternalWeightPct(reg.internalWeightPct ?? 40);
    setInternalMethod(reg.internalMethod || 'AVERAGE');
    setInternalBestOf(reg.internalBestOf ?? 2);
    setMinExternalPct(reg.minExternalPct !== undefined && reg.minExternalPct !== null ? Number(reg.minExternalPct) : 35);
    setMinInternalPct(reg.minInternalPct !== undefined && reg.minInternalPct !== null ? Number(reg.minInternalPct) : 0);
    setRevaluationRule(reg.revaluationRule || 'HIGHER');
    setRevaluationWindowDays(reg.revaluationWindowDays ?? 15);
    setDescription(reg.description || '');
    setIsActive(Boolean(reg.is_active));
    setIsModalOpen(true);
  };

  const handleCopy = async (reg) => {
    const newCode = await promptText(`New regulation code (copy of ${reg.code}). Subjects, COs and the CO-PO mapping are copied; existing batches stay on ${reg.code}.`, '');
    if (!newCode || !String(newCode).trim()) return;
    const newName = await promptText('Name of the new regulation', `${reg.name} (${String(newCode).trim().toUpperCase()})`);
    if (newName === null || newName === undefined) return;
    const defaultYear = String((Number(reg.start_year || reg.startYear || new Date().getFullYear())) + 1);
    const newStartYear = await promptText('Effective Start Year for the copied regulation', defaultYear);
    if (newStartYear === null || newStartYear === undefined) return;
    try {
      const res = await apiClient.post(`/academics/regulations/${reg.id}/clone`, {
        code: String(newCode).trim(),
        name: String(newName || '').trim(),
        startYear: Number(newStartYear) || Number(defaultYear),
      });
      notify(`Regulation ${res?.regulation?.code || newCode} created: ${res?.subjects ?? 0} subject(s), ${res?.courseOutcomes ?? 0} CO(s), ${res?.mappings ?? 0} CO-PO link(s) copied.`, 'success', 7000);
      await loadRegulations();
    } catch (err) {
      notify(err?.response?.data?.message || err.message || 'Could not copy the regulation.', 'error');
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
  };

  const toggleActiveStatus = async (id) => {
    const reg = regulations.find(r => r.id === id);
    if (!reg) return;
    const newStatus = reg.is_active ? 'archived' : 'active';
    try {
      await academicsService.updateRegulation(id, { status: newStatus });
      await loadRegulations();
    } catch (e) {
      notify('Failed to update status: ' + e.message, 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    if (Number(passPercentage) < 0 || Number(passPercentage) > 100) {
      notify('Pass percentage must be between 0% and 100%.', 'warning');
      return;
    }
    if (attMin !== '' && attCond !== '' && Number(attCond) >= Number(attMin)) {
      notify('Condonation minimum must be lower than the minimum attendance.', 'warning');
      return;
    }
    for (const [label, v] of [['Internal share', internalWeightPct], ['Minimum external %', minExternalPct], ['Minimum internal %', minInternalPct]]) {
      if (v === '' || Number(v) < 0 || Number(v) > 100) {
        notify(`${label} must be between 0 and 100.`, 'warning');
        return;
      }
    }
    if (internalMethod === 'BEST_OF' && (Number(internalBestOf) < 1 || Number(internalBestOf) > 10)) {
      notify('"Best of" must be between 1 and 10 tests.', 'warning');
      return;
    }
    if (Number(totalCredits) < 1) {
      notify('Total credits must be at least 1.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const derivedCode = code.trim().toUpperCase() || name.trim().split(' ')[0].toUpperCase();
      const payload = {
        code: derivedCode,
        name: name.trim(),
        programId: programId || null,
        gradeScaleJson: { scheme: gradeScale || '10_POINT' },
        startYear: Number(startYear),
        totalCredits: Number(totalCredits),
        passPercentage: Number(passPercentage),
        yearEndCreditRulePct: yearEndCreditRulePct !== '' ? Number(yearEndCreditRulePct) : null,
        maxBacklogsToPromote: maxBacklogsToPromote !== '' ? Number(maxBacklogsToPromote) : null,
        detainedPolicy: detainedPolicy || 'JUNIOR_BATCH',
        attendanceThresholdPct: attMin !== '' ? Number(attMin) : null,
        condonationMinPct: attCond !== '' ? Number(attCond) : null,
        onDutyCapPct: attOd !== '' ? Number(attOd) : null,
        internalWeightPct: Number(internalWeightPct),
        internalMethod,
        internalBestOf: Number(internalBestOf) || 2,
        minExternalPct: Number(minExternalPct),
        minInternalPct: Number(minInternalPct),
        revaluationRule,
        revaluationWindowDays: Number(revaluationWindowDays) || 0,
        description: description.trim() || 'Standard statutory curriculum policy.',
        status: isActive ? 'active' : 'archived',
      };

      if (editingId) {
        await academicsService.updateRegulation(editingId, payload);
      } else {
        await academicsService.createRegulation(payload);
      }

      await loadRegulations();
      closeModal();
    } catch (err) {
      notify(err?.response?.data?.message || err.message || 'Error saving regulation', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    const ok = await confirmDialog({
      title: 'Delete regulation',
      message: 'Delete this academic regulation? Only do this if no batches or students are linked to it.',
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (ok) {
      try {
        await academicsService.deleteRegulation(id);
        await loadRegulations();
      } catch (err) {
        notify(err?.response?.data?.message || err.message || 'Error deleting regulation', 'error');
      }
    }
  };

  return (
    <>
      <section className="view-section active">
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
                background: 'linear-gradient(135deg, #0284C7, #0369A1)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                boxShadow: '0 4px 14px rgba(2, 132, 199, 0.3)'
              }}
            >
              <i className="fa-solid fa-scroll"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Regulations
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Regulations, credits and grading rules.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button 
              className="btn btn-primary" 
              onClick={openAddModal} 
              style={{ background: 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)', color: '#fff', border: 'none', padding: '10px 18px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '8px', boxShadow: '0 4px 14px rgba(2, 132, 199, 0.25)', whiteSpace: 'nowrap', cursor: 'pointer' }}
            >
              <i className="fa-solid fa-plus"></i>
              <span>Add Regulation</span>
            </button>
            <Link 
              to="/unilms/org/academics/dashboard" 
              className="btn btn-outline"
              style={{ background: 'var(--card-bg, #fff)', padding: '10px 18px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-arrow-left"></i>
              <span>Academics Home</span>
            </Link>
          </div>
        </div>

        {/* Tab Navigation Ribbon for Active vs Archived Regulations */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            marginBottom: '16px',
            borderBottom: '1px solid var(--border-color, var(--c-border))',
            paddingBottom: '8px',
          }}
        >
          <button
            type="button"
            onClick={() => handleTabChange('active')}
            style={{
              border: 'none',
              background: activeTab === 'active' ? '#0284C7' : 'transparent',
              color: activeTab === 'active' ? '#ffffff' : '#64748b',
              padding: '8px 16px',
              borderRadius: '8px',
              fontWeight: '700',
              fontSize: '13px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              transition: 'all 0.15s ease',
            }}
          >
            <i className="fa-solid fa-circle-check" style={{ fontSize: '12px' }}></i>
            <span>Active Regulations</span>
            <span
              style={{
                background: activeTab === 'active' ? 'rgba(255, 255, 255, 0.25)' : '#e2e8f0',
                color: activeTab === 'active' ? '#ffffff' : '#475569',
                padding: '2px 8px',
                borderRadius: '12px',
                fontSize: '12px',
                fontWeight: '700',
              }}
            >
              {activeCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('archived')}
            style={{
              border: 'none',
              background: activeTab === 'archived' ? '#64748b' : 'transparent',
              color: activeTab === 'archived' ? '#ffffff' : '#64748b',
              padding: '8px 16px',
              borderRadius: '8px',
              fontWeight: '700',
              fontSize: '13px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              transition: 'all 0.15s ease',
            }}
          >
            <i className="fa-solid fa-box-archive" style={{ fontSize: '12px' }}></i>
            <span>Archived (Closed Batches)</span>
            <span
              style={{
                background: activeTab === 'archived' ? 'rgba(255, 255, 255, 0.25)' : '#e2e8f0',
                color: activeTab === 'archived' ? '#ffffff' : '#475569',
                padding: '2px 8px',
                borderRadius: '12px',
                fontSize: '12px',
                fontWeight: '700',
              }}
            >
              {archivedCount}
            </span>
          </button>
        </div>

        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Regulation Title / Code</th>
                <th>Effective Year</th>
                <th>Graduation Credits</th>
                <th>Minimum Pass %</th>
                <th>Policy Summary</th>
                <th>Status</th>
                <th style={{ textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={7} rows={pageSize || 4} />
              ) : paginatedItems.length > 0 ? (
                paginatedItems.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {r.code && <span className="badge bg-light text-dark border" style={{ fontWeight: '700' }}>{r.code}</span>}
                        <strong>{r.name}</strong>
                      </div>
                    </td>
                    <td>
                      <span
                        className="badge"
                        style={{
                          background: 'rgba(79, 70, 229, 0.1)',
                          color: 'var(--c-brand)',
                          fontWeight: '700',
                        }}
                      >
                        {r.start_year}
                      </span>
                    </td>
                    <td>
                      <strong>{r.total_credits} Credits</strong>
                    </td>
                    <td>{r.pass_percentage}%</td>
                    <td style={{ fontSize: '13px', color: 'var(--text-muted)', maxWidth: '300px' }}>
                      {r.description}
                    </td>
                    <td>
                      <span
                        className={`badge ${r.is_active ? 'badge-success' : 'badge-warning'}`}
                        style={{ fontWeight: '600', cursor: 'pointer', userSelect: 'none' }}
                        onClick={() => toggleActiveStatus(r.id)}
                        title="Click to toggle Active / Archived status"
                      >
                        <i className={`fa-solid ${r.is_active ? 'fa-circle-check' : 'fa-box-archive'} me-1`}></i>
                        {r.is_active ? 'Active' : 'Archived'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                        <button
                          type="button"
                          className="btn-icon text-primary"
                          onClick={() => openEditModal(r)}
                          title="Edit Regulation"
                          style={{
                            border: 'none',
                            background: 'rgba(2, 132, 199, 0.08)',
                            color: '#0284C7',
                            width: '32px',
                            height: '32px',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <i className="fa-solid fa-pen-to-square"></i>
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => handleCopy(r)}
                          title="Copy to a new regulation (rules, subjects, COs, CO-PO mapping)"
                          style={{
                            border: 'none',
                            background: 'rgba(13, 148, 136, 0.08)',
                            color: '#0D9488',
                            width: '32px',
                            height: '32px',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <i className="fa-solid fa-copy"></i>
                        </button>
                        <button
                          type="button"
                          className="btn-icon text-danger"
                          onClick={() => handleDelete(r.id)}
                          title="Delete Regulation"
                          style={{
                            border: 'none',
                            background: 'rgba(239, 68, 68, 0.08)',
                            color: 'var(--c-danger-fg)',
                            width: '32px',
                            height: '32px',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <i
                        className={`fa-solid ${
                          activeTab === 'archived'
                            ? 'fa-box-archive'
                            : activeTab === 'active'
                            ? 'fa-circle-check'
                            : 'fa-scroll'
                        }`}
                        style={{ fontSize: '28px', opacity: 0.4, marginBottom: '4px' }}
                      ></i>
                      <strong style={{ fontSize: '13.5px', color: 'var(--c-text-strong)' }}>
                        {activeTab === 'archived'
                          ? 'No Archived Regulations'
                          : activeTab === 'active'
                          ? 'No Active Regulations Found'
                          : 'No Academic Regulations Defined'}
                      </strong>
                      <span style={{ fontSize: '12.5px', color: 'var(--c-text-muted)' }}>
                        {activeTab === 'archived'
                          ? 'When older batch curriculums are closed or retired, they appear safely archived here.'
                          : activeTab === 'active'
                          ? 'Click "+ Add Regulation" to configure an active curriculum policy for current students.'
                          : 'Click "+ Add Regulation" to begin defining autonomous institutional policies.'}
                      </span>
                    </div>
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
          itemName="regulations"
        />
      </section>

      {/* Modal Drawer (Right-Side Slide-Over) */}
      {isModalOpen && (
        <div
          className="drawer-overlay active"
          id="regModal"
          onClick={(e) => {
            if (e.target.id === 'regModal') closeModal();
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'stretch',
            animation: 'unilmsFadeIn 0.2s ease',
          }}
        >
          <div
            className="drawer-content"
            style={{
              width: 'min(540px, 100vw)',
              height: '100vh',
              background: 'var(--c-surface)',
              boxShadow: '-12px 0 40px rgba(0, 0, 0, 0.25)',
              borderLeft: '1px solid var(--c-border)',
              display: 'flex',
              flexDirection: 'column',
              animation: 'unilmsSlideRight 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
              overflow: 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', height: '100%', margin: 0 }}>
              <div
                className="drawer-header"
                style={{
                  padding: '18px 24px',
                  borderBottom: '1px solid var(--c-border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'var(--c-surface)',
                  color: 'var(--c-text-strong)',
                  flexShrink: 0,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(124, 58, 237, 0.12)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
                    <i className="fa-solid fa-scroll"></i>
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                      {editingId ? 'Edit Academic Regulation' : 'Add Academic Regulation'}
                    </h3>
                    <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--c-text-muted)' }}>
                      {editingId ? 'Modify curriculum parameters & active status' : 'Configure curriculum structure, grading criteria & credit caps'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={closeModal}
                  style={{
                    background: 'rgba(0, 0, 0, 0.05)',
                    border: 'none',
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    fontSize: '14px',
                    color: 'var(--c-text-muted)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              <div className="drawer-body" style={{ padding: '18px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: '14px' }}>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                      Code <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                    </label>
                    <input
                      type="text"
                      name="code"
                      className="form-control"
                      required
                      placeholder="e.g. R24, R26, CBCS"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                    />
                  </div>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                      Regulation Title <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                    </label>
                    <input
                      type="text"
                      name="name"
                      className="form-control"
                      required
                      placeholder="e.g. Curriculum & Evaluation Regulation 2026"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                      Effective Start Year <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                    </label>
                    <input
                      type="number"
                      name="start_year"
                      className="form-control"
                      required
                      value={startYear}
                      onChange={(e) => setStartYear(e.target.value)}
                    />
                  </div>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                      Graduation Credits <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                    </label>
                    <input
                      type="number"
                      name="total_credits"
                      className="form-control"
                      required
                      value={totalCredits}
                      onChange={(e) => setTotalCredits(e.target.value)}
                    />
                  </div>
                </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                      Overall pass % (internal + external)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      name="pass_percentage"
                      className="form-control"
                      value={passPercentage}
                      onChange={(e) => setPassPercentage(e.target.value)}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                        Program (Optional)
                      </label>
                      <select
                        className="form-control"
                        value={programId}
                        onChange={(e) => setProgramId(e.target.value)}
                      >
                        <option value="">All Programs (College-wide)</option>
                        {programs.map((p) => (
                          <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                        Grade Scale
                      </label>
                      <select
                        className="form-control"
                        value={gradeScale}
                        onChange={(e) => setGradeScale(e.target.value)}
                      >
                        <option value="10_POINT">10-Point CGPA (O / A+ / A / B+ / B / C / P / F)</option>
                        <option value="7_POINT">7-Point Scale</option>
                        <option value="4_POINT">4-Point GPA</option>
                        <option value="PERCENTAGE">Percentage Only</option>
                      </select>
                    </div>
                  </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                    Regulation Summary &amp; Details
                  </label>
                  <textarea
                    name="description"
                    className="form-control"
                    rows="3"
                    placeholder="Overview of grading scales, promotion rules, detention criteria..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  ></textarea>
                </div>

                <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', fontSize: '12.5px', color: 'var(--c-text)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontWeight: '700', color: 'var(--c-text-strong)' }}>
                    <i className="fa-solid fa-graduation-cap me-1" style={{ color: 'var(--c-brand)' }}></i> Optional Promotion Rules (Per Regulation)
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '4px', fontWeight: '600', fontSize: '12px' }}>
                        Year-End Credit Rule (% cleared)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        placeholder="None (leave blank)"
                        className="form-control"
                        value={yearEndCreditRulePct}
                        onChange={(e) => setYearEndCreditRulePct(e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '4px', fontWeight: '600', fontSize: '12px' }}>
                        Max Backlogs to Promote
                      </label>
                      <input
                        type="number"
                        min="0"
                        placeholder="No limit (leave blank)"
                        className="form-control"
                        value={maxBacklogsToPromote}
                        onChange={(e) => setMaxBacklogsToPromote(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '4px', fontWeight: '600', fontSize: '12px' }}>
                      Detained Students Policy
                    </label>
                    <select
                      className="form-control"
                      value={detainedPolicy === 'SAME_BATCH' ? 'JUNIOR_BATCH' : detainedPolicy}
                      onChange={(e) => setDetainedPolicy(e.target.value)}
                    >
                      <option value="JUNIOR_BATCH">Re-join junior batch next year (Default)</option>
                    </select>
                  </div>
                </div>

                <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', fontSize: '12.5px', color: 'var(--c-text)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ fontWeight: '700', color: 'var(--c-text-strong)' }}>
                    <i className="fa-solid fa-sliders me-1" style={{ color: '#0284C7' }}></i> Institutional Attendance &amp; CIE/SEE Rules
                  </div>
                  <div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', margin: '4px 0 6px' }}>
                      <div>
                        <label style={{ display: 'block', fontWeight: '600', fontSize: '12px', marginBottom: '3px' }}>Minimum attendance %</label>
                        <input type="number" min="0" max="100" step="0.5" className="form-control" placeholder="College rule" value={attMin} onChange={(e) => setAttMin(e.target.value)} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontWeight: '600', fontSize: '12px', marginBottom: '3px' }}>Condonation minimum %</label>
                        <input type="number" min="0" max="100" step="0.5" className="form-control" placeholder="College rule" value={attCond} onChange={(e) => setAttCond(e.target.value)} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontWeight: '600', fontSize: '12px', marginBottom: '3px' }}>On-duty cap %</label>
                        <input type="number" min="0" max="100" step="0.5" className="form-control" placeholder="College rule" value={attOd} onChange={(e) => setAttOd(e.target.value)} />
                      </div>
                    </div>
                    <div style={{ marginBottom: '4px' }}>Leave blank to use the college rule. Set these when this regulation needs its own rule (e.g. 80% for B.Pharm).</div>
                    The college-wide attendance rule is configured in{' '}
                    <Link to="/unilms/org/systems/settings" style={{ color: '#0284C7', fontWeight: '700', textDecoration: 'underline' }}>
                      Systems &rarr; Settings
                    </Link>
                    , and CIE/SEE targets &amp; weightage in{' '}
                    <Link to="/unilms/org/obe/targets_setup" style={{ color: '#0284C7', fontWeight: '700', textDecoration: 'underline' }}>
                      OBE &rarr; Targets &amp; Thresholds
                    </Link>.
                  </div>
                </div>

                <div style={{ padding: '12px 14px', borderRadius: '10px', background: '#F0FDF4', border: '1px solid #BBF7D0', fontSize: '12.5px', color: '#14532D', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ fontWeight: '700' }}>
                    <i className="fa-solid fa-calculator me-1"></i> Result rules (internal + external)
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                    <div>
                      <label style={{ display: 'block', fontWeight: '600', fontSize: '12px', marginBottom: '3px' }}>Internal share (of 100)</label>
                      <input type="number" min="0" max="100" className="form-control" value={internalWeightPct} onChange={(e) => setInternalWeightPct(e.target.value)} />
                      <div style={{ fontSize: '12px', marginTop: '2px' }}>External = {Math.max(0, 100 - Number(internalWeightPct || 0))}. Use 0 when the university gives the final marks.</div>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontWeight: '600', fontSize: '12px', marginBottom: '3px' }}>Internal marks from tests</label>
                      <select className="form-control" value={internalMethod} onChange={(e) => setInternalMethod(e.target.value)}>
                        <option value="AVERAGE">Average of all internal tests</option>
                        <option value="BEST_OF">Best of N tests</option>
                        <option value="WEIGHTED">By each test's weightage (tests + assignments)</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontWeight: '600', fontSize: '12px', marginBottom: '3px' }}>Best of (N tests)</label>
                      <input type="number" min="1" max="10" className="form-control" value={internalBestOf} disabled={internalMethod !== 'BEST_OF'} onChange={(e) => setInternalBestOf(e.target.value)} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontWeight: '600', fontSize: '12px', marginBottom: '3px' }}>Minimum in external exam %</label>
                      <input type="number" min="0" max="100" step="0.5" className="form-control" value={minExternalPct} onChange={(e) => setMinExternalPct(e.target.value)} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontWeight: '600', fontSize: '12px', marginBottom: '3px' }}>Minimum in internals %</label>
                      <input type="number" min="0" max="100" step="0.5" className="form-control" value={minInternalPct} onChange={(e) => setMinInternalPct(e.target.value)} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontWeight: '600', fontSize: '12px', marginBottom: '3px' }}>Revaluation</label>
                      <select className="form-control" value={revaluationRule} onChange={(e) => setRevaluationRule(e.target.value)}>
                        <option value="HIGHER">Keep the higher of old and new marks</option>
                        <option value="REPLACE">New marks replace old (can go down)</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontWeight: '600', fontSize: '12px', marginBottom: '3px' }}>Days to apply for revaluation</label>
                      <input type="number" min="0" max="180" className="form-control" value={revaluationWindowDays} onChange={(e) => setRevaluationWindowDays(e.target.value)} />
                    </div>
                  </div>
                  <div style={{ fontSize: '12px' }}>
                    A subject is passed when the external exam is at least {minExternalPct || 0}% and internal + external together reach the overall pass % ({passPercentage || 0}%).
                    Only end-semester (regular) and supplementary exams count for results and CGPA; a supplementary exam re-tests only the external part and the student keeps their internal marks.
                    When a subject has no internal marks, the external exam alone decides the result.
                  </div>
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label style={{ fontSize: '13px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      name="is_active"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                    />
                    Set as Active Curriculum Policy
                  </label>
                </div>
              </div>

              <div
                className="drawer-footer"
                style={{
                  padding: '16px 24px',
                  borderTop: '1px solid var(--c-border)',
                  background: 'var(--c-surface-subtle)',
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '10px',
                  flexShrink: 0,
                }}
              >
                <button type="button" className="btn btn-outline" onClick={closeModal}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{
                    background: 'var(--c-brand)',
                    color: '#fff',
                    border: 'none',
                    padding: '8px 18px',
                    borderRadius: '8px',
                    fontWeight: '700',
                  }}
                >
                  {editingId ? 'Update Regulation' : 'Save Regulation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default OrgAcademicsRegulations;