import { notify } from '../../utils/notify';
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog } from '../../components';
import obeService from '../../services/obe.service';
import academicsService from '../../services/academics.service';

const FacultyPoSetup = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();
  const canManagePos = (() => {
    try {
      const user = JSON.parse(localStorage.getItem('unilms_user') || '{}');
      const role = String(user?.role || '').toUpperCase();
      if (role === 'CAMPUS_ADMIN' || role === 'ADMIN' || role === 'SUPER_ADMIN' || user?.isOrgAdmin) return true;
      const privs = JSON.parse(localStorage.getItem('unilms_privileges') || 'null');
      return Boolean(privs?.isHOD);
    } catch {
      return false;
    }
  })();

  const [programs, setPrograms] = useState([]);
  const [selectedProgram, setSelectedProgram] = useState('');
  const [outcomes, setOutcomes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingOutcome, setEditingOutcome] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);

  const [formData, setFormData] = useState({
    code: '',
    title: '',
    type: 'PO',
    description: '',
  });

  const loadInitial = async () => {
    setLoading(true);
    try {
      let progList = await academicsService.getPrograms();
      progList = Array.isArray(progList) ? progList : [];
      const storedPrivs = (() => {
        try { return JSON.parse(localStorage.getItem('unilms_privileges') || 'null'); } catch { return null; }
      })();
      if (window.location.pathname.includes('/faculty/') && storedPrivs?.departmentId) {
        const deptProgs = progList.filter((p) => p.departmentId === storedPrivs.departmentId || p.department?.id === storedPrivs.departmentId);
        if (deptProgs.length > 0) progList = deptProgs;
      }
      setPrograms(progList);
      if (progList.length > 0) {
        setSelectedProgram(progList[0].id);
      }
    } catch (e) {
      console.error('Failed to load programs:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitial();
  }, []);

  const loadPos = async (progId) => {
    if (!progId) return;
    setLoading(true);
    try {
      const poList = await obeService.getPos(progId);
      const formatted = (poList || []).map(o => ({
        ...o,
        type: o.type || (o.code?.toUpperCase().startsWith('PSO') ? 'PSO' : 'PO')
      })).sort((a, b) => {
        const aPrefix = a.code?.toUpperCase().startsWith('PSO') ? 'PSO' : 'PO';
        const bPrefix = b.code?.toUpperCase().startsWith('PSO') ? 'PSO' : 'PO';
        if (aPrefix !== bPrefix) return aPrefix === 'PO' ? -1 : 1;
        const aNum = parseInt(a.code.replace(/\D/g, ''), 10) || 0;
        const bNum = parseInt(b.code.replace(/\D/g, ''), 10) || 0;
        return aNum - bNum;
      });
      setOutcomes(formatted);
    } catch (e) {
      console.error('Failed to load POs:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedProgram) {
      loadPos(selectedProgram);
    }
  }, [selectedProgram]);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedOutcomes,
    totalItems
  } = useTablePagination(outcomes, 10);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleSeedStandard = async () => {
    if (!selectedProgram) return;
    const progObj = programs.find(p => p.id === selectedProgram);
    const progName = progObj ? `${progObj.name} (${progObj.code})` : 'this program';

    const confirmed = await confirm({
      title: 'Provision Discipline-Specific Outcomes',
      message: `Reset and align accredited standard outcomes for "${progName}"?`,
      details: [
        "Uses the standard list for the program's Accreditation Type (set on the Programs page), with the official wording saved by the Super Admin.",
        'Engineering: NBA SAR 2025 — PO1 to PO11.',
        'Only POs are replaced. Your PSOs are kept. Refused if any PO already has CO–PO mappings.',
      ],
      confirmText: 'Yes, Provision Standard Outcomes',
      variant: 'primary',
      icon: 'fa-solid fa-wand-magic-sparkles'
    });
    if (!confirmed) return;

    setLoading(true);
    try {
      const res = await obeService.seedStandardPos(selectedProgram, true);
      showToast(res.message || 'Standard accredited outcomes provisioned into database!');
      await loadPos(selectedProgram);
    } catch (err) {
      showToast('Error provisioning outcomes: ' + (err.response?.data?.message || err.message));
      await loadPos(selectedProgram);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenAdd = () => {
    setEditingOutcome(null);
    const currentPos = outcomes.filter(o => o.type === 'PO' || !o.code?.toUpperCase().startsWith('PSO'));
    setFormData({
      code: `PO${currentPos.length + 1}`,
      title: '',
      type: 'PO',
      description: '',
    });
    setIsAddModalOpen(true);
  };

  const handleEdit = (outcome) => {
    setEditingOutcome(outcome);
    setFormData({
      code: outcome.code || '',
      title: outcome.title || outcome.code || '',
      type: (outcome.type === 'PSO' || outcome.code?.toUpperCase().startsWith('PSO')) ? 'PSO' : 'PO',
      description: outcome.description || '',
    });
    setIsAddModalOpen(true);
  };

  const handleDelete = async (outcome) => {
    const confirmed = await confirm({
      title: 'Confirm Delete Outcome',
      message: `Permanently delete ${outcome.code} - ${outcome.title || outcome.description?.slice(0, 40)}?`,
      details: 'This will remove this outcome and any associated Course Outcome (CO-PO) matrix mappings for this program.',
      confirmText: 'Yes, Delete Outcome',
      variant: 'danger',
      icon: 'fa-solid fa-trash-can',
    });
    if (!confirmed) return;

    try {
      await obeService.deletePo(outcome.id);
      showToast(`Outcome ${outcome.code} deleted successfully.`);
      loadPos(selectedProgram);
    } catch (err) {
      notify('Failed to delete outcome: ' + (err.response?.data?.message || err.message));
    }
  };

  const handleSaveOutcome = async (e) => {
    e.preventDefault();
    if (!formData.code.trim() || !formData.description.trim() || !selectedProgram) return;

    try {
      if (editingOutcome) {
        await obeService.updatePo(editingOutcome.id, {
          code: formData.code.trim().toUpperCase(),
          title: formData.title.trim() || formData.code.trim().toUpperCase(),
          type: formData.type,
          description: formData.description.trim(),
        });
        showToast(`Outcome ${formData.code.trim().toUpperCase()} updated successfully!`);
      } else {
        await obeService.createPo({
          programId: selectedProgram,
          code: formData.code.trim().toUpperCase(),
          title: formData.title.trim() || formData.code.trim().toUpperCase(),
          type: formData.type,
          description: formData.description.trim(),
        });
        showToast(`Outcome ${formData.code.trim().toUpperCase()} created successfully!`);
      }

      setIsAddModalOpen(false);
      setEditingOutcome(null);
      loadPos(selectedProgram);
    } catch (err) {
      notify('Failed to save PO: ' + (err.response?.data?.message || err.message));
    }
  };

  const poCount = outcomes.filter(o => (o.type === 'PO' || o.code?.toUpperCase().startsWith('PO')) && !o.code?.toUpperCase().startsWith('PSO')).length;
  const psoCount = outcomes.filter(o => o.type === 'PSO' || o.code?.toUpperCase().startsWith('PSO')).length;

  return (
    <>
      <section className="view-section active">
        {toastMsg && (
          <div style={{ background: '#10B981', color: '#fff', padding: '12px 18px', borderRadius: '10px', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)', animation: 'fadeIn 0.3s' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '600', fontSize: '13px' }}>
              <i className="fa-solid fa-circle-check"></i>
              {toastMsg}
            </div>
            <button onClick={() => setToastMsg(null)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '13.5px' }}>
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>
        )}

        {/* Top Header Card */}
        <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '16px', padding: '22px 26px', marginBottom: '22px', boxShadow: '0 4px 20px rgba(0,0,0,0.03)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: 'var(--c-brand)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', boxShadow: '0 4px 14px rgba(124, 58, 237, 0.3)' }}>
              <i className="fa-solid fa-award"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 4px', letterSpacing: '-0.3px' }}>
                Program outcomes
              </h2>
              <div style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
                Configure Graduate Attributes, NBA Criteria 1
              </div>
            </div>
          </div>

          {canManagePos && (
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleSeedStandard}
                className="btn"
                style={{ padding: '10px 16px', fontSize: '13px', fontWeight: '700', borderRadius: '10px', background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)', border: '1px solid rgba(124, 58, 237, 0.25)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                title="Load the standard POs for this program's Accreditation Type (Engineering: NBA 2025, PO1–PO11). PSOs are added by the department."
              >
                <i className="fa-solid fa-wand-magic-sparkles"></i> Provision Standard POs
              </button>
              <button
                type="button"
                onClick={handleOpenAdd}
                className="btn btn-primary"
                style={{ padding: '10px 18px', fontSize: '13px', fontWeight: '700', borderRadius: '10px', background: 'var(--c-brand)', color: '#fff', border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
              >
                <i className="fa-solid fa-plus-circle"></i> Add Outcome
              </button>
            </div>
          )}
        </div>

        {/* Program Filter Card */}
        <div className="card" style={{ marginBottom: '20px', padding: '16px 20px', background: 'var(--c-surface)', borderRadius: '12px', border: '1px solid var(--border-color, var(--c-border))' }}>
          <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', marginBottom: '8px' }}>Select Academic Degree Program</label>
          <select
            value={selectedProgram}
            onChange={(e) => setSelectedProgram(e.target.value)}
            className="form-control"
            style={{ maxWidth: '600px', height: '42px', fontSize: '13.5px' }}
          >
            <option value="">-- Choose Program --</option>
            {programs.map(p => (
              <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
            ))}
          </select>
        </div>

        {/* Statistical Badges */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '20px' }}>
          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '10px', padding: '14px 18px' }}>
            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700' }}>NBA PROGRAM OUTCOMES</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-brand)' }}>{poCount} POs</div>
          </div>
          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '10px', padding: '14px 18px' }}>
            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700' }}>PROGRAM SPECIFIC (PSOs)</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: '#2563EB' }}>{psoCount} PSOs</div>
          </div>
        </div>

        {/* Outcomes Table */}
        <div className="card" style={{ padding: 0, borderRadius: '14px', border: '1px solid var(--border-color, var(--c-border))', background: 'var(--c-surface)', overflow: 'hidden' }}>
          <div className="table-responsive" style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', margin: 0 }}>
              <thead>
                <tr style={{ background: 'var(--c-surface-subtle)' }}>
                  <th style={{ padding: '14px 18px', fontSize: '12px', width: '100px' }}>Code</th>
                  <th style={{ padding: '14px 18px', fontSize: '12px', width: '100px' }}>Type</th>
                  <th style={{ padding: '14px 18px', fontSize: '12px' }}>Description / Graduate Attribute</th>
                  {canManagePos && <th style={{ padding: '14px 18px', fontSize: '12px', width: '100px', textAlign: 'center' }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <TableSkeletonLoader columns={canManagePos ? 4 : 3} rows={5} />
                ) : paginatedOutcomes.length > 0 ? (
                  paginatedOutcomes.map((o) => {
                    const isPso = (o.type === 'PSO' || o.code?.toUpperCase().startsWith('PSO'));
                    const outcomeType = isPso ? 'PSO' : 'PO';
                    return (
                      <tr key={o.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '14px 18px', fontWeight: '700', color: isPso ? '#2563EB' : '#7C3AED' }}>{o.code}</td>
                        <td style={{ padding: '14px 18px' }}>
                          <span className="badge" style={{
                            background: isPso ? '#DBEAFE' : '#EDE9FE',
                            color: isPso ? '#1E40AF' : '#6D28D9',
                            padding: '4px 8px',
                            borderRadius: '4px',
                            fontSize: '12px',
                            fontWeight: '700'
                          }}>
                            {outcomeType}
                          </span>
                        </td>
                        <td style={{ padding: '14px 18px', fontSize: '13px', color: 'var(--c-text)' }}>
                          {o.title && o.title !== o.code && (
                            <strong style={{ display: 'block', color: 'var(--c-text-strong)', marginBottom: '2px' }}>{o.title}</strong>
                          )}
                          {o.description}
                        </td>
                        {canManagePos && (
                          <td style={{ padding: '14px 18px', textAlign: 'center' }}>
                            <div style={{ display: 'inline-flex', gap: '8px' }}>
                              <button
                                type="button"
                                className="btn-icon"
                                onClick={() => handleEdit(o)}
                                title="Edit Outcome"
                                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--c-text-muted)' }}
                              >
                                <i className="fa-solid fa-pen"></i>
                              </button>
                              <button
                                type="button"
                                className="btn-icon text-danger"
                                onClick={() => handleDelete(o)}
                                title="Delete Outcome"
                                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--c-danger-fg)' }}
                              >
                                <i className="fa-solid fa-trash"></i>
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={canManagePos ? 4 : 3} style={{ textAlign: 'center', padding: '28px', color: 'var(--c-text-muted)' }}>
                      No program outcomes configured yet for this program.{canManagePos ? " Click 'Add Outcome' above." : ''}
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
            itemName="outcomes"
          />
        </div>

        {/* Add Outcome Slide-Over Drawer */}
        {isAddModalOpen && (
          <div
            id="poDrawerOverlay"
            onClick={(e) => {
              if (e.target.id === 'poDrawerOverlay') setIsAddModalOpen(false);
            }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.65)',
              backdropFilter: 'blur(4px)',
              zIndex: 9999,
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'stretch',
            }}
          >
            <div
              style={{
                width: 'min(500px, 100vw)',
                height: '100vh',
                background: 'var(--c-surface)',
                boxShadow: '-12px 0 40px rgba(0, 0, 0, 0.25)',
                display: 'flex',
                flexDirection: 'column',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <form onSubmit={handleSaveOutcome} style={{ display: 'flex', flexDirection: 'column', height: '100%', margin: 0 }}>
                <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--c-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(124, 58, 237, 0.12)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
                      <i className="fa-solid fa-award"></i>
                    </div>
                    <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                      {editingOutcome ? 'Edit Program Outcome' : 'Add Program Outcome'}
                    </h3>
                  </div>
                  <button type="button" onClick={() => setIsAddModalOpen(false)} style={{ background: 'none', border: 'none', fontSize: '18px', color: 'var(--c-text-muted)', cursor: 'pointer' }}>
                    &times;
                  </button>
                </div>

                <div style={{ padding: '18px', flex: 1, overflowY: 'auto' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '16px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', marginBottom: '6px' }}>Outcome Code</label>
                      <input
                        type="text"
                        placeholder="PO1 or PSO1"
                        value={formData.code}
                        onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                        className="form-control"
                        required
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', marginBottom: '6px' }}>Type</label>
                      <select
                        value={formData.type}
                        onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                        className="form-control"
                      >
                        <option value="PO">Program Outcome (PO)</option>
                        <option value="PSO">Program Specific (PSO)</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ marginBottom: '16px' }}>
                    <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', marginBottom: '6px' }}>Outcome Title / Competency Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Engineering Knowledge, Problem Analysis..."
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      className="form-control"
                    />
                  </div>

                  <div style={{ marginBottom: '18px' }}>
                    <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', marginBottom: '6px' }}>Graduate Attribute Description</label>
                    <textarea
                      rows={5}
                      placeholder="Describe engineering knowledge, problem analysis or specific competency..."
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      className="form-control"
                      required
                    />
                  </div>
                </div>

                <div style={{ padding: '16px 24px', borderTop: '1px solid var(--c-border)', background: 'var(--c-surface-subtle)', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="btn btn-outline"
                    style={{ padding: '9px 18px', borderRadius: '8px', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    style={{ padding: '9px 20px', borderRadius: '8px', background: 'var(--c-brand)', color: '#fff', border: 'none', fontWeight: '700', cursor: 'pointer' }}
                  >
                    {editingOutcome ? 'Update Outcome' : 'Save Outcome'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </section>
      <ConfirmDialog />
    </>
  );
};

export default FacultyPoSetup;
