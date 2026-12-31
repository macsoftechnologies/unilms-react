import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog } from '../../../components';
import academicsService from '../../../services/academics.service';
import obeService from '../../../services/obe.service';
import apiClient from '../../../services/api';
import { notify } from '../../../utils/notify';

const DEFAULT_DEGREE_STREAMS = [
  { id: 'UG', code: 'UG', name: 'Undergraduate (UG)', examples: 'B.Pharm, B.Tech', defaultDuration: 4, active: true },
  { id: 'Degree', code: 'Degree', name: 'General Degree', examples: 'B.Sc, B.Com, B.A, BBA', defaultDuration: 3, active: true },
  { id: 'PG', code: 'PG', name: 'Postgraduate (PG)', examples: 'M.Pharm, M.Tech, MBA, MCA, M.Sc', defaultDuration: 2, active: true },
  { id: 'PharmD', code: 'PharmD', name: 'Doctor of Pharmacy (Pharm.D)', examples: 'Clinical Pharmacy', defaultDuration: 6, active: true },
  { id: 'Diploma', code: 'Diploma', name: 'Diploma / Polytechnic', examples: 'D.Pharm, Polytechnic', defaultDuration: 2, active: true }
];

const sortOutcomesNatural = (list) => {
  if (!Array.isArray(list)) return [];
  return [...list].sort((a, b) => {
    const aPrefix = a.code?.toUpperCase().startsWith('PSO') ? 'PSO' : 'PO';
    const bPrefix = b.code?.toUpperCase().startsWith('PSO') ? 'PSO' : 'PO';
    if (aPrefix !== bPrefix) return aPrefix === 'PO' ? -1 : 1;
    const aNum = parseInt(a.code.replace(/\D/g, ''), 10) || 0;
    const bNum = parseInt(b.code.replace(/\D/g, ''), 10) || 0;
    return aNum - bNum;
  });
};

export const ACCREDITATION_TYPE_OPTIONS = [
  { value: 'ENGINEERING', label: 'Engineering (NBA) — B.Tech, B.E., M.Tech, Diploma Engg.' },
  { value: 'MANAGEMENT', label: 'Management — MBA, PGDM, BBA' },
  { value: 'PHARMACY', label: 'Pharmacy — B.Pharm, M.Pharm, Pharm.D, D.Pharm' },
  { value: 'COMPUTER_APPLICATIONS', label: 'Computer Applications — MCA, BCA' },
  { value: 'ARCHITECTURE', label: 'Architecture — B.Arch' },
  { value: 'GENERAL', label: 'General (UGC / NAAC) — B.Sc, B.Com, B.A' },
];

const FRAMEWORK_LABELS = {
  ENGINEERING: 'NBA 2025 Engineering Framework (PO1–PO11 + PSOs by department)',
  MANAGEMENT: 'Management Framework (POs + PSOs by department)',
  PHARMACY: 'Pharmacy Framework (POs + PSOs by department)',
  COMPUTER_APPLICATIONS: 'Computer Applications Framework (POs + PSOs by department)',
  ARCHITECTURE: 'Architecture Framework (POs + PSOs by department)',
  GENERAL: 'UGC / NAAC Framework (POs + PSOs by department)',
};

const getFrameworkLabel = (prog) => {
  if (!prog) return 'OBE Accreditation Framework';
  if (prog.accreditationType && FRAMEWORK_LABELS[prog.accreditationType]) return FRAMEWORK_LABELS[prog.accreditationType];
  const text = `${prog.code || ''} ${prog.name || ''} ${prog.type || ''} ${prog.dept_name || ''}`.toUpperCase();
  if (text.includes('MBA') || text.includes('PGDM') || text.includes('MANAGEMENT') || text.includes('BBA') || text.includes('BUSINESS')) {
    return 'Management Framework (8 POs + PSOs by department)';
  }
  if (text.includes('PHARM') || text.includes('PHARMA')) {
    return 'NBA Pharmacy Framework (11 POs + PSOs by department)';
  }
  if (text.includes('B.COM') || text.includes('BCOM') || text.includes('M.COM') || text.includes('B.A') || text.includes('ARTS') || text.includes('COMMERCE')) {
    return 'UGC / NAAC Framework (6 POs + PSOs by department)';
  }
  return 'NBA 2025 Engineering Framework (11 POs + PSOs by department)';
};

const COMMON_BRANCHES_BY_DEGREE = {
  BTECH: ['Computer Science and Engineering', 'Electronics and Communication Engineering', 'Electrical and Electronics Engineering', 'Mechanical Engineering', 'Civil Engineering', 'Information Technology', 'Artificial Intelligence & Machine Learning', 'Data Science'],
  BE: ['Computer Science and Engineering', 'Electronics and Communication Engineering', 'Electrical and Electronics Engineering', 'Mechanical Engineering', 'Civil Engineering'],
  MTECH: ['Computer Science and Engineering', 'VLSI Design', 'Power Systems', 'Structural Engineering', 'Thermal Engineering'],
  ME: ['Computer Science and Engineering', 'VLSI Design', 'Power Systems', 'Structural Engineering'],
  DIPENG: ['Computer Engineering', 'Electronics Engineering', 'Electrical Engineering', 'Mechanical Engineering', 'Civil Engineering'],
  MPHARM: ['Pharmaceutics', 'Pharmacology', 'Pharmaceutical Chemistry', 'Pharmaceutical Analysis'],
};

const OrgAcademicsPrograms = () => {
  // Enterprise Confirmation Dialog Hook
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const [programs, setPrograms] = useState([]);
  const [departments, setDepartments] = useState([]);
  // Degree streams are platform master data published by the Super Admin
  // (Super Admin → Settings → Master Data), read from the database.
  // Built-in defaults are used only until the Super Admin has published a list.
  const [degreeStreams, setDegreeStreams] = useState(DEFAULT_DEGREE_STREAMS);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [deptId, setDeptId] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState('UG');
  const [durationYears, setDurationYears] = useState(4);
  const [termType, setTermType] = useState('SEMESTER');
  const [accreditationType, setAccreditationType] = useState('ENGINEERING');
  const [sanctionedIntake, setSanctionedIntake] = useState('');
  // Degree catalogue: Department → Degree → Branch; the rest is filled in from the degree.
  const [degreeCatalog, setDegreeCatalog] = useState([]);
  const [degreeCode, setDegreeCode] = useState(''); // '' = not chosen, 'OTHER' = manual form
  const [allowOtherDegree, setAllowOtherDegree] = useState(true);
  const [originalDegreeCode, setOriginalDegreeCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [overrideTerms, setOverrideTerms] = useState(false);
  const [codeTouched, setCodeTouched] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [progs, depts] = await Promise.all([
        academicsService.getPrograms(),
        academicsService.getDepartments(),
      ]);
      setPrograms(Array.isArray(progs) ? progs.map(p => ({
        ...p,
        dept_name: p.department?.name || '—',
        duration_years: p.durationYears || 4,
        type: p.type || 'UG',
        pos: (p.programOutcomes && p.programOutcomes.length > 0)
          ? sortOutcomesNatural(p.programOutcomes.map(po => ({
              code: po.code,
              title: po.title || po.statement || po.code,
              desc: po.description || po.desc || po.title || ''
            })))
          : sortOutcomesNatural(Array.isArray(p.pos) ? p.pos : [])
      })) : []);

      if (Array.isArray(depts)) {
        setDepartments(depts);
        if (depts.length > 0 && !deptId) setDeptId(depts[0].id);
      }
    } catch (e) {
      console.warn('Backend fetch failed for programs:', e.message);
      setPrograms([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const [selectedProgForPo, setSelectedProgForPo] = useState(null);
  const [isPoModalOpen, setIsPoModalOpen] = useState(false);

  // AC1: sanctioned intake per academic year
  const [intakeProg, setIntakeProg] = useState(null);
  const [intakeYears, setIntakeYears] = useState([]);
  const [intakeValues, setIntakeValues] = useState({});
  const [intakeSaving, setIntakeSaving] = useState(false);

  const openIntake = async (prog) => {
    setIntakeProg(prog);
    const values = {};
    (prog.intakes || []).forEach((i) => { values[i.academicYear] = String(i.sanctionedIntake); });
    setIntakeValues(values);
    try {
      const yrs = await academicsService.getAcademicYears();
      setIntakeYears(Array.isArray(yrs) ? yrs : (yrs?.data || []));
    } catch {
      setIntakeYears([]);
    }
  };

  const saveIntake = async () => {
    if (!intakeProg) return;
    setIntakeSaving(true);
    try {
      await academicsService.saveProgramIntakes(
        intakeProg.id,
        intakeYears.map((y) => ({ academicYear: y.name, sanctionedIntake: intakeValues[y.name] ?? '' })),
      );
      notify(`Sanctioned intake saved for ${intakeProg.code}.`, 'success');
      setIntakeProg(null);
      await loadData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not save the intake.', 'error');
    } finally {
      setIntakeSaving(false);
    }
  };
  const [poLoading, setPoLoading] = useState(false);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedPrograms,
    totalItems
  } = useTablePagination(programs, 10);

  const fetchMasterStreams = async () => {
    try {
      const list = await apiClient.get('/tenants/master-data/degree_streams');
      if (Array.isArray(list) && list.length > 0) {
        setDegreeStreams(list);
        return list;
      }
    } catch (e) {
      console.warn('Could not load degree streams master data:', e.message);
    }
    return null;
  };

  useEffect(() => {
    fetchMasterStreams();
    apiClient.get('/tenants/master-data/degree_catalog')
      .then((list) => setDegreeCatalog(Array.isArray(list) ? list : (list?.data || [])))
      .catch(() => setDegreeCatalog([]));
    // Which degrees the platform administrator enabled for this college, and whether "Other" is allowed.
    apiClient.get('/tenants/master-data/degree_offer')
      .then((o) => setAllowOtherDegree(o?.allowOther !== false))
      .catch(() => setAllowOtherDegree(true));
  }, []);

  const selectedDegree = degreeCode && degreeCode !== 'OTHER' ? degreeCatalog.find((d) => d.code === degreeCode) || null : null;
  const suggestCode = (degree, dId) => {
    const dept = departments.find((d) => d.id === dId);
    const deptCode = String(dept?.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    return degree.hasBranches && deptCode ? `${degree.code}-${deptCode}` : degree.code;
  };
  const suggestName = (degree, branch) => (String(branch || '').trim() ? `${degree.name} in ${String(branch).trim()}` : degree.fullName);

  // Keep code / name / level / duration / term / accreditation in step with the chosen degree.
  useEffect(() => {
    if (!isModalOpen || !selectedDegree) return;
    if (!codeTouched && !editingId) setCode(suggestCode(selectedDegree, deptId));
    if (!nameTouched && !editingId) setName(suggestName(selectedDegree, branchName));
    setType(selectedDegree.level);
    setAccreditationType(selectedDegree.accreditationType);
    if (!overrideTerms) {
      setDurationYears(selectedDegree.durationYears);
      setTermType(selectedDegree.termType);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [degreeCode, deptId, branchName, overrideTerms, isModalOpen]);

  const reloadMasterStreams = () => {
    // Refresh in the background so newly published streams appear; use current list now.
    fetchMasterStreams();
    return degreeStreams;
  };

  const openAddModal = () => {
    const streams = reloadMasterStreams();
    setEditingId(null);
    setDeptId(departments[0]?.id || '');
    setCode('');
    setName('');
    const firstStream = streams.find(s => s.active !== false) || { code: 'UG', defaultDuration: 4 };
    setType(firstStream.code || 'UG');
    setDurationYears(firstStream.defaultDuration || 4);
    setTermType(firstStream.code === 'Diploma' ? 'ANNUAL' : 'SEMESTER');
    setDegreeCode('');
    setOriginalDegreeCode('');
    setBranchName('');
    setSanctionedIntake('');
    setOverrideTerms(false);
    setCodeTouched(false);
    setNameTouched(false);
    setIsModalOpen(true);
  };

  const openEditModal = (prog) => {
    const streams = reloadMasterStreams();
    setEditingId(prog.id);
    setDeptId(prog.departmentId || prog.dept_id || (departments[0]?.id || ''));
    setCode(prog.code);
    setName(prog.name);
    const progType = prog.type || 'UG';
    setType(progType);
    const matched = streams.find(s => s.code === progType || s.id === progType);
    setDurationYears(prog.durationYears || prog.duration_years || matched?.defaultDuration || 4);
    setTermType(prog.termType || 'SEMESTER');
    setAccreditationType(prog.accreditationType || 'ENGINEERING');
    setDegreeCode(prog.degreeCode || 'OTHER');
    setOriginalDegreeCode(prog.degreeCode || '');
    setBranchName(prog.branchName || '');
    const latestIntake = (prog.intakes || [])[0]?.sanctionedIntake;
    setSanctionedIntake(latestIntake !== undefined && latestIntake !== null ? String(latestIntake) : '');
    setOverrideTerms(false);
    setCodeTouched(true);
    setNameTouched(true);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
    setCode('');
    setName('');
    setType('UG');
    setTermType('SEMESTER');
    setAccreditationType('ENGINEERING');
    setDegreeCode('');
    setOriginalDegreeCode('');
    setBranchName('');
    setSanctionedIntake('');
    setOverrideTerms(false);
  };

  const openPoModal = async (prog) => {
    setSelectedProgForPo(prog);
    setIsPoModalOpen(true);
    if (!prog.pos || prog.pos.length === 0) {
      setPoLoading(true);
      try {
        let pos = await obeService.getPos(prog.id);
        if (!pos || pos.length === 0) {
          // If empty, auto-seed standard accreditation outcomes for this program
          await obeService.seedStandardPos(prog.id);
          pos = await obeService.getPos(prog.id);
        }
        if (Array.isArray(pos) && pos.length > 0) {
          const mapped = sortOutcomesNatural(pos.map(po => ({
            code: po.code,
            title: po.title || po.statement || po.code,
            desc: po.description || po.desc || po.title || ''
          })));
          setSelectedProgForPo(prev => prev ? { ...prev, pos: mapped } : prev);
          setPrograms(prev => prev.map(p => p.id === prog.id ? { ...p, pos: mapped } : p));
        }
      } catch (e) {
        console.warn('Failed to load POs:', e);
      } finally {
        setPoLoading(false);
      }
    }
  };

  const closePoModal = () => {
    setSelectedProgForPo(null);
    setIsPoModalOpen(false);
    setPoLoading(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!degreeCode) {
      notify(allowOtherDegree ? 'Choose the degree (or "Other (not in list)").' : 'Choose the degree.', 'warning');
      return;
    }
    if (selectedDegree?.hasBranches && !branchName.trim()) {
      notify(`Enter the branch / specialisation for ${selectedDegree.name}.`, 'warning');
      return;
    }
    if (!code.trim() || !name.trim()) return;

    if (!Number(durationYears) || Number(durationYears) < 1) {
      notify('Program duration must be at least 1 year.', 'warning');
      return;
    }

    const selectedDeptId = deptId || departments[0]?.id;
    if (!selectedDeptId) {
      notify('An Academic Department is required before creating a degree program. Please add a department under Academics > Departments first.', 'warning');
      return;
    }

    const deptObj = departments.find(d => d.id === selectedDeptId);
    const isEdit = Boolean(editingId);

    const confirmed = await confirm({
      title: isEdit ? 'Confirm Update Degree Program' : 'Confirm Create Degree Program',
      message: `${isEdit ? 'Save modifications for program' : 'Register new academic degree program'} "${code.trim()} - ${name.trim()}"?`,
      details: [
        `Program Code: ${code.trim()}`,
        `Program Title: ${name.trim()}`,
        `Department: ${deptObj?.name || 'Department'} (${deptObj?.code || ''})`,
        `Degree: ${selectedDegree ? `${selectedDegree.name} (${selectedDegree.fullName})` : 'Other (not in list)'}`,
        ...(branchName.trim() ? [`Branch: ${branchName.trim()}`] : []),
        `Stream Type: ${type || 'UG'}`,
        `Accreditation Type: ${(ACCREDITATION_TYPE_OPTIONS.find(o => o.value === accreditationType) || {}).label || accreditationType}`,
        `Duration: ${durationYears} Years (${termType === 'ANNUAL' ? `${Number(durationYears)} Years` : `${Number(durationYears) * 2} Semesters`})`
      ],
      confirmText: isEdit ? 'Yes, Update Program' : 'Yes, Create Program',
      variant: isEdit ? 'primary' : 'success',
      icon: isEdit ? 'fa-solid fa-pen-to-square' : 'fa-solid fa-graduation-cap'
    });
    if (!confirmed) return;

    const payload = selectedDegree
      ? {
          departmentId: selectedDeptId,
          degreeCode: selectedDegree.code,
          branchName: branchName.trim(),
          code: code.trim(),
          name: name.trim(),
          ...(overrideTerms ? { override: true, durationYears: Number(durationYears), termType } : {}),
        }
      : {
          departmentId: selectedDeptId,
          ...(editingId && originalDegreeCode ? { degreeCode: '' } : {}),
          branchName: branchName.trim(),
          code: code.trim(),
          name: name.trim(),
          type: type || 'UG',
          durationYears: Number(durationYears),
          termType: termType || 'SEMESTER',
          accreditationType,
        };
    try {
      let saved;
      if (editingId) {
        saved = await academicsService.updateProgram(editingId, payload);
      } else {
        saved = await academicsService.createProgram(payload);
      }
      const result = saved?.data || saved;
      if (result?.id && sanctionedIntake !== '' && Number(sanctionedIntake) > 0) {
        try {
          const yrs = await academicsService.getAcademicYears();
          const yrList = Array.isArray(yrs) ? yrs : yrs?.data || [];
          const activeYr = yrList.find((y) => y.isActive || y.status === 'active') || yrList[0];
          if (activeYr?.name) {
            await academicsService.saveProgramIntakes(result.id, [{ academicYear: activeYr.name, sanctionedIntake: Number(sanctionedIntake) }]);
          }
        } catch {}
      }
      if (result?.outcomeNote) notify(result.outcomeNote, 'info', 7000);
      else if (!editingId && result?.seededOutcomes) {
        notify(`${result.seededOutcomes} program outcomes created${result.outcomeVersion ? ` (${result.outcomeVersion})` : ''}. Add your PSOs on the POs page.`, 'success', 6000);
      }
      await loadData();
      closeModal();
    } catch (err) {
      notify('Failed to save program: ' + (err.response?.data?.message || err.message), 'error');
    }
  };

  const handleDelete = async (id, progCode) => {
    const prog = programs.find(p => p.id === id);
    const confirmed = await confirm({
      title: 'Confirm Delete Degree Program',
      message: `Permanently delete degree program "${prog?.code || progCode || 'Program'}"?`,
      details: 'This will remove all associated batches, student cohorts, subjects curriculum, and class schedules for this degree.',
      confirmText: 'Yes, Delete Program',
      variant: 'danger',
      icon: 'fa-solid fa-trash-can'
    });
    if (!confirmed) return;

    try {
      await academicsService.deleteProgram(id);
      await loadData();
    } catch (err) {
      notify('Failed to delete program: ' + (err.response?.data?.message || err.message), 'error');
    }
  };

  return (
    <>
      {/* Enterprise Confirmation Dialog */}
      <ConfirmDialog />

      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes unilmsFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes unilmsSlideRight {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
        .drawer-overlay:not(.active) {
          display: none !important;
          pointer-events: none !important;
          visibility: hidden !important;
        }
      ` }} />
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
              <i className="fa-solid fa-certificate"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Programs
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                UG and PG programs and their outcomes.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button 
              className="btn btn-primary" 
              onClick={openAddModal}
              style={{
                background: 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)',
                color: '#fff',
                border: 'none',
                padding: '10px 18px',
                borderRadius: '10px',
                fontWeight: '700',
                fontSize: '13px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 14px rgba(2, 132, 199, 0.25)',
                whiteSpace: 'nowrap',
                cursor: 'pointer'
              }}
            >
              <i className="fa-solid fa-plus"></i>
              <span>Add Program</span>
            </button>
          </div>
        </div>

        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Program Name</th>
                <th>Department</th>
                <th>Duration</th>
                <th>Accredited Outcomes (OBE)</th>
                <th style={{ textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={6} rows={pageSize || 5} />
              ) : paginatedPrograms.length > 0 ? (
                paginatedPrograms.map((prog) => (
                  <tr key={prog.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span className="badge badge-primary">{prog.code}</span>
                        {prog.type && (
                          <span style={{ fontSize: '12px', background: 'var(--c-brand-tint)', color: 'var(--c-brand)', padding: '2px 6px', borderRadius: '4px', fontWeight: '700' }}>
                            {prog.type}
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <strong>{prog.name}</strong>
                    </td>
                    <td>{prog.dept_name}</td>
                    <td>{prog.duration_years} Years</td>
                    <td>
                      <button
                        type="button"
                        className="badge"
                        style={{
                          background: 'rgba(16, 185, 129, 0.12)',
                          color: 'var(--c-success-fg)',
                          border: '1px solid rgba(16, 185, 129, 0.25)',
                          fontWeight: '700',
                          padding: '4px 10px',
                          borderRadius: '20px',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                        }}
                        onClick={() => openPoModal(prog)}
                      >
                        <i className="fa-solid fa-award"></i> {prog.pos?.length ? `${prog.pos.length} Outcomes (POs + PSOs)` : 'Accredited Outcomes'}
                      </button>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <div className="action-buttons" style={{ display: 'inline-flex', gap: '8px' }}>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => openIntake(prog)}
                          title="Sanctioned intake by year"
                        >
                          <i className="fa-solid fa-users"></i>
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => openEditModal(prog)}
                          title="Edit"
                        >
                          <i className="fa-solid fa-pen"></i>
                        </button>
                        <button
                          type="button"
                          className="btn-icon text-danger"
                          onClick={() => handleDelete(prog.id)}
                          title="Delete"
                          style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '36px 20px', color: 'var(--text-muted)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <div style={{ width: '42px', height: '42px', borderRadius: '50%', background: 'var(--c-surface-subtle)', color: 'var(--c-text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
                        <i className="fa-solid fa-graduation-cap"></i>
                      </div>
                      <div style={{ fontWeight: '700', fontSize: '13px', color: 'var(--c-text)' }}>
                        No Degree Programs Configured Yet
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', maxWidth: '380px', textAlign: 'center' }}>
                        Configure undergraduate, postgraduate or professional degrees (e.g. B.Pharm, B.Tech, Pharm.D).
                      </div>
                      <button
                        type="button"
                        onClick={openAddModal}
                        className="btn btn-sm btn-primary"
                        style={{ marginTop: '4px', fontSize: '12px', padding: '6px 14px', borderRadius: '6px' }}
                      >
                        <i className="fa-solid fa-plus me-1"></i> Add First Program
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Standardized Table Pagination */}
          <TablePagination
            currentPage={currentPage}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemName="degree programs"
          />
        </div>
      </section>

      {intakeProg && (
        <div
          id="intakeModal"
          onClick={(e) => { if (e.target.id === 'intakeModal') setIntakeProg(null); }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div style={{ background: 'var(--c-surface)', borderRadius: '14px', width: '100%', maxWidth: '460px', padding: '20px', boxShadow: '0 20px 50px rgba(15,23,42,0.25)' }}>
            <h3 style={{ margin: '0 0 4px', fontSize: '14px', fontWeight: 700 }}>Sanctioned intake — {intakeProg.code}</h3>
            <p style={{ margin: '0 0 14px', fontSize: '12.5px', color: 'var(--c-text-muted)' }}>
              Approved first-year seats per academic year (AICTE / PCI / university approval). Used for NAAC 2.1.1 and reserved-seat figures. Leave blank if not known.
            </p>
            {intakeYears.length === 0 ? (
              <div style={{ fontSize: '13px', color: 'var(--c-warning-fg)' }}>Create academic years first (Academics → Academic Years).</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '320px', overflowY: 'auto' }}>
                {intakeYears.map((y) => (
                  <div key={y.id} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <label style={{ width: '120px', fontWeight: 600, fontSize: '13px' }}>{y.name}</label>
                    <input
                      type="number"
                      min="1"
                      className="form-control"
                      value={intakeValues[y.name] ?? ''}
                      onChange={(e) => setIntakeValues((p) => ({ ...p, [y.name]: e.target.value }))}
                      placeholder="e.g. 60"
                    />
                  </div>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '16px' }}>
              <button type="button" className="btn btn-outline" onClick={() => setIntakeProg(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={intakeSaving || intakeYears.length === 0} onClick={saveIntake}>
                {intakeSaving ? 'Saving…' : 'Save intake'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PO Modal Drawer */}
      {isPoModalOpen && (
        <div
          className="drawer-overlay active"
          id="poModal"
          onClick={(e) => {
            if (e.target.id === 'poModal') closePoModal();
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
              width: 'min(640px, 100vw)',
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
                <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(2, 132, 199, 0.12)', color: '#0284C7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
                  <i className="fa-solid fa-bullseye"></i>
                </div>
                <div>
                  <h3 id="po_modal_title" style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                    Program Outcomes (POs / PSOs)
                  </h3>
                  <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--c-text-muted)' }}>
                    {selectedProgForPo?.name} &bull; {getFrameworkLabel(selectedProgForPo)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn-close"
                onClick={closePoModal}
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
            <div
              className="drawer-body"
              id="po_modal_body"
              style={{
                padding: '18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                flex: 1,
                overflowY: 'auto',
              }}
            >
              {poLoading ? (
                <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--c-text-muted)' }}>
                  <i className="fa-solid fa-circle-notch fa-spin" style={{ fontSize: '28px', color: '#0284c7', marginBottom: '12px', display: 'block' }}></i>
                  Loading accredited Program Outcomes (POs / PSOs)...
                </div>
              ) : selectedProgForPo?.pos?.length > 0 ? (
                selectedProgForPo.pos.map((po, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: 'var(--bg-main, #f8fafc)',
                      padding: '14px 16px',
                      borderRadius: '10px',
                      border: '1px solid var(--c-border)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                      <span className="badge badge-primary">{po.code}</span>
                      <strong style={{ fontSize: '13.5px', color: 'var(--c-text-strong)' }}>{po.title}</strong>
                    </div>
                    <div style={{ fontSize: '13px', color: 'var(--c-text-muted)', lineHeight: '1.5' }}>
                      {po.desc || po.description}
                    </div>
                  </div>
                ))
              ) : (
                <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--c-text-muted)' }}>
                  <i className="fa-solid fa-clipboard-list" style={{ fontSize: '32px', marginBottom: '12px', display: 'block', opacity: 0.5 }}></i>
                  No program outcomes mapped yet for this program.
                </div>
              )}
            </div>
            <div
              className="drawer-footer"
              style={{
                padding: '16px 24px',
                borderTop: '1px solid var(--c-border)',
                background: 'var(--c-surface-subtle)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexShrink: 0,
              }}
            >
              <Link
                to="/unilms/org/obe/admin_po_setup"
                className="btn"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  textDecoration: 'none',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  background: 'rgba(124, 58, 237, 0.1)',
                  color: 'var(--c-brand)',
                  border: '1px solid rgba(124, 58, 237, 0.25)',
                  borderRadius: '8px',
                  padding: '8px 14px',
                }}
              >
                <i className="fa-solid fa-pen-to-square"></i> Edit &amp; Customize in OBE Setup &rarr;
              </Link>
              <button type="button" className="btn btn-outline" onClick={closePoModal}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Modal Drawer (Right-Side Slide-Over) */}
      {isModalOpen && (
        <div
          className="drawer-overlay active"
          id="addModal"
          onClick={(e) => {
            if (e.target.id === 'addModal') closeModal();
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
                  <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(2, 132, 199, 0.12)', color: '#0284C7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
                    <i className="fa-solid fa-graduation-cap"></i>
                  </div>
                  <div>
                    <h3 id="modal_title" style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                      {editingId ? 'Edit Program' : 'Add Degree Program'}
                    </h3>
                    <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--c-text-muted)' }}>
                      Configure degree curriculum and affiliated department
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
                <div className="form-group" style={{ margin: 0 }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                    Department <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  {departments.length === 0 ? (
                    <div style={{ background: 'var(--c-danger-bg)', border: '1px solid #FECACA', borderRadius: '8px', padding: '10px 14px', fontSize: '12px', color: '#991B1B' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700', marginBottom: '4px' }}>
                        <i className="fa-solid fa-triangle-exclamation"></i>
                        <span>No Departments Found</span>
                      </div>
                      <p style={{ margin: 0, fontSize: '12px', color: '#7F1D1D' }}>
                        An academic department (e.g. Pharmacy, Computer Science) must exist before creating degree programs.
                      </p>
                      <div style={{ marginTop: '8px' }}>
                        <Link
                          to="/unilms/org/academics/departments"
                          onClick={closeModal}
                          className="btn btn-sm"
                          style={{ background: '#DC2626', color: '#fff', fontSize: '12px', padding: '4px 10px', borderRadius: '6px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                        >
                          <i className="fa-solid fa-plus"></i> Add First Department
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <select
                      name="dept_id"
                      id="form_dept_id"
                      className="form-control"
                      required
                      value={deptId}
                      onChange={(e) => setDeptId(e.target.value)}
                    >
                      <option value="" disabled>-- Select Department --</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.code})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                    Degree <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <select
                    name="degree_code"
                    id="form_degree_code"
                    className="form-control"
                    value={degreeCode}
                    onChange={(e) => { setDegreeCode(e.target.value); setOverrideTerms(false); }}
                  >
                    <option value="" disabled>-- Select Degree --</option>
                    {degreeCatalog.map((d) => (
                      <option key={d.code} value={d.code}>{d.name} — {d.fullName}</option>
                    ))}
                    {(allowOtherDegree || (editingId && degreeCode === 'OTHER')) && <option value="OTHER">Other (not in list)</option>}
                  </select>
                  {degreeCatalog.length === 0 && (
                    <small style={{ display: 'block', marginTop: '4px', color: 'var(--c-warning-fg)', fontSize: '12px' }}>
                      No degrees are enabled for your college yet. Ask the platform administrator to set your offered degrees.
                    </small>
                  )}
                  {editingId && !originalDegreeCode && degreeCode === 'OTHER' && (
                    <small style={{ display: 'block', marginTop: '4px', color: 'var(--c-text-muted)', fontSize: '12px' }}>
                      Created before the degree catalogue. Choose its degree to link it (allowed when duration, term and accreditation match).
                    </small>
                  )}
                  {editingId && originalDegreeCode && (
                    <small style={{ display: 'block', marginTop: '4px', color: 'var(--c-text-muted)', fontSize: '12px' }}>
                      The degree cannot change once the program has batches or students.
                    </small>
                  )}
                </div>
                {degreeCode && (selectedDegree ? selectedDegree.hasBranches : true) && (
                  <div className="form-group" style={{ margin: 0 }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                      Branch / Specialisation {selectedDegree?.hasBranches && <span style={{ color: 'var(--c-danger-fg)' }}>*</span>}
                    </label>
                    <select
                      name="branch_name_select"
                      className="form-select mb-2"
                      value={(COMMON_BRANCHES_BY_DEGREE[degreeCode] || []).includes(branchName) ? branchName : (branchName ? '__CUSTOM__' : '')}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === '__CUSTOM__') setBranchName('');
                        else setBranchName(v);
                      }}
                    >
                      <option value="">-- Select Branch from Catalogue --</option>
                      {(COMMON_BRANCHES_BY_DEGREE[degreeCode] || []).map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                      <option value="__CUSTOM__">Other / Custom Branch...</option>
                    </select>
                    {!(COMMON_BRANCHES_BY_DEGREE[degreeCode] || []).includes(branchName) && (
                      <input
                        type="text"
                        name="branch_name"
                        id="form_branch_name"
                        className="form-control"
                        placeholder="e.g. Computer Science and Engineering"
                        value={branchName}
                        onChange={(e) => setBranchName(e.target.value)}
                      />
                    )}
                  </div>
                )}
                {selectedDegree && (
                  <div style={{ background: 'var(--c-info-bg)', border: '1px solid #BAE6FD', borderRadius: '10px', padding: '10px 12px', fontSize: '12.5px', color: '#0C4A6E' }}>
                    <div style={{ fontWeight: 700, marginBottom: '4px' }}>Filled in from {selectedDegree.name}</div>
                    <div>Level: {selectedDegree.level} · Duration: {durationYears} years · Term: {termType === 'ANNUAL' ? 'Annual' : 'Semester'} · Accreditation: {String(selectedDegree.accreditationType).replace('_', ' ').toLowerCase()}</div>
                    <div style={{ marginTop: '2px' }}>The standard Program Outcomes for this degree are created automatically.</div>
                    {!editingId && (
                      <button type="button" onClick={() => setOverrideTerms((v) => !v)} style={{ background: 'none', border: 'none', color: '#0369A1', fontWeight: 700, padding: 0, marginTop: '6px', cursor: 'pointer', fontSize: '12px' }}>
                        {overrideTerms ? 'Use the degree’s duration and term' : 'Change duration / term (exceptions only)'}
                      </button>
                    )}
                  </div>
                )}
                <div className="form-group" style={{ margin: 0 }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                    Program Code <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <input
                    type="text"
                    name="code"
                    id="form_code"
                    className="form-control"
                    required
                    placeholder="e.g. BPHARM, BTECH-CSE, BSC, MBA"
                    value={code}
                    onChange={(e) => { setCode(e.target.value); setCodeTouched(true); }}
                  />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                    Sanctioned Intake (Seats / Year)
                  </label>
                  <input
                    type="number"
                    min="1"
                    className="form-control"
                    placeholder="e.g. 60, 120"
                    value={sanctionedIntake}
                    onChange={(e) => setSanctionedIntake(e.target.value)}
                  />
                </div>
                {degreeCode === 'OTHER' && (
                <div className="form-group" style={{ margin: 0 }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                    Degree Stream / Level <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <select
                    name="type"
                    id="form_type"
                    className="form-control"
                    value={type}
                    onChange={(e) => {
                      const val = e.target.value;
                      setType(val);
                      const matched = degreeStreams.find(s => s.code === val || s.id === val);
                      if (matched && matched.defaultDuration) {
                        setDurationYears(matched.defaultDuration);
                      }
                    }}
                  >
                    {degreeStreams.filter(s => s.active !== false).map((stream) => (
                      <option key={stream.id || stream.code} value={stream.code}>
                        {stream.name} {stream.examples ? `— ${stream.examples}` : ''} ({stream.defaultDuration} Years)
                      </option>
                    ))}
                  </select>
                </div>
                )}
                <div className="form-group" style={{ margin: 0 }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                    Program Name <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <input
                    type="text"
                    name="name"
                    id="form_name"
                    className="form-control"
                    required
                    placeholder="e.g. Bachelor of Pharmacy (B.Pharm) or B.Tech in CSE"
                    value={name}
                    onChange={(e) => { setName(e.target.value); setNameTouched(true); }}
                  />
                </div>
                {(degreeCode === 'OTHER' || overrideTerms) && (
                <>
                <div className="form-group" style={{ margin: 0 }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                    Duration (Years) <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <input
                    type="number"
                    name="duration_years"
                    id="form_duration_years"
                    className="form-control"
                    required
                    min="1"
                    max="10"
                    value={durationYears}
                    onChange={(e) => setDurationYears(e.target.value)}
                  />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                    Academic Term System <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <select
                    name="term_type"
                    id="form_term_type"
                    className="form-control"
                    value={termType}
                    onChange={(e) => setTermType(e.target.value)}
                  >
                    <option value="SEMESTER">Semester System (2 terms/year — B.Tech, B.Pharm, MBA, Degree)</option>
                    <option value="ANNUAL">Annual System (1 term/year — D.Pharm, Diploma)</option>
                  </select>
                </div>
                </>
                )}
                {degreeCode === 'OTHER' && (
                <div className="form-group" style={{ margin: 0 }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '13px' }}>
                    Accreditation Type <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <select
                    name="accreditation_type"
                    id="form_accreditation_type"
                    className="form-control"
                    value={accreditationType}
                    onChange={(e) => setAccreditationType(e.target.value)}
                  >
                    {ACCREDITATION_TYPE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                  <small style={{ display: 'block', marginTop: '4px', color: 'var(--c-text-muted)', fontSize: '12px' }}>
                    Decides the standard Program Outcomes (POs) this program gets. PSOs are added by the department.
                  </small>
                </div>
                )}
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
                    background: 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)',
                    color: '#fff',
                    border: 'none',
                    padding: '8px 18px',
                    borderRadius: '8px',
                    fontWeight: '700',
                  }}
                >
                  {editingId ? 'Update Program' : 'Save Program'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default OrgAcademicsPrograms;