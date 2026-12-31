import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../../components';
import { facultyService } from '../../../services/faculty.service';
import { staffService } from '../../../services/staff.service';
import { academicsService } from '../../../services/academics.service';
import { confirmText, notify } from '../../../utils/notify';

const OrgFacultyAllocations = () => {
  const [allocations, setAllocations] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [regulations, setRegulations] = useState([]);
  const [availableFaculty, setAvailableFaculty] = useState([]);
  const [availableSubjects, setAvailableSubjects] = useState([]);
  const [availableCohorts, setAvailableCohorts] = useState([]);
  const [availableSemesters, setAvailableSemesters] = useState([]);
  const [availableSections, setAvailableSections] = useState([]);

  // 3-Level Drill-Down Matrix View State
  const [viewTab, setViewTab] = useState('matrix'); // 'matrix' | 'list'
  const [selectedDeptId, setSelectedDeptId] = useState(null);
  const [selectedRegId, setSelectedRegId] = useState(null);
  const [matrixCohortId, setMatrixCohortId] = useState('');
  const [matrixSectionId, setMatrixSectionId] = useState('');
  const [matrixTermFilter, setMatrixTermFilter] = useState('ALL');
  const [matrixDrafts, setMatrixDrafts] = useState({}); // { [subjectId]: { staffId, isClassTeacher } }
  const [savingMatrix, setSavingMatrix] = useState(false);

  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCohort, setFilterCohort] = useState('all');
  const [filterSemester, setFilterSemester] = useState('all');
  const [toastMsg, setToastMsg] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Modal Form State
  const [formData, setFormData] = useState({
    staff_id: '',
    subject_id: '',
    cohort_id: '',
    cohort_name: '',
    section_id: '',
    section_name: '',
    semester_name: 'Semester 1',
    isClassTeacher: false,
  });

  // Close drawer on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isModalOpen) {
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen]);

  const loadData = async () => {
    setLoading(true);
    try {
      const userRole = (localStorage.getItem('org_user_role') || localStorage.getItem('user_role') || '').toLowerCase();
      const privs = (() => {
        try {
          const cached = localStorage.getItem('unilms_privileges');
          return cached ? JSON.parse(cached) : null;
        } catch {
          return null;
        }
      })();
      const hodDeptId = userRole === 'faculty' && privs?.isHOD ? privs?.departmentId : null;

      const [allocRes, staffRes, subRes, cohortRes, semRes, deptRes, progRes, regRes] = await Promise.allSettled([
        facultyService.getAllocations(hodDeptId ? { scope: 'hod' } : undefined),
        staffService.getStaff(hodDeptId ? { departmentId: hodDeptId } : undefined),
        academicsService.getSubjects(),
        academicsService.getCohorts(),
        academicsService.getSemesters(),
        academicsService.getDepartments(),
        academicsService.getPrograms(),
        academicsService.getRegulations(),
      ]);

      if (deptRes.status === 'fulfilled' && Array.isArray(deptRes.value)) {
        const dList = hodDeptId ? deptRes.value.filter((d) => d.id === hodDeptId) : deptRes.value;
        setDepartments(dList);
      }
      if (progRes.status === 'fulfilled' && Array.isArray(progRes.value)) {
        setPrograms(progRes.value);
      }
      if (regRes.status === 'fulfilled' && Array.isArray(regRes.value)) {
        setRegulations(regRes.value);
      }

      if (allocRes.status === 'fulfilled' && Array.isArray(allocRes.value)) {
        setAllocations(
          allocRes.value.map((a) => ({
            id: a.id,
            staffId: a.staffId || a.staff?.id || '',
            subjectId: a.subjectId || a.subject?.id || '',
            cohortId: a.cohortId || a.cohort?.id || '',
            sectionId: a.sectionId || a.section?.id || '',
            faculty_name: a.staff ? `${a.staff.firstName} ${a.staff.lastName || ''}`.trim() : 'Not assigned',
            employee_code: a.staff?.employeeCode || '',
            subject_code: a.subject?.code || '',
            subject_name: a.subject?.name || '',
            cohort_name: a.cohort?.name && a.section?.name ? `${a.cohort.name} • ${a.section.name}` : a.cohortName || '',
            semester_name: a.semesterName || '',
            isClassTeacher: a.isClassTeacher,
          }))
        );
      }

      let facultyList = [];
      if (staffRes.status === 'fulfilled' && Array.isArray(staffRes.value) && staffRes.value.length > 0) {
        facultyList = staffRes.value
          .filter((s) => {
            const isTeaching = (s.staffType || '').toLowerCase() === 'teaching' || (s.staffType || '').toLowerCase() === 'faculty' || (s.designation || '').toLowerCase().includes('prof');
            return isTeaching && (!hodDeptId || !s.departmentId || s.departmentId === hodDeptId);
          })
          .map((s) => ({
            id: s.id,
            name: `${s.firstName} ${s.lastName || ''}`.trim(),
            code: s.employeeCode,
            dept: s.department?.code || 'ACAD',
            departmentId: s.departmentId,
          }));
        setAvailableFaculty(facultyList);
      } else {
        setAvailableFaculty([]);
      }

      let subjectList = [];
      if (subRes.status === 'fulfilled' && Array.isArray(subRes.value)) {
        subjectList = subRes.value
          .filter((s) => !hodDeptId || !s.departmentId || s.departmentId === hodDeptId)
          .map((s) => ({
            id: s.id,
            code: s.code,
            name: s.name,
            type: s.type || 'Theory',
            credits: s.credits || 3,
            semester: s.semester || 1,
            programId: s.programId || s.program?.id || '',
            regulationId: s.regulationId || s.regulation?.id || '',
            departmentId: s.departmentId || s.program?.departmentId || '',
            departmentName: s.department?.name || '',
            departmentCode: s.department?.code || '',
          }));
        setAvailableSubjects(subjectList);
      }

      let cohortList = [];
      if (cohortRes.status === 'fulfilled' && Array.isArray(cohortRes.value)) {
        cohortList = hodDeptId
          ? cohortRes.value.filter(
              (c) => !c.program?.departmentId || c.program.departmentId === hodDeptId
            )
          : cohortRes.value;
        setAvailableCohorts(cohortList);
      }

      if (semRes.status === 'fulfilled' && Array.isArray(semRes.value)) {
        setAvailableSemesters(semRes.value.map((s) => s.name));
      }
    } catch (err) {
      console.error('Error loading allocations:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        loadData();
      }
    }, 30000); // 30s smart background polling
    return () => clearInterval(interval);
  }, []);

  const openAddModal = () => {
    const firstSubj = availableSubjects[0] || null;
    let initialCohort = null;

    if (firstSubj?.departmentId) {
      initialCohort = availableCohorts.find(
        (c) => c.program?.departmentId === firstSubj.departmentId || c.program?.department?.id === firstSubj.departmentId
      );
    }
    if (!initialCohort && availableCohorts.length > 0) {
      initialCohort = availableCohorts[0];
    }

    const initialSections = initialCohort?.sections || [];

    setFormData({
      staff_id: availableFaculty[0]?.id || '',
      subject_id: firstSubj?.id || '',
      cohort_id: initialCohort?.id || '',
      cohort_name: initialCohort?.name || '',
      section_id: initialSections[0]?.id || '',
      section_name: initialSections[0]?.name || '',
      semester_name: initialCohort?.semesterName || 'Semester 1',
      isClassTeacher: false,
    });
    setIsModalOpen(true);
  };

  const handleSubjectChange = (subjectId) => {
    const selectedSubj = availableSubjects.find((s) => s.id === subjectId);
    let matchedCohort = null;

    // Smart cascade: align cohort to subject's department
    if (selectedSubj?.departmentId) {
      matchedCohort = availableCohorts.find(
        (c) =>
          c.program?.departmentId === selectedSubj.departmentId ||
          c.program?.department?.id === selectedSubj.departmentId
      );
    }
    if (!matchedCohort && availableCohorts.length > 0) {
      matchedCohort = availableCohorts.find((c) => c.id === formData.cohort_id) || availableCohorts[0];
    }

    const matchedSections = matchedCohort?.sections || [];

    setFormData((prev) => ({
      ...prev,
      subject_id: subjectId,
      cohort_id: matchedCohort ? matchedCohort.id : prev.cohort_id,
      cohort_name: matchedCohort ? matchedCohort.name : prev.cohort_name,
      section_id: matchedSections.length > 0 ? matchedSections[0].id : '',
      section_name: matchedSections.length > 0 ? matchedSections[0].name : '',
      semester_name: matchedCohort?.semesterName || prev.semester_name || 'Semester 1',
    }));
  };

  const handleCohortChange = (cohortId) => {
    const selectedCohort = availableCohorts.find((c) => c.id === cohortId);
    const cohortSections = selectedCohort?.sections || [];

    setFormData((prev) => ({
      ...prev,
      cohort_id: cohortId,
      cohort_name: selectedCohort ? selectedCohort.name : '',
      section_id: cohortSections.length > 0 ? cohortSections[0].id : '',
      section_name: cohortSections.length > 0 ? cohortSections[0].name : '',
      semester_name: selectedCohort?.semesterName || prev.semester_name || 'Semester 1',
    }));
  };

  const handleSectionChange = (sectionId) => {
    const currentCohort = availableCohorts.find((c) => c.id === formData.cohort_id) || availableCohorts[0];
    const secObj = currentCohort?.sections?.find((s) => s.id === sectionId);

    setFormData((prev) => ({
      ...prev,
      section_id: sectionId,
      section_name: secObj ? secObj.name : '',
    }));
  };

  const triggerToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleRemove = async (id) => {
    const item = allocations.find((a) => a.id === id);
    if ((await confirmText(`Are you sure you want to remove allocation for ${item?.faculty_name} (${item?.subject_code})?`))) {
      try {
        await facultyService.deleteAllocation(id);
        setAllocations((prev) => prev.filter((a) => a.id !== id));
        triggerToast(`Removed allocation for ${item?.faculty_name} (${item?.subject_code}).`);
      } catch (err) {
        notify(err.message || 'Failed to remove allocation.', 'error');
      }
    }
  };

  const handleAllocateSubmit = async (e) => {
    e.preventDefault();
    if (!formData.staff_id || !formData.subject_id) {
      notify('Please select both a faculty member and a subject course.', 'warning');
      return;
    }

    if (!formData.section_id) {
      notify('Please select the batch and section this subject is taught to.', 'warning');
      return;
    }

    const selSubj = availableSubjects.find((s) => s.id === formData.subject_id);
    const selCohort = availableCohorts.find((c) => c.id === formData.cohort_id);
    if (selSubj?.regulationId && selCohort?.regulationId && selSubj.regulationId !== selCohort.regulationId) {
      const subjReg = selSubj.regulation?.code || regulations.find((r) => r.id === selSubj.regulationId)?.code || 'another regulation';
      const cohortReg = selCohort.regulation?.code || regulations.find((r) => r.id === selCohort.regulationId)?.code || 'its regulation';
      notify(
        `Regulation mismatch: "${selSubj.code}" belongs to ${subjReg}, while batch "${selCohort.name}" is on ${cohortReg}. Please pick the ${cohortReg} subject.`,
        'error',
      );
      return;
    }

    try {
      const payload = {
        staffId: formData.staff_id,
        subjectId: formData.subject_id,
        cohortId: formData.cohort_id || null,
        sectionId: formData.section_id,
        semesterName: formData.semester_name || undefined,
        isClassTeacher: Boolean(formData.isClassTeacher),
      };

      const created = await facultyService.createAllocation(payload);
      const newRecord = {
        id: created.id,
        faculty_name: created.staff ? `${created.staff.firstName} ${created.staff.lastName || ''}`.trim() : 'Faculty',
        employee_code: created.staff?.employeeCode || '',
        subject_code: created.subject?.code || '',
        subject_name: created.subject?.name || '',
        cohort_name: created.cohortName || payload.cohortName,
        semester_name: created.semesterName || payload.semesterName,
        isClassTeacher: created.isClassTeacher,
      };

      setAllocations((prev) => [newRecord, ...prev]);
      setIsModalOpen(false);
      triggerToast(`Successfully allocated ${newRecord.subject_code} to ${newRecord.faculty_name}!`);
      notify(`Successfully allocated ${newRecord.subject_code} to ${newRecord.faculty_name}!`, 'success');
    } catch (err) {
      notify(err.message || 'Failed to create allocation.', 'error');
    }
  };

  // --- 3-Level Matrix Helpers ---
  const deptPrograms = useMemo(() => {
    if (!selectedDeptId) return [];
    return programs.filter((p) => p.departmentId === selectedDeptId || p.department?.id === selectedDeptId);
  }, [programs, selectedDeptId]);

  const deptProgramIds = useMemo(() => new Set(deptPrograms.map((p) => p.id)), [deptPrograms]);

  const regCohorts = useMemo(() => {
    if (!selectedDeptId || !selectedRegId) return [];
    return availableCohorts.filter(
      (c) =>
        (deptProgramIds.has(c.programId) || c.program?.departmentId === selectedDeptId) &&
        c.regulationId === selectedRegId
    );
  }, [availableCohorts, deptProgramIds, selectedDeptId, selectedRegId]);

  const activeMatrixCohort = useMemo(
    () => regCohorts.find((c) => c.id === matrixCohortId) || regCohorts[0] || null,
    [regCohorts, matrixCohortId]
  );

  const activeMatrixSections = useMemo(
    () => activeMatrixCohort?.sections || [],
    [activeMatrixCohort]
  );

  const activeMatrixSectionId = useMemo(() => {
    if (activeMatrixSections.some((s) => s.id === matrixSectionId)) return matrixSectionId;
    return activeMatrixSections[0]?.id || '';
  }, [activeMatrixSections, matrixSectionId]);

  const matrixSubjects = useMemo(() => {
    if (!selectedDeptId || !selectedRegId) return [];
    return availableSubjects
      .filter((s) => {
        const inDept = s.departmentId === selectedDeptId || deptProgramIds.has(s.programId);
        const inReg = s.regulationId === selectedRegId;
        const inProg = !activeMatrixCohort?.programId || !s.programId || s.programId === activeMatrixCohort.programId;
        const inTerm = matrixTermFilter === 'ALL' || String(s.semester || 1) === String(matrixTermFilter);
        return inDept && inReg && inProg && inTerm;
      })
      .sort((a, b) => (a.semester || 1) - (b.semester || 1) || a.code.localeCompare(b.code));
  }, [availableSubjects, selectedDeptId, selectedRegId, deptProgramIds, activeMatrixCohort, matrixTermFilter]);

  const handleSelectRegInMatrix = (regId) => {
    setSelectedRegId(regId);
    const matchingCohs = availableCohorts.filter(
      (c) => (deptProgramIds.has(c.programId) || c.program?.departmentId === selectedDeptId) && c.regulationId === regId
    );
    const firstCoh = matchingCohs[0] || null;
    setMatrixCohortId(firstCoh?.id || '');
    setMatrixSectionId(firstCoh?.sections?.[0]?.id || '');
    const termNum = firstCoh?.semesterName ? parseInt(String(firstCoh.semesterName).replace(/\D/g, ''), 10) : null;
    setMatrixTermFilter(termNum ? String(termNum) : 'ALL');
    setMatrixDrafts({});
  };

  const handleSaveMatrixAllocations = async () => {
    if (!activeMatrixCohort || !activeMatrixSectionId) {
      notify('Please select a Batch and Section first.', 'warning');
      return;
    }
    const entries = Object.entries(matrixDrafts);
    if (entries.length === 0) {
      triggerToast('Select or change at least one faculty assignment before saving.');
      return;
    }
    setSavingMatrix(true);
    let savedCount = 0;
    let lastError = null;
    for (const [subjectId, draft] of entries) {
      const existingAlloc = allocations.find(
        (a) =>
          a.subjectId === subjectId &&
          a.cohortId === activeMatrixCohort.id &&
          a.sectionId === activeMatrixSectionId
      );
      try {
        if (!draft?.staffId) {
          if (existingAlloc) {
            await facultyService.deleteAllocation(existingAlloc.id);
            savedCount += 1;
          }
          continue;
        }
        if (existingAlloc && existingAlloc.staffId === draft.staffId && Boolean(existingAlloc.isClassTeacher) === Boolean(draft.isClassTeacher)) {
          continue;
        }
        if (existingAlloc) {
          await facultyService.deleteAllocation(existingAlloc.id);
        }
        await facultyService.createAllocation({
          staffId: draft.staffId,
          subjectId,
          cohortId: activeMatrixCohort.id,
          sectionId: activeMatrixSectionId,
          academicYear: activeMatrixCohort.academicYear?.name || undefined,
          semesterName: activeMatrixCohort.semesterName || `Semester ${matrixSubjects.find((s) => s.id === subjectId)?.semester || 1}`,
          isClassTeacher: Boolean(draft.isClassTeacher),
        });
        savedCount += 1;
      } catch (err) {
        lastError = err.response?.data?.message || err.message;
      }
    }
    setSavingMatrix(false);
    setMatrixDrafts({});
    await loadData();
    if (lastError) {
      notify(`Saved ${savedCount} allocation(s), but encountered an error: ${lastError}`, 'error');
    } else {
      triggerToast(`Saved ${savedCount} subject allocation(s) for ${activeMatrixCohort.name}!`);
    }
  };

  // Filtered allocations
  const filteredAllocations = useMemo(() => {
    return allocations.filter((item) => {
      const q = searchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        (item.faculty_name && item.faculty_name.toLowerCase().includes(q)) ||
        (item.subject_name && item.subject_name.toLowerCase().includes(q)) ||
        (item.subject_code && item.subject_code.toLowerCase().includes(q)) ||
        (item.cohort_name && item.cohort_name.toLowerCase().includes(q));

      const matchCohort = filterCohort === 'all' || item.cohort_name === filterCohort;
      const matchSemester = filterSemester === 'all' || item.semester_name === filterSemester;

      return matchQuery && matchCohort && matchSemester;
    });
  }, [allocations, searchQuery, filterCohort, filterSemester]);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems,
    totalItems,
  } = useTablePagination(filteredAllocations, 10);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, filterCohort, filterSemester, setCurrentPage]);

  return (
    <div className="page-container" style={{ padding: '18px', background: 'var(--c-surface-subtle)', minHeight: '100vh' }}>
      {/* Toast Alert */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            top: '24px',
            right: '24px',
            zIndex: 9999,
            background: 'var(--c-success-bg)',
            border: '1px solid #A7F3D0',
            color: '#065F46',
            padding: '12px 18px',
            borderRadius: '10px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            fontSize: '13px',
            fontWeight: '600',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-circle-check" style={{ color: 'var(--c-success-fg)' }}></i>
            <span>{toastMsg}</span>
          </div>
          <button
            onClick={() => setToastMsg(null)}
            style={{ background: 'none', border: 'none', color: '#065F46', cursor: 'pointer', fontSize: '13px' }}
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>
      )}

      {/* Top Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '22px',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div>
          <h2
            style={{
              margin: 0,
              fontSize: '18px',
              fontWeight: '700',
              color: 'var(--c-text-strong)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              letterSpacing: '-0.3px',
            }}
          >
            <i className="fa-solid fa-user-tie" style={{ color: 'var(--c-brand)' }}></i>
            <span>Subject &amp; Faculty Allocations</span>
          </h2>
          <p style={{ margin: '4px 0 0', color: 'var(--c-text-muted)', fontSize: '13px' }}>
            Assign teachers to subjects and sections.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', background: 'var(--c-surface-subtle)', padding: '4px', borderRadius: '10px', border: '1px solid var(--c-border)' }}>
            <button
              type="button"
              onClick={() => setViewTab('matrix')}
              style={{
                padding: '6px 14px',
                borderRadius: '7px',
                border: 'none',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: 'pointer',
                background: viewTab === 'matrix' ? '#7C3AED' : 'transparent',
                color: viewTab === 'matrix' ? '#FFFFFF' : '#475569',
              }}
            >
              Department Matrix
            </button>
            <button
              type="button"
              onClick={() => setViewTab('list')}
              style={{
                padding: '6px 14px',
                borderRadius: '7px',
                border: 'none',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: 'pointer',
                background: viewTab === 'list' ? '#7C3AED' : 'transparent',
                color: viewTab === 'list' ? '#FFFFFF' : '#475569',
              }}
            >
              All Allocations ({allocations.length})
            </button>
          </div>

          <Link
            to="/unilms/org/timetable"
            className="btn btn-outline"
            style={{
              padding: '9px 18px',
              borderRadius: '10px',
              fontWeight: '700',
              fontSize: '13px',
              background: 'var(--c-surface)',
              border: '1px solid var(--c-border)',
              color: 'var(--c-text-strong)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              textDecoration: 'none',
            }}
          >
            <i className="fa-solid fa-calendar-days" style={{ color: 'var(--c-brand)' }}></i>
            <span>Timetable &amp; Periods</span>
          </Link>

          <button
            type="button"
            onClick={openAddModal}
            className="btn btn-primary"
            style={{
              padding: '9px 18px',
              borderRadius: '10px',
              fontWeight: '700',
              fontSize: '13px',
              background: 'var(--c-brand)',
              border: 'none',
              color: '#ffffff',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(124, 58, 237, 0.25)',
            }}
          >
            <i className="fa-solid fa-circle-plus"></i>
            <span>Allocate Subject</span>
          </button>
        </div>
      </div>

      {/* 3-Level Drill-Down Matrix View: Departments -> Regulations -> Subjects + Faculty Dropdowns */}
      {viewTab === 'matrix' ? (
        selectedDeptId === null ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '18px' }}>
            {departments.map((dept) => {
              const dProgs = programs.filter((p) => p.departmentId === dept.id || p.department?.id === dept.id);
              const dProgIds = new Set(dProgs.map((p) => p.id));
              const dSubs = availableSubjects.filter((s) => s.departmentId === dept.id || dProgIds.has(s.programId));
              const dFac = availableFaculty.filter((f) => f.departmentId === dept.id);
              return (
                <div
                  key={dept.id}
                  onClick={() => {
                    setSelectedDeptId(dept.id);
                    setSelectedRegId(null);
                  }}
                  className="card"
                  style={{
                    padding: '20px',
                    borderRadius: '14px',
                    border: '1px solid var(--c-border)',
                    background: 'var(--c-surface)',
                    cursor: 'pointer',
                    transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '14px',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-2px)';
                    e.currentTarget.style.boxShadow = '0 8px 24px rgba(124, 58, 237, 0.12)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ background: 'rgba(124, 58, 237, 0.12)', color: 'var(--c-brand)', fontWeight: '700', fontSize: '12px', padding: '4px 10px', borderRadius: '8px' }}>
                        {dept.code}
                      </span>
                      <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-success-fg)' }}>
                        {dFac.length} Faculty
                      </span>
                    </div>
                    <h3 style={{ margin: '0 0 4px', fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                      {dept.name}
                    </h3>
                    <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)' }}>
                      {dProgs.length} Program(s) &bull; {dSubs.length} Subject(s)
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', fontSize: '12.5px', fontWeight: '700', color: 'var(--c-brand)', borderColor: 'rgba(124, 58, 237, 0.35)', cursor: 'pointer' }}
                  >
                    Select Regulation &amp; Allocate &rarr;
                  </button>
                </div>
              );
            })}
          </div>
        ) : selectedRegId === null ? (
          <div>
            <button
              type="button"
              onClick={() => setSelectedDeptId(null)}
              style={{ background: 'none', border: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: '700', color: 'var(--c-brand)', cursor: 'pointer', padding: 0, marginBottom: '14px' }}
            >
              <i className="fa-solid fa-arrow-left"></i> Back to All Departments
            </button>
            <h3 style={{ margin: '0 0 14px', fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
              {departments.find((d) => d.id === selectedDeptId)?.name} &mdash; Select Regulation
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '18px' }}>
              {regulations.map((reg) => {
                const regSubs = availableSubjects.filter(
                  (s) => (s.departmentId === selectedDeptId || deptProgramIds.has(s.programId)) && s.regulationId === reg.id
                );
                const regCohs = availableCohorts.filter(
                  (c) => (deptProgramIds.has(c.programId) || c.program?.departmentId === selectedDeptId) && c.regulationId === reg.id
                );
                return (
                  <div
                    key={reg.id}
                    onClick={() => handleSelectRegInMatrix(reg.id)}
                    className="card"
                    style={{
                      padding: '20px',
                      borderRadius: '14px',
                      border: '1px solid var(--c-border)',
                      background: 'var(--c-surface)',
                      cursor: 'pointer',
                      transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '14px',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'translateY(-2px)';
                      e.currentTarget.style.boxShadow = '0 8px 24px rgba(124, 58, 237, 0.12)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'translateY(0)';
                      e.currentTarget.style.boxShadow = 'none';
                    }}
                  >
                    <div>
                      <span style={{ background: 'rgba(13, 148, 136, 0.12)', color: '#0F766E', fontWeight: '700', fontSize: '12px', padding: '4px 10px', borderRadius: '8px', display: 'inline-block', marginBottom: '8px' }}>
                        {reg.code}
                      </span>
                      <h4 style={{ margin: '0 0 4px', fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>{reg.name}</h4>
                      <div style={{ fontSize: '12.5px', color: 'var(--c-text-muted)' }}>
                        {regCohs.length} Batch(es) &bull; {regSubs.length} Subject(s)
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', fontSize: '12.5px', fontWeight: '700', color: 'var(--c-brand)', borderColor: 'rgba(124, 58, 237, 0.35)', cursor: 'pointer' }}
                    >
                      Assign Faculty for {reg.code} &rarr;
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div>
            <button
              type="button"
              onClick={() => setSelectedRegId(null)}
              style={{ background: 'none', border: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: '700', color: 'var(--c-brand)', cursor: 'pointer', padding: 0, marginBottom: '12px' }}
            >
              <i className="fa-solid fa-arrow-left"></i> Back to {departments.find((d) => d.id === selectedDeptId)?.code} Regulations
            </button>

            <div style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '14px', overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.03)' }}>
              {/* Batch, Section & Term Bar */}
              <div style={{ padding: '16px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px', background: 'var(--c-surface-subtle)' }}>
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', flex: 1 }}>
                  <div style={{ minWidth: '220px' }}>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>Batch / Cohort</label>
                    <select
                      value={activeMatrixCohort?.id || ''}
                      onChange={(e) => {
                        const c = regCohorts.find((x) => x.id === e.target.value);
                        setMatrixCohortId(e.target.value);
                        setMatrixSectionId(c?.sections?.[0]?.id || '');
                        const termNum = c?.semesterName ? parseInt(String(c.semesterName).replace(/\D/g, ''), 10) : null;
                        setMatrixTermFilter(termNum ? String(termNum) : 'ALL');
                        setMatrixDrafts({});
                      }}
                      className="form-control"
                      style={{ height: '38px', fontSize: '13px', fontWeight: '600' }}
                    >
                      {regCohorts.length === 0 ? (
                        <option value="">No batches for this regulation</option>
                      ) : (
                        regCohorts.map((c) => (
                          <option key={c.id} value={c.id}>{c.name} ({c.semesterName || 'Active'})</option>
                        ))
                      )}
                    </select>
                  </div>

                  <div style={{ minWidth: '160px' }}>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>Section</label>
                    <select
                      value={activeMatrixSectionId}
                      onChange={(e) => { setMatrixSectionId(e.target.value); setMatrixDrafts({}); }}
                      className="form-control"
                      style={{ height: '38px', fontSize: '13px', fontWeight: '600' }}
                    >
                      {activeMatrixSections.length === 0 ? (
                        <option value="">No sections</option>
                      ) : (
                        activeMatrixSections.map((sec) => (
                          <option key={sec.id} value={sec.id}>{sec.name} ({sec.maxStudents || 60} cap)</option>
                        ))
                      )}
                    </select>
                  </div>

                  <div style={{ minWidth: '150px' }}>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>Filter Term</label>
                    <select
                      value={matrixTermFilter}
                      onChange={(e) => setMatrixTermFilter(e.target.value)}
                      className="form-control"
                      style={{ height: '38px', fontSize: '13px', fontWeight: '600' }}
                    >
                      <option value="ALL">All Terms</option>
                      {Array.from(new Set(availableSubjects.filter((s) => s.regulationId === selectedRegId && (s.departmentId === selectedDeptId || deptProgramIds.has(s.programId))).map((s) => s.semester || 1)))
                        .sort((a, b) => a - b)
                        .map((num) => (
                          <option key={num} value={String(num)}>
                            {activeMatrixCohort?.program?.termType === 'ANNUAL' ? `Year ${num}` : `Semester ${num}`}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={savingMatrix || !activeMatrixCohort || !activeMatrixSectionId}
                  onClick={handleSaveMatrixAllocations}
                  className="btn btn-primary"
                  style={{ height: '38px', padding: '0 18px', borderRadius: '8px', background: '#059669', border: 'none', color: '#fff', fontWeight: '700', fontSize: '13px', cursor: savingMatrix ? 'wait' : 'pointer' }}
                >
                  <i className="fa-solid fa-floppy-disk me-1"></i>
                  {savingMatrix ? 'Saving...' : 'Save Faculty Assignments'}
                </button>
              </div>

              <div className="table-responsive">
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '1px solid var(--c-border)', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase', fontWeight: '700' }}>
                      <th style={{ padding: '12px 16px' }}>Term</th>
                      <th style={{ padding: '12px 16px' }}>Subject</th>
                      <th style={{ padding: '12px 16px' }}>Assigned Faculty</th>
                      <th style={{ padding: '12px 16px', textAlign: 'center' }}>Class Teacher</th>
                      <th style={{ padding: '12px 16px', textAlign: 'right' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matrixSubjects.length === 0 ? (
                      <tr>
                        <td colSpan="5" style={{ padding: '36px 16px', textAlign: 'center', color: 'var(--c-text-muted)' }}>
                          No subjects found for this Regulation / Term.
                        </td>
                      </tr>
                    ) : (
                      matrixSubjects.map((subj) => {
                        const existing = allocations.find(
                          (a) =>
                            a.subjectId === subj.id &&
                            a.cohortId === activeMatrixCohort?.id &&
                            a.sectionId === activeMatrixSectionId
                        );
                        const draft = matrixDrafts[subj.id];
                        const currentStaffId = draft ? draft.staffId : (existing?.staffId || '');
                        const currentIsCT = draft ? draft.isClassTeacher : Boolean(existing?.isClassTeacher);
                        const isAnnual = activeMatrixCohort?.program?.termType === 'ANNUAL';
                        return (
                          <tr key={subj.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '12px 16px', fontWeight: '700', color: 'var(--c-text)', whiteSpace: 'nowrap' }}>
                              {isAnnual ? `Year ${subj.semester || 1}` : `Sem ${subj.semester || 1}`}
                            </td>
                            <td style={{ padding: '12px 16px' }}>
                              <span style={{ fontWeight: '700', color: 'var(--c-brand)', marginRight: '8px' }}>{subj.code}</span>
                              <span style={{ fontWeight: '600', color: 'var(--c-text-strong)' }}>{subj.name}</span>
                            </td>
                            <td style={{ padding: '10px 16px', minWidth: '240px' }}>
                              <select
                                className="form-control"
                                value={currentStaffId}
                                onChange={(e) =>
                                  setMatrixDrafts((prev) => ({
                                    ...prev,
                                    [subj.id]: { staffId: e.target.value, isClassTeacher: currentIsCT },
                                  }))
                                }
                                style={{ height: '36px', fontSize: '13px', fontWeight: '600' }}
                              >
                                <option value="">-- Unassigned --</option>
                                {availableFaculty.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.name} ({f.code}) — {f.dept}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                              <input
                                type="checkbox"
                                checked={Boolean(currentIsCT)}
                                disabled={!currentStaffId}
                                onChange={(e) =>
                                  setMatrixDrafts((prev) => ({
                                    ...prev,
                                    [subj.id]: { staffId: currentStaffId, isClassTeacher: e.target.checked },
                                  }))
                                }
                                style={{ width: '16px', height: '16px', accentColor: '#059669', cursor: currentStaffId ? 'pointer' : 'not-allowed' }}
                              />
                            </td>
                            <td style={{ padding: '12px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              {draft ? (
                                <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-warning-fg)', background: 'var(--c-warning-bg)', padding: '3px 8px', borderRadius: '6px' }}>
                                  Pending Save
                                </span>
                              ) : existing ? (
                                <button
                                  type="button"
                                  onClick={() => handleRemove(existing.id)}
                                  style={{ background: 'var(--c-success-bg)', border: '1px solid #A7F3D0', color: 'var(--c-success-fg)', padding: '3px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                                  title="Click to remove allocation"
                                >
                                  Assigned ✓ &times;
                                </button>
                              ) : (
                                <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600' }}>Unassigned</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      ) : (
      /* Main Table Card */
      <div
        style={{
          background: 'var(--c-surface)',
          border: '1px solid var(--c-border)',
          borderRadius: '14px',
          overflow: 'hidden',
          boxShadow: '0 1px 4px rgba(0,0,0,0.03)',
        }}
      >
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <input
            type="text"
            placeholder="Search faculty, subject, or degree program..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid var(--c-border)',
              fontSize: '13px',
              minWidth: '260px',
            }}
          />
        </div>

        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '650px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #f1f5f9', background: 'var(--c-surface)' }}>
                <th style={{ padding: '16px 20px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>
                  FACULTY
                </th>
                <th style={{ padding: '16px 20px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>
                  SUBJECT
                </th>
                <th style={{ padding: '16px 20px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>
                  PROGRAM &amp; SECTION
                </th>
                <th style={{ padding: '16px 20px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>
                  SEMESTER
                </th>
                <th style={{ padding: '16px 20px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase', textAlign: 'right' }}>
                  ACTIONS
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader rows={4} columns={5} />
              ) : paginatedItems && paginatedItems.length > 0 ? (
                paginatedItems.map((item) => (
                  <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '16px 20px', fontSize: '13px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                      {item.faculty_name}
                      {item.employee_code && (
                        <span style={{ display: 'block', fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '500' }}>
                          {item.employee_code}
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '16px 20px', fontSize: '13px', color: 'var(--c-text)', fontWeight: '500' }}>
                      {item.subject_code ? `${item.subject_code} - ` : ''}{item.subject_name}
                    </td>
                    <td style={{ padding: '16px 20px' }}>
                      <span
                        style={{
                          background: 'var(--c-brand-tint)',
                          color: 'var(--c-brand)',
                          padding: '4px 12px',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: '700',
                          border: '1px solid #EDE9FE',
                        }}
                      >
                        {item.cohort_name}
                      </span>
                    </td>
                    <td style={{ padding: '16px 20px', fontSize: '13px', color: 'var(--c-text)' }}>
                      {item.semester_name}
                    </td>
                    <td style={{ padding: '16px 20px', textAlign: 'right' }}>
                      <button
                        onClick={() => handleRemove(item.id)}
                        style={{
                          background: 'var(--c-danger-bg)',
                          color: 'var(--c-danger-fg)',
                          border: 'none',
                          padding: '6px 12px',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: '700',
                          cursor: 'pointer',
                        }}
                      >
                        <i className="fa-solid fa-trash-can" style={{ marginRight: '6px' }}></i>
                        Remove
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--c-text-muted)' }}>
                    <i className="fa-solid fa-folder-open" style={{ fontSize: '32px', color: '#cbd5e1', marginBottom: '12px', display: 'block' }}></i>
                    <p style={{ margin: 0, fontWeight: '600' }}>No subject allocations configured yet.</p>
                    <p style={{ margin: '4px 0 0', fontSize: '12px' }}>Click "Allocate Subject" to assign a faculty member to a course.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div style={{ padding: '14px 20px', borderTop: '1px solid #f1f5f9' }}>
          <TablePagination
            currentPage={currentPage}
            onPageChange={setCurrentPage}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            totalItems={totalItems}
            itemName="allocations"
          />
        </div>
      </div>
      )}

      {/* Allocation Slide-Over Drawer */}
      <div
        className={`drawer-overlay ${isModalOpen ? 'active' : ''}`}
        style={{
          display: isModalOpen ? 'flex' : 'none',
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          background: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(5px)',
          WebkitBackdropFilter: 'blur(5px)',
          justifyContent: 'flex-end',
          alignItems: 'stretch',
          zIndex: 99999,
          opacity: isModalOpen ? 1 : 0,
          pointerEvents: isModalOpen ? 'auto' : 'none',
          transition: 'opacity 0.25s ease',
        }}
        onClick={(e) => {
          if (e.target.classList.contains('drawer-overlay')) setIsModalOpen(false);
        }}
      >
        <div
          className="drawer-content"
          style={{
            maxWidth: '520px',
            width: '100%',
            height: '100vh',
            background: 'var(--c-surface)',
            display: 'flex',
            flexDirection: 'column',
            transform: isModalOpen ? 'translateX(0)' : 'translateX(100%)',
            transition: 'transform 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
            boxShadow: '-20px 0 50px rgba(0, 0, 0, 0.25)',
            borderTopLeftRadius: '20px',
            borderBottomLeftRadius: '20px',
            overflow: 'hidden',
          }}
        >
          <form onSubmit={handleAllocateSubmit} style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            {/* Drawer Header */}
            <div
              className="drawer-header"
              style={{
                background: 'var(--c-brand)',
                color: '#fff',
                padding: '20px 24px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexShrink: 0,
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: '#fff', display: 'flex', alignItems: 'center', gap: '9px' }}>
                  <i className="fa-solid fa-user-tie"></i>
                  Allocate Course to Faculty
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'rgba(255,255,255,0.85)' }}>
                  Assign faculty member, course subject, degree program, and class section
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                style={{
                  color: '#fff',
                  background: 'rgba(255, 255, 255, 0.2)',
                  border: 'none',
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '14px',
                  cursor: 'pointer',
                  transition: 'background 0.2s',
                }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            {/* Drawer Body */}
            <div className="drawer-body" style={{ padding: '18px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>
                  Faculty Member *
                </label>
                <select
                  value={formData.staff_id}
                  onChange={(e) => setFormData({ ...formData, staff_id: e.target.value })}
                  required
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', fontWeight: '600' }}
                >
                  <option value="">-- Select Faculty --</option>
                  {availableFaculty.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.code}) — Dept of {f.dept}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>
                  Subject Course *
                </label>
                <select
                  value={formData.subject_id}
                  onChange={(e) => handleSubjectChange(e.target.value)}
                  required
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', fontWeight: '600' }}
                >
                  <option value="">-- Select Course Subject --</option>
                  {(() => {
                    const selCohort = availableCohorts.find((c) => c.id === formData.cohort_id);
                    const filteredSubs = selCohort?.regulationId
                      ? availableSubjects.filter((s) => !s.regulationId || s.regulationId === selCohort.regulationId)
                      : availableSubjects;
                    return filteredSubs.map((s) => {
                      const regCode = s.regulation?.code || regulations.find((r) => r.id === s.regulationId)?.code;
                      return (
                        <option key={s.id} value={s.id}>
                          {s.code} - {s.name} {regCode ? `[${regCode}]` : ''} {s.departmentCode ? `[Dept: ${s.departmentCode}]` : ''}
                        </option>
                      );
                    });
                  })()}
                </select>
                {(() => {
                  const selSubj = availableSubjects.find((s) => s.id === formData.subject_id);
                  const selCohort = availableCohorts.find((c) => c.id === formData.cohort_id);
                  if (selSubj?.regulationId && selCohort?.regulationId && selSubj.regulationId !== selCohort.regulationId) {
                    const subjReg = selSubj.regulation?.code || regulations.find((r) => r.id === selSubj.regulationId)?.code || 'another regulation';
                    const cohortReg = selCohort.regulation?.code || regulations.find((r) => r.id === selCohort.regulationId)?.code || 'its regulation';
                    return (
                      <div style={{ marginTop: '8px', padding: '8px 12px', borderRadius: '8px', background: 'var(--c-warning-bg)', border: '1px solid #F59E0B', color: 'var(--c-warning-fg)', fontSize: '12px', fontWeight: '600' }}>
                        <i className="fa-solid fa-triangle-exclamation me-1"></i>
                        Regulation mismatch: this subject belongs to <strong>{subjReg}</strong>, while batch <strong>{selCohort.name}</strong> is on <strong>{cohortReg}</strong>. Students in this batch will not see assignments or marks for this subject.
                      </div>
                    );
                  }
                  return null;
                })()}
              </div>

              {/* Full Width Academic Degree Program */}
              <div>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>
                  Academic Degree Program <span className="text-danger">*</span>
                </label>
                <select
                  value={formData.cohort_id}
                  onChange={(e) => handleCohortChange(e.target.value)}
                  required
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', fontWeight: '600' }}
                >
                  <option value="">-- Select Degree Program --</option>
                  {availableCohorts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.regulation?.code || 'No Reg'} · {c.semesterName || `Semester ${c.currentSemester || 1}`}
                    </option>
                  ))}
                </select>
              </div>

              {/* Dependent Class Section & Semester Term */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>
                    Class Section *
                  </label>
                  <select
                    value={formData.section_id}
                    onChange={(e) => handleSectionChange(e.target.value)}
                    required
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px', fontWeight: '600' }}
                  >
                    {(() => {
                      const activeCohort = availableCohorts.find((c) => c.id === formData.cohort_id) || availableCohorts[0];
                      const secList = activeCohort?.sections || [];
                      if (secList.length === 0) {
                        return <option value="">No sections configured</option>;
                      }
                      return secList.map((sec) => (
                        <option key={sec.id} value={sec.id}>
                          {sec.name} {sec.maxStudents ? `(Intake: ${sec.maxStudents})` : ''}
                        </option>
                      ));
                    })()}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>
                    Semester Term *
                  </label>
                  <select
                    value={formData.semester_name}
                    onChange={(e) => setFormData({ ...formData, semester_name: e.target.value })}
                    required
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                  >
                    {(() => {
                      const selCohort = availableCohorts.find((c) => c.id === formData.cohort_id);
                      const maxSem = selCohort?.program?.durationYears ? Number(selCohort.program.durationYears) * 2 : 8;
                      const baseSems = availableSemesters.length > 0 ? availableSemesters : ['Semester 1', 'Semester 2', 'Semester 3', 'Semester 4', 'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8'];
                      const filteredSems = baseSems.filter((s, idx) => {
                        const label = typeof s === 'object' ? (s?.name || s?.semesterName || '') : String(s);
                        const m = label.match(/(\d+)/);
                        const num = m ? Number(m[1]) : idx + 1;
                        return num <= maxSem;
                      });
                      return filteredSems.map((s, i) => {
                        const semLabel = typeof s === 'object' ? (s?.name || s?.semesterName || `Semester ${i + 1}`) : s;
                        return <option key={i} value={semLabel}>{semLabel}</option>;
                      });
                    })()}
                  </select>
                </div>
              </div>


            </div>

            {/* Drawer Footer */}
            <div
              className="drawer-footer"
              style={{
                padding: '16px 24px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderTop: '1px solid var(--c-border)',
                background: 'var(--c-surface-subtle)',
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="btn btn-outline"
                style={{
                  padding: '9px 18px',
                  borderRadius: '8px',
                  border: '1px solid var(--c-border)',
                  background: 'var(--c-surface)',
                  fontWeight: '600',
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                style={{
                  padding: '10px 24px',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'var(--c-brand)',
                  color: '#ffffff',
                  fontWeight: '700',
                  fontSize: '13px',
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(124, 58, 237, 0.3)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <i className="fa-solid fa-check"></i>
                <span>Confirm Allocation</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default OrgFacultyAllocations;
