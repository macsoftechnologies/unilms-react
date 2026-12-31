import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useConfirmDialog } from '../../../components';
import studentsService from '../../../services/students.service';
import academicsService from '../../../services/academics.service';
import { termLabel } from '../../../utils/term';

const parseSemNum = (str) => {
  const m = String(str || '').match(/\d+/);
  const n = m ? parseInt(m[0], 10) : 1;
  return Number.isFinite(n) && n >= 1 ? n : 1;
};

const getBatchGroupKey = (cohort) => {
  const ayName = cohort?.academicYear?.name || '';
  if (ayName) return ayName;
  const yr = String(cohort?.name || '').match(/\b(20\d{2}(?:[-–]20\d{2})?)\b/);
  return yr ? yr[1] : cohort?.name || 'Batch';
};

const BADGE_STYLES = {
  'Promote': { bg: '#DCFCE7', color: '#166534', border: '#86EFAC' },
  'Promote with backlogs': { bg: '#DBEAFE', color: '#1E40AF', border: '#93C5FD' },
  'Condonation needed': { bg: '#FEF3C7', color: 'var(--c-warning-fg)', border: '#FCD34D' },
  'Detain': { bg: '#FEE2E2', color: '#991B1B', border: '#FCA5A5' },
};

const OrgStudentsBulkPromote = () => {
  // Annual programs (e.g. Pharm.D) promote year by year: label "Year n" instead of "Semester n".
  const termOf = (n) => termLabel(n, preview?.batches?.length && preview.batches.every((b) => b.isAnnual) ? 'ANNUAL' : 'SEMESTER');
  const [searchParams] = useSearchParams();
  const initialCohortId = searchParams.get('cohortId') || '';
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const [regulations, setRegulations] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [selectedRegulationId, setSelectedRegulationId] = useState('');
  const [selectedBatchKey, setSelectedBatchKey] = useState('');
  const [selectedDeptIds, setSelectedDeptIds] = useState([]); // empty = All departments

  const [preview, setPreview] = useState(null);
  const [loadingInit, setLoadingInit] = useState(true);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Per-student selection & override state
  const [tickedIds, setTickedIds] = useState(new Set());
  const [overrideReasons, setOverrideReasons] = useState({}); // { [studentId]: { reason, recordCondonation } }
  const [reasonModalStudent, setReasonModalStudent] = useState(null); // { student, nextTicked, reason, recordCondonation }

  // Table search & filter
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyExceptions, setOnlyExceptions] = useState(false);

  // Result checklist state
  const [promotionResult, setPromotionResult] = useState(null);
  const [errorBanner, setErrorBanner] = useState('');

  useEffect(() => {
    const init = async () => {
      try {
        setLoadingInit(true);
        const [regsRes, chRes] = await Promise.all([
          academicsService.getRegulations().catch(() => []),
          academicsService.getCohorts().catch(() => []),
        ]);
        const regs = Array.isArray(regsRes) ? regsRes : (regsRes?.data || []);
        const chs = Array.isArray(chRes) ? chRes : (chRes?.data || []);
        setRegulations(regs);
        setCohorts(chs);

        if (initialCohortId) {
          const target = chs.find((c) => c.id === initialCohortId);
          if (target) {
            setSelectedRegulationId(target.regulationId || target.regulation?.id || regs[0]?.id || '');
            setSelectedBatchKey(getBatchGroupKey(target));
            const deptId = target.program?.departmentId || target.program?.department?.id || '';
            if (deptId) setSelectedDeptIds([deptId]);
            return;
          }
        }
        if (regs.length > 0) {
          setSelectedRegulationId(regs[0].id);
        }
      } catch (err) {
        console.error('Failed to load promotion filters:', err);
      } finally {
        setLoadingInit(false);
      }
    };
    init();
  }, [initialCohortId]);

  // Cohorts matching selected Regulation (exclude Completed / Graduated batches)
  const regCohorts = useMemo(() => {
    const active = cohorts.filter(
      (c) => String(c.status || '').toLowerCase() !== 'completed' && String(c.semesterName || '').toLowerCase() !== 'graduated'
    );
    if (!selectedRegulationId) return active;
    return active.filter((c) => (c.regulationId || c.regulation?.id) === selectedRegulationId);
  }, [cohorts, selectedRegulationId]);

  // Distinct Batch options under selected Regulation
  const batchOptions = useMemo(() => {
    const map = new Map();
    for (const c of regCohorts) {
      const key = getBatchGroupKey(c);
      if (!map.has(key)) {
        map.set(key, { key, cohorts: [] });
      }
      map.get(key).cohorts.push(c);
    }
    return Array.from(map.values()).map((b) => {
      const sems = Array.from(new Set(b.cohorts.map((c) => c.semesterName || `Semester ${parseSemNum(c.semesterName)}`)));
      return {
        key: b.key,
        cohorts: b.cohorts,
        semLabel: sems.join(' / '),
        progLabels: b.cohorts.map((c) => c.program?.code || c.name).join(', '),
      };
    });
  }, [regCohorts]);

  // Auto-select first batch if current selection is not in batchOptions
  useEffect(() => {
    if (batchOptions.length === 0) {
      setSelectedBatchKey('');
      return;
    }
    if (!selectedBatchKey || !batchOptions.some((b) => b.key === selectedBatchKey)) {
      setSelectedBatchKey(batchOptions[0].key);
    }
  }, [batchOptions, selectedBatchKey]);

  // Cohorts matching Regulation + Batch
  const batchCohorts = useMemo(() => {
    const found = batchOptions.find((b) => b.key === selectedBatchKey);
    return found ? found.cohorts : [];
  }, [batchOptions, selectedBatchKey]);

  // Departments available in the selected Batch
  const departmentOptions = useMemo(() => {
    const map = new Map();
    for (const c of batchCohorts) {
      const id = c.program?.departmentId || c.program?.department?.id || c.programId || c.id;
      const name = c.program?.department?.name || c.program?.name || c.name;
      if (!map.has(id)) map.set(id, { id, name });
    }
    return Array.from(map.values());
  }, [batchCohorts]);

  // Final chosen cohort IDs
  const activeCohortIds = useMemo(() => {
    const list = selectedDeptIds.length === 0
      ? batchCohorts
      : batchCohorts.filter((c) => {
          const id = c.program?.departmentId || c.program?.department?.id || c.programId || c.id;
          return selectedDeptIds.includes(id);
        });
    return list.map((c) => c.id);
  }, [batchCohorts, selectedDeptIds]);

  // Fetch server promotion preview whenever activeCohortIds changes
  useEffect(() => {
    const loadPreview = async () => {
      if (activeCohortIds.length === 0) {
        setPreview(null);
        setTickedIds(new Set());
        setOverrideReasons({});
        return;
      }
      setLoadingPreview(true);
      setErrorBanner('');
      setPromotionResult(null);
      try {
        const res = await studentsService.getPromotionPreview(activeCohortIds);
        setPreview(res);
        const defaultSet = new Set(
          (res?.students || []).filter((s) => s.defaultTicked).map((s) => s.id)
        );
        setTickedIds(defaultSet);
        setOverrideReasons({});
      } catch (err) {
        setErrorBanner(err.response?.data?.message || err.message || 'Failed to load promotion preview.');
        setPreview(null);
      } finally {
        setLoadingPreview(false);
      }
    };
    loadPreview();
  }, [activeCohortIds.join(',')]);

  const students = preview?.students || [];

  const isOverridden = (stu) => {
    const ticked = tickedIds.has(stu.id);
    return ticked !== Boolean(stu.defaultTicked);
  };

  const missingOverrideReason = useMemo(() => {
    return students.some((stu) => isOverridden(stu) && !(overrideReasons[stu.id]?.reason || '').trim());
  }, [students, tickedIds, overrideReasons]);

  const handleToggleStudent = (stu) => {
    const currentlyTicked = tickedIds.has(stu.id);
    const nextTicked = !currentlyTicked;
    const willBeOverridden = nextTicked !== Boolean(stu.defaultTicked);

    if (!willBeOverridden) {
      // Reverting back to suggested state
      const nextSet = new Set(tickedIds);
      if (nextTicked) nextSet.add(stu.id);
      else nextSet.delete(stu.id);
      setTickedIds(nextSet);
      setOverrideReasons((prev) => {
        const copy = { ...prev };
        delete copy[stu.id];
        return copy;
      });
      return;
    }

    // Overriding against suggestion: open in-page reason box
    setReasonModalStudent({
      student: stu,
      nextTicked,
      reason: overrideReasons[stu.id]?.reason || '',
      recordCondonation:
        nextTicked && (stu.suggestion === 'Condonation needed' || (stu.shortSubjects || []).length > 0)
          ? (overrideReasons[stu.id]?.recordCondonation ?? true)
          : false,
    });
  };

  const handleSaveReasonModal = (e) => {
    e.preventDefault();
    if (!reasonModalStudent) return;
    const trimmed = reasonModalStudent.reason.trim();
    if (!trimmed) return;

    const { student, nextTicked, recordCondonation } = reasonModalStudent;
    const nextSet = new Set(tickedIds);
    if (nextTicked) nextSet.add(student.id);
    else nextSet.delete(student.id);
    setTickedIds(nextSet);
    setOverrideReasons((prev) => ({
      ...prev,
      [student.id]: { reason: trimmed, recordCondonation: Boolean(recordCondonation) },
    }));
    setReasonModalStudent(null);
  };

  // Filtered students for display
  const visibleStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (onlyExceptions && !['Condonation needed', 'Detain'].includes(s.suggestion)) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.rollNumber.toLowerCase().includes(q) ||
        s.departmentName.toLowerCase().includes(q) ||
        s.sectionName.toLowerCase().includes(q)
      );
    });
  }, [students, searchQuery, onlyExceptions]);

  // Group visible students by Department/Batch + Section
  const groupedSections = useMemo(() => {
    const map = new Map();
    for (const s of visibleStudents) {
      const key = `${s.cohortId}::${s.sectionName}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          title: `${s.cohortName || s.departmentName} — ${s.sectionName}`,
          departmentName: s.departmentName,
          students: [],
        });
      }
      map.get(key).students.push(s);
    }
    return Array.from(map.values());
  }, [visibleStudents]);

  const handleGroupSelectAll = (groupStudents, selectAll) => {
    // Only bulk-toggle rows that don't create un-reasoned overrides, or apply default reason?
    // To enforce Item 8 (reason required for every change against suggestion), if any row would become overridden without a reason, open reason for the first one or toggle non-overridden rows.
    const nextSet = new Set(tickedIds);
    let firstNeedingReason = null;
    for (const stu of groupStudents) {
      const willBeOverridden = selectAll !== Boolean(stu.defaultTicked);
      if (willBeOverridden && !(overrideReasons[stu.id]?.reason || '').trim()) {
        if (!firstNeedingReason) firstNeedingReason = stu;
        continue;
      }
      if (selectAll) nextSet.add(stu.id);
      else nextSet.delete(stu.id);
      if (!willBeOverridden) {
        setOverrideReasons((prev) => {
          const copy = { ...prev };
          delete copy[stu.id];
          return copy;
        });
      }
    }
    setTickedIds(nextSet);
    if (firstNeedingReason) {
      handleToggleStudent(firstNeedingReason);
    }
  };

  const handleConfirmPromotion = async () => {
    if (!preview || preview.mixedSemesters || missingOverrideReason || activeCohortIds.length === 0) return;

    const promotedIds = students.filter((s) => tickedIds.has(s.id)).map((s) => s.id);
    const detainedList = students
      .filter((s) => !tickedIds.has(s.id))
      .map((s) => ({
        studentId: s.id,
        reason: overrideReasons[s.id]?.reason || (s.suggestion === 'Detain' ? 'Attendance below condonation minimum' : 'Attendance shortage — not condoned'),
      }));
    const condonationsList = students
      .filter((s) => tickedIds.has(s.id) && overrideReasons[s.id]?.recordCondonation && (s.shortSubjects || []).length > 0)
      .map((s) => ({
        studentId: s.id,
        subjectIds: s.shortSubjects.map((sub) => sub.subjectId),
        pctAtApproval: s.effectiveAttendancePct,
        reason: overrideReasons[s.id].reason,
      }));
    const withBacklogsCount = students.filter((s) => tickedIds.has(s.id) && s.pendingBacklogs.length > 0).length;

    const batchSummaries = (preview.batches || []).map((b) => {
      const bStus = students.filter((s) => s.cohortId === b.id);
      const pCount = bStus.filter((s) => tickedIds.has(s.id)).length;
      const dCount = bStus.length - pCount;
      return `${b.name}: ${pCount} ${preview.isFinalSemester ? 'graduate' : 'promote'}, ${dCount} detain`;
    });

    const ok = await confirm({
      title: preview.isFinalSemester ? 'Confirm Graduation' : `Confirm Promotion to ${termOf(preview.targetSemester)}`,
      message: `${batchSummaries.join(' · ')} — Confirm?`,
      details: [
        `Target: ${preview.isFinalSemester ? 'Mark as Graduated' : termOf(preview.targetSemester)}`,
        `Total Promoting: ${promotedIds.length} (${withBacklogsCount} with backlogs, ${condonationsList.length} condoned)`,
        `Total Detaining: ${detainedList.length}`,
      ],
      confirmText: preview.isFinalSemester ? 'Confirm Graduation' : `Confirm Promotion to ${termOf(preview.targetSemester)}`,
      variant: 'primary',
      icon: 'fa-solid fa-graduation-cap',
    });
    if (!ok) return;

    setSubmitting(true);
    setErrorBanner('');
    try {
      const res = await studentsService.bulkPromote({
        cohortIds: activeCohortIds,
        targetSemester: preview.targetSemester,
        isGraduation: preview.isFinalSemester,
        promotedStudentIds: promotedIds,
        detainedStudents: detainedList,
        condonations: condonationsList,
        promotedWithBacklogsCount: withBacklogsCount,
      });
      setPromotionResult({
        ...res,
        targetSemester: preview.targetSemester,
        isGraduation: preview.isFinalSemester,
        missingFeePrograms: preview.missingFeePrograms || [],
      });
      // Reload cohorts so batch current semesters reflect the move, and clear stale preview
      const chRes = await academicsService.getCohorts().catch(() => []);
      if (Array.isArray(chRes)) setCohorts(chRes);
      setPreview(null);
      setTickedIds(new Set());
      setOverrideReasons({});
    } catch (err) {
      setErrorBanner(err.response?.data?.message || err.message || 'Promotion failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const canConfirm = Boolean(
    preview &&
    !preview.mixedSemesters &&
    activeCohortIds.length > 0 &&
    students.length > 0 &&
    !missingOverrideReason &&
    !submitting
  );

  return (
    <>
      <ConfirmDialog />

      {/* In-Page Override Reason Modal */}
      {reasonModalStudent && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(4px)',
            zIndex: 10050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
          onClick={() => setReasonModalStudent(null)}
        >
          <div
            style={{
              background: 'var(--c-surface)',
              borderRadius: '16px',
              maxWidth: '480px',
              width: '100%',
              padding: '18px',
              boxShadow: '0 20px 45px rgba(0,0,0,0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 6px', fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
              {reasonModalStudent.nextTicked ? 'Override: Promote Student' : 'Override: Detain Student'}
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: '13px', color: 'var(--c-text)' }}>
              <strong>{reasonModalStudent.student.name}</strong> ({reasonModalStudent.student.rollNumber}) &mdash; suggested{' '}
              <strong>{reasonModalStudent.student.suggestion}</strong>. A reason is required for this override.
            </p>
            <form onSubmit={handleSaveReasonModal}>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', marginBottom: '6px' }}>
                  Reason <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                </label>
                <textarea
                  rows="3"
                  required
                  autoFocus
                  className="form-control"
                  placeholder={reasonModalStudent.nextTicked ? 'e.g. Medical certificate verified; condonation approved by HOD' : 'e.g. Disciplinary hold / parent request'}
                  value={reasonModalStudent.reason}
                  onChange={(e) => setReasonModalStudent({ ...reasonModalStudent, reason: e.target.value })}
                />
              </div>
              {reasonModalStudent.nextTicked && (reasonModalStudent.student.shortSubjects || []).length > 0 && (
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '10px 12px', borderRadius: '8px', background: 'var(--c-warning-bg)', border: '1px solid #FDE68A', marginBottom: '16px', cursor: 'pointer', fontSize: '12.5px', color: 'var(--c-warning-fg)' }}>
                  <input
                    type="checkbox"
                    checked={reasonModalStudent.recordCondonation}
                    onChange={(e) => setReasonModalStudent({ ...reasonModalStudent, recordCondonation: e.target.checked })}
                    style={{ marginTop: '2px' }}
                  />
                  <span>
                    <strong>Record condonation</strong> for short subject(s):{' '}
                    {reasonModalStudent.student.shortSubjects.map((s) => `${s.subjectCode} (${s.percentage}%)`).join(', ')}
                  </span>
                </label>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setReasonModalStudent(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" style={{ background: 'var(--c-brand)', color: '#fff', border: 'none', padding: '8px 18px', borderRadius: '8px', fontWeight: '700' }}>
                  Save Override
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <section className="view-section active">
        {/* Header */}
        <div
          style={{
            background: 'var(--card-bg, #fff)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            padding: '20px 24px',
            marginBottom: '20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: 'var(--c-brand)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
              <i className="fa-solid fa-graduation-cap"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0 }}>Promote students</h2>
              <p style={{ margin: '3px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
                Review and promote a batch to the next semester.
              </p>
            </div>
          </div>
          <Link to="/unilms/org/administration/settings" className="btn btn-outline" style={{ textDecoration: 'none', padding: '8px 14px', borderRadius: '8px', fontSize: '12.5px', fontWeight: '600' }}>
            <i className="fa-solid fa-sliders me-1"></i> Attendance Rules ({preview?.rules?.attendanceThresholdPct ?? 75}% / {preview?.rules?.condonationMinPct ?? 65}%)
          </Link>
        </div>

        {errorBanner && (
          <div style={{ background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', padding: '12px 16px', borderRadius: '10px', marginBottom: '16px', fontSize: '13px', fontWeight: '600' }}>
            <i className="fa-solid fa-circle-exclamation me-2"></i>{errorBanner}
          </div>
        )}

        {/* Post-Promotion Checklist (Item 12) */}
        {promotionResult && (
          <div style={{ background: 'var(--c-success-bg)', border: '1px solid #A7F3D0', borderRadius: '14px', padding: '20px 24px', marginBottom: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
              <i className="fa-solid fa-circle-check" style={{ color: 'var(--c-success-fg)', fontSize: '20px' }}></i>
              <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: '#065F46' }}>
                Promotion Completed ({promotionResult.promotedCount} {promotionResult.isGraduation ? 'Graduated' : `Promoted to ${termOf(promotionResult.targetSemester)}`}, {promotionResult.detainedCount} Detained, {promotionResult.condonedCount} Condoned)
              </h3>
            </div>
            {!promotionResult.isGraduation && promotionResult.missingFeePrograms?.length > 0 && (
              <div style={{ background: 'var(--c-warning-bg)', border: '1px solid #FDE68A', color: 'var(--c-warning-fg)', padding: '10px 14px', borderRadius: '8px', marginBottom: '12px', fontSize: '13px', fontWeight: '600' }}>
                <i className="fa-solid fa-triangle-exclamation me-2"></i>
                No fee set for {termOf(promotionResult.targetSemester)} in Fee Matrix for:{' '}
                {promotionResult.missingFeePrograms.map((p) => p.programCode || p.programName).join(', ')}.{' '}
                <Link to="/unilms/org/fees/matrix" style={{ color: 'var(--c-warning-fg)', fontWeight: '700', textDecoration: 'underline' }}>Configure in Fee Matrix &rarr;</Link>
              </div>
            )}
            {!promotionResult.isGraduation && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <Link to="/unilms/org/academics/allocations" className="btn btn-outline" style={{ background: 'var(--c-surface)', textDecoration: 'none', padding: '8px 14px', borderRadius: '8px', fontSize: '12.5px', fontWeight: '700' }}>
                  1. Faculty Allocations &rarr;
                </Link>
                <Link to="/unilms/org/timetable/builder" className="btn btn-outline" style={{ background: 'var(--c-surface)', textDecoration: 'none', padding: '8px 14px', borderRadius: '8px', fontSize: '12.5px', fontWeight: '700' }}>
                  2. Timetable Builder &rarr;
                </Link>
                <Link to="/unilms/org/examinations" className="btn btn-outline" style={{ background: 'var(--c-surface)', textDecoration: 'none', padding: '8px 14px', borderRadius: '8px', fontSize: '12.5px', fontWeight: '700' }}>
                  3. Exam Setup &rarr;
                </Link>
                <Link to="/unilms/org/fees/matrix" className="btn btn-outline" style={{ background: 'var(--c-surface)', textDecoration: 'none', padding: '8px 14px', borderRadius: '8px', fontSize: '12.5px', fontWeight: '700' }}>
                  4. Fee Matrix &rarr;
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Filters: Regulation -> Batch -> Department */}
        <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px 20px', marginBottom: '20px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--c-text-muted)', marginBottom: '6px' }}>
                1. Regulation
              </label>
              <select
                className="form-control"
                value={selectedRegulationId}
                onChange={(e) => {
                  setSelectedRegulationId(e.target.value);
                  setSelectedDeptIds([]);
                }}
                disabled={loadingInit}
              >
                {regulations.map((r) => (
                  <option key={r.id} value={r.id}>{r.code} — {r.name}</option>
                ))}
                {regulations.length === 0 && <option value="">No regulations found</option>}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--c-text-muted)', marginBottom: '6px' }}>
                2. Batch
              </label>
              <select
                className="form-control"
                value={selectedBatchKey}
                onChange={(e) => {
                  setSelectedBatchKey(e.target.value);
                  setSelectedDeptIds([]);
                }}
                disabled={loadingInit || batchOptions.length === 0}
              >
                {batchOptions.map((b) => (
                  <option key={b.key} value={b.key}>
                    {b.key} ({b.semLabel}) &mdash; {b.progLabels}
                  </option>
                ))}
                {batchOptions.length === 0 && <option value="">No batches on this regulation</option>}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--c-text-muted)', marginBottom: '6px' }}>
                3. Department
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', minHeight: '38px' }}>
                <button
                  type="button"
                  onClick={() => setSelectedDeptIds([])}
                  style={{
                    padding: '5px 12px',
                    borderRadius: '18px',
                    fontSize: '12px',
                    fontWeight: '700',
                    border: '1px solid',
                    borderColor: selectedDeptIds.length === 0 ? '#4F46E5' : '#CBD5E1',
                    background: selectedDeptIds.length === 0 ? '#4F46E5' : '#fff',
                    color: selectedDeptIds.length === 0 ? '#fff' : '#475569',
                    cursor: 'pointer',
                  }}
                >
                  All
                </button>
                {departmentOptions.map((d) => {
                  const active = selectedDeptIds.includes(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setSelectedDeptIds((prev) =>
                          prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                        );
                      }}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '18px',
                        fontSize: '12px',
                        fontWeight: '700',
                        border: '1px solid',
                        borderColor: active ? '#4F46E5' : '#CBD5E1',
                        background: active ? '#EEF2FF' : '#fff',
                        color: active ? '#4338CA' : '#475569',
                        cursor: 'pointer',
                      }}
                    >
                      {d.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Target Semester Banner */}
          {preview && (
            <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--c-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              {preview.mixedSemesters ? (
                <div style={{ color: 'var(--c-danger-fg)', fontWeight: '700', fontSize: '13px' }}>
                  <i className="fa-solid fa-triangle-exclamation me-2"></i>
                  These batches are on different semesters &mdash; promote them separately.
                </div>
              ) : (
                <div style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                  Current: <span style={{ color: 'var(--c-text)' }}>{termOf(preview.currentSemester)}</span>
                  {' '}&rarr;{' '}
                  Target:{' '}
                  <span style={{ color: 'var(--c-brand)' }}>
                    {preview.isFinalSemester ? 'Mark as Graduated' : termOf(preview.targetSemester)}
                  </span>
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search name, roll, section..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ width: '210px', height: '36px', fontSize: '13px' }}
                />
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: '700', color: 'var(--c-warning-fg)', background: 'var(--c-warning-bg)', border: '1px solid #FDE68A', padding: '6px 12px', borderRadius: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={onlyExceptions}
                    onChange={(e) => setOnlyExceptions(e.target.checked)}
                  />
                  Show only exceptions ({students.filter((s) => ['Condonation needed', 'Detain'].includes(s.suggestion)).length})
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Grouped Student Preview Table */}
        {loadingPreview ? (
          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '28px', textAlign: 'center', color: 'var(--c-text-muted)' }}>
            Loading promotion preview...
          </div>
        ) : preview?.mixedSemesters ? null : groupedSections.length === 0 ? (
          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '28px', textAlign: 'center', color: 'var(--c-text-muted)' }}>
            No active students found for the selected filters.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '20px' }}>
            {groupedSections.map((group) => {
              const tickedInGroup = group.students.filter((s) => tickedIds.has(s.id)).length;
              const allTicked = tickedInGroup === group.students.length;
              return (
                <div key={group.key} style={{ background: 'var(--c-surface)', border: '1px solid var(--border-color)', borderRadius: '14px', overflow: 'hidden' }}>
                  <div style={{ padding: '12px 18px', background: 'var(--c-surface-subtle)', borderBottom: '1px solid var(--c-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', margin: 0, cursor: 'pointer', fontWeight: '700', fontSize: '13.5px', color: 'var(--c-text-strong)' }}>
                      <input
                        type="checkbox"
                        checked={allTicked}
                        onChange={(e) => handleGroupSelectAll(group.students, e.target.checked)}
                      />
                      <span>{group.title}</span>
                    </label>
                    <span style={{ fontSize: '12.5px', fontWeight: '700', color: 'var(--c-text)' }}>
                      Ticked: <strong style={{ color: 'var(--c-success-fg)' }}>{tickedInGroup}</strong> / Not ticked: <strong style={{ color: 'var(--c-danger-fg)' }}>{group.students.length - tickedInGroup}</strong>
                    </span>
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--c-border)', color: 'var(--c-text-muted)', fontSize: '12px', textTransform: 'uppercase' }}>
                          <th style={{ padding: '10px 16px', width: '40px' }}>Promote</th>
                          <th style={{ padding: '10px 16px' }}>Roll No. &amp; Student</th>
                          <th style={{ padding: '10px 16px' }}>Attendance</th>
                          <th style={{ padding: '10px 16px' }}>Pending Backlogs</th>
                          <th style={{ padding: '10px 16px' }}>Suggestion &amp; Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.students.map((stu) => {
                          const ticked = tickedIds.has(stu.id);
                          const overridden = isOverridden(stu);
                          const ov = overrideReasons[stu.id];
                          const badge = BADGE_STYLES[stu.suggestion] || BADGE_STYLES['Promote'];
                          return (
                            <tr key={stu.id} style={{ borderBottom: '1px solid #F1F5F9', background: ticked ? '#fff' : '#FEF2F2' }}>
                              <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                <input
                                  type="checkbox"
                                  checked={ticked}
                                  onChange={() => handleToggleStudent(stu)}
                                  style={{ cursor: 'pointer', width: '16px', height: '16px' }}
                                />
                              </td>
                              <td style={{ padding: '12px 16px' }}>
                                <div style={{ fontWeight: '700', color: 'var(--c-text-strong)' }}>{stu.name}</div>
                                <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{stu.rollNumber} &middot; {stu.departmentName}</div>
                              </td>
                              <td style={{ padding: '12px 16px' }}>
                                <div style={{ fontWeight: '700', color: stu.effectiveAttendancePct < (preview?.rules?.condonationMinPct ?? 65) ? '#DC2626' : (stu.effectiveAttendancePct < (preview?.rules?.attendanceThresholdPct ?? 75) ? '#D97706' : '#059669') }}>
                                  {stu.hasAttendanceData ? `${stu.effectiveAttendancePct}%` : 'No classes marked'}
                                </div>
                                {stu.hasAttendanceData && stu.lowestSubjectPct !== stu.overallAttendancePct && (
                                  <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>Overall: {stu.overallAttendancePct}%</div>
                                )}
                                {stu.condonedSubjects?.length > 0 && (
                                  <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: '600' }}>
                                    Condoned: {stu.condonedSubjects.map((c) => c.subjectCode).join(', ')}
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: '12px 16px' }}>
                                {stu.pendingBacklogs?.length > 0 ? (
                                  <span style={{ fontWeight: '700', color: '#1E40AF', fontSize: '12px' }}>
                                    {stu.pendingBacklogs.map((b) => b.subjectCode).join(', ')}
                                  </span>
                                ) : (
                                  <span style={{ color: 'var(--c-text-muted)' }}>&mdash;</span>
                                )}
                              </td>
                              <td style={{ padding: '12px 16px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                  <span style={{ background: badge.bg, color: badge.color, border: `1px solid ${badge.border}`, padding: '3px 10px', borderRadius: '14px', fontSize: '12px', fontWeight: '700' }}>
                                    {stu.suggestion}
                                  </span>
                                  {overridden && (
                                    <span style={{ background: '#F3E8FF', color: '#6B21A8', border: '1px solid #D8B4FE', padding: '2px 8px', borderRadius: '10px', fontSize: '12px', fontWeight: '700' }}>
                                      Overridden{ov?.reason ? `: ${ov.reason}` : ' (reason required)'}
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Sticky Confirm Footer */}
        {students.length > 0 && !preview?.mixedSemesters && (
          <div style={{ background: 'var(--c-surface)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '16px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
              Promoting: <span style={{ color: 'var(--c-success-fg)' }}>{tickedIds.size}</span> &middot; Detaining: <span style={{ color: 'var(--c-danger-fg)' }}>{students.length - tickedIds.size}</span>
              {missingOverrideReason && (
                <span style={{ marginLeft: '12px', color: 'var(--c-danger-fg)', fontSize: '12px' }}>
                  (Every override requires a reason)
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={!canConfirm}
              onClick={handleConfirmPromotion}
              className="btn btn-primary"
              style={{
                background: canConfirm ? 'linear-gradient(135deg, #4F46E5, #7C3AED)' : '#CBD5E1',
                color: '#fff',
                border: 'none',
                padding: '10px 24px',
                borderRadius: '10px',
                fontWeight: '700',
                fontSize: '13.5px',
                cursor: canConfirm ? 'pointer' : 'not-allowed',
              }}
            >
              {submitting
                ? 'Processing...'
                : (preview?.isFinalSemester ? 'Confirm Graduation' : `Confirm Promotion to ${termOf(preview?.targetSemester)}`)}
            </button>
          </div>
        )}
      </section>
    </>
  );
};

export default OrgStudentsBulkPromote;
