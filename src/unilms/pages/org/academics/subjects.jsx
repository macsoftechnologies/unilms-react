import React, { useState, useEffect, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog } from '../../../components';
import academicsService from '../../../services/academics.service';
import { facultyService } from '../../../services/faculty.service';
import staffService from '../../../services/staff.service';
import { notify } from '../../../utils/notify';

const OrgAcademicsSubjects = () => {
  // Enterprise Confirmation Dialog Hook
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const location = useLocation();
  const userRole = (localStorage.getItem('org_user_role') || 'admin').toLowerCase();
  const isFacultyUser = userRole === 'faculty' || location.pathname.includes('/faculty');

  // Dynamic Verified Faculty Privileges (isClassTeacher, isHOD)
  const [privileges, setPrivileges] = useState(() => {
    try {
      const cached = localStorage.getItem('unilms_privileges');
      if (cached) return JSON.parse(cached);
    } catch {}
    return {
      isFaculty: isFacultyUser,
      isClassTeacher: false,
      isHOD: false,
      designation: '',
      department: ''
    };
  });

  const [activeRole, setActiveRole] = useState(() => isFacultyUser ? 'faculty' : 'branches'); // 'branches' | 'faculty' | 'class_teacher' | 'hod'
  const [selectedProgramId, setSelectedProgramId] = useState(null); // null = branch cards list; '1'/'2' = branch detail
  const [selectedRegulationId, setSelectedRegulationId] = useState(null); // null = regulation cards list for selected branch
  
  useEffect(() => {
    if (isFacultyUser) {
      const fetchPrivs = async () => {
        try {
          const storedUser = localStorage.getItem('unilms_user');
          const parsed = storedUser ? JSON.parse(storedUser) : null;
          const res = await facultyService.getPrivileges({
            email: parsed?.email || localStorage.getItem('org_user_email'),
            staffId: parsed?.id
          });
          const privData = (res && res.isFaculty !== undefined) ? res : (res?.data || res);
          if (privData) {
            setPrivileges(privData);
            localStorage.setItem('unilms_privileges', JSON.stringify(privData));
          }
        } catch (e) {
          console.warn('Failed to fetch faculty privileges in subjects:', e);
        }
      };
      fetchPrivs();
    }
  }, [isFacultyUser]);
  
  const [programs, setPrograms] = useState([]);
  const [regulations, setRegulations] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [facultySubjects, setFacultySubjects] = useState([]);
  const [batchSubjectsList, setBatchSubjectsList] = useState([]);
  const [hodSubjectsList, setHodSubjectsList] = useState([]);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [drawerError, setDrawerError] = useState(null);
  const [loading, setLoading] = useState(false);

  // Modal Form State
  const [formProgramId, setFormProgramId] = useState('');
  const [formRegulationId, setFormRegulationId] = useState('');
  const [formSemesterId, setFormSemesterId] = useState('1');
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formShortName, setFormShortName] = useState('');
  const [formCredits, setFormCredits] = useState('4.0');
  const [formType, setFormType] = useState('Theory');
  const [formSessions, setFormSessions] = useState('45');
  const [formUnits, setFormUnits] = useState('5');
  const [formOutcomes, setFormOutcomes] = useState('6');
  const [formInternalMax, setFormInternalMax] = useState('40');
  const [formInternalPass, setFormInternalPass] = useState('16');
  const [formExternalMax, setFormExternalMax] = useState('60');
  const [formExternalPass, setFormExternalPass] = useState('24');

  const createEmptyBulkRow = (sem = '1') => ({
    semester: String(sem),
    code: '',
    name: '',
    shortName: '',
    type: 'Theory',
    credits: '4.0',
  });
  const [bulkRows, setBulkRows] = useState(() => [
    createEmptyBulkRow('1'),
    createEmptyBulkRow('1'),
    createEmptyBulkRow('1'),
  ]);
  const [bulkSaving, setBulkSaving] = useState(false);

  // Filters inside Branch detail view
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSemester, setFilterSemester] = useState('');
  const [filterType, setFilterType] = useState('');

  const loadSubjectsData = async () => {
    try {
      const [subsRes, progsRes, regsRes, allocsRes] = await Promise.allSettled([
        academicsService.getSubjects(),
        academicsService.getPrograms(),
        academicsService.getRegulations(),
        facultyService.getAllocations(),
      ]);

      const subs = subsRes.status === 'fulfilled' && Array.isArray(subsRes.value) ? subsRes.value : [];
      const progs = progsRes.status === 'fulfilled' && Array.isArray(progsRes.value) ? progsRes.value : [];
      const regs = regsRes.status === 'fulfilled' && Array.isArray(regsRes.value) ? regsRes.value : [];
      const allocs = allocsRes.status === 'fulfilled' && Array.isArray(allocsRes.value) ? allocsRes.value : [];
      setRegulations(regs);

      const formattedProgs = progs.map((p) => {
        const isAnnual = String(p.termType || 'SEMESTER').toUpperCase() === 'ANNUAL';
        const dur = Number(p.durationYears || 4);
        return {
          ...p,
          id: p.id,
          department_id: p.departmentId || p.department?.id,
          departmentId: p.departmentId || p.department?.id,
          code: p.code,
          name: p.name,
          department_name: p.department?.name || '—',
          department_code: p.department?.code || '—',
          termType: isAnnual ? 'ANNUAL' : 'SEMESTER',
          total_semesters: isAnnual ? dur : dur * 2,
        };
      });
      setPrograms(formattedProgs);

      const formattedSubs = subs.map((s) => {
        const matchedProg = s.programId
          ? formattedProgs.find((p) => p.id === s.programId)
          : formattedProgs.find((p) => p.department_id === s.departmentId);
        const semNum = s.semester || 1;
        const isAnnualSub = matchedProg?.termType === 'ANNUAL';
        return {
          ...s,
          program_id: s.programId || matchedProg?.id || '',
          regulation_id: s.regulationId || regs[0]?.id || '',
          regulation_code: s.regulation?.code || regs.find(r => r.id === s.regulationId)?.code || '',
          short_name: s.shortName || s.code,
          credits: Number(s.credits || 3.0),
          semester: semNum,
          semester_id: String(semNum),
          semester_name: isAnnualSub ? `Year ${semNum}` : `Semester ${semNum}`,
          sessions: s.sessions !== undefined ? s.sessions : 45,
          units: s.units !== undefined ? s.units : 5,
          outcomes: s.outcomes !== undefined ? s.outcomes : 6,
          internal_max: s.internalMax !== undefined ? s.internalMax : 40,
          internal_pass: s.internalPass !== undefined ? s.internalPass : 16,
          external_max: s.externalMax !== undefined ? s.externalMax : 60,
          external_pass: s.externalPass !== undefined ? s.externalPass : 24,
        };
      });
      setSubjects(formattedSubs);

      // --- 1. DYNAMIC COURSE FACULTY DATA (Tab 2) ---
      let dynamicFaculty = allocs.map((a) => ({
        id: a.id,
        code: a.subject?.code || 'N/A',
        name: a.subject?.name || 'Untitled Course',
        short_name: a.subject?.shortName || a.subject?.code || 'N/A',
        type: a.subject?.type || 'Theory',
        credits: Number(a.subject?.credits || 3.0),
        cohort_name: a.cohortName || '—',
        enrolled_count: a.enrolledCount || 0,
        faculty_name: a.staff ? `${a.staff.firstName} ${a.staff.lastName || ''}`.trim() : 'Unassigned',
        employee_code: a.staff?.employeeCode || '—',
        semester_name: a.semesterName || 'Semester 1',
        sessions: a.subject?.sessions || 45,
      }));

      // If no allocations yet, surface database subjects as ready-for-instruction
      if (dynamicFaculty.length === 0 && formattedSubs.length > 0) {
        dynamicFaculty = formattedSubs.map((s) => ({
          id: s.id,
          code: s.code,
          name: s.name,
          short_name: s.short_name,
          type: s.type || 'Theory',
          credits: s.credits,
          cohort_name: '—',
          enrolled_count: 0,
          faculty_name: 'Unassigned',
          employee_code: '—',
          semester_name: 'Semester 1',
          sessions: s.sessions,
        }));
      }
      setFacultySubjects(dynamicFaculty);

      // --- 2. DYNAMIC CLASS TEACHER BATCH DATA (Tab 3) ---
      const dynamicBatch = formattedSubs.map((s) => {
        const matchingAlloc = allocs.find((a) => a.subjectId === s.id);
        return {
          id: s.id,
          code: s.code,
          name: s.name,
          subject_type: s.type || 'Theory',
          type: s.type || 'Theory',
          credits: s.credits,
          faculty_name: matchingAlloc?.staff
            ? `${matchingAlloc.staff.firstName} ${matchingAlloc.staff.lastName || ''}`.trim()
            : 'Unassigned',
          employee_code: matchingAlloc?.staff?.employeeCode || '—',
          attendance_avg: '—',
        };
      });
      setBatchSubjectsList(dynamicBatch);

      // --- 3. DYNAMIC HOD DESK DATA (Tab 4) ---
      const dynamicHod = formattedSubs.map((s) => {
        const matchingAlloc = allocs.find((a) => a.subjectId === s.id);
        const assignedProf = matchingAlloc?.staff
          ? `${matchingAlloc.staff.firstName} ${matchingAlloc.staff.lastName || ''}`.trim()
          : 'Pending Allocation';
        const empCode = matchingAlloc?.staff?.employeeCode || 'UNASSIGNED';

        const rawSem = matchingAlloc?.semesterName || s.semesterName || s.semester || (s.semesterNumber ? `Semester ${s.semesterNumber}` : null);
        const semesterName = rawSem ? (rawSem.toString().toLowerCase().includes('semester') ? rawSem : `Semester ${rawSem}`) : 'Semester 1';

        return {
          id: s.id,
          code: s.code,
          name: s.name,
          semester_name: semesterName,
          faculty_name: assignedProf,
          employee_code: empCode,
          allocated_faculty: assignedProf,
          department: s.department?.name || '—',
          workload_hours: 4,
          credits: s.credits,
          type: s.type || 'Theory',
          status: matchingAlloc ? 'Allocated' : 'Pending',
        };
      });
      setHodSubjectsList(dynamicHod);
    } catch (e) {
      console.warn('Failed to fetch subjects or programs:', e);
      setSubjects([]);
      setPrograms([]);
    }
  };

  useEffect(() => {
    loadSubjectsData();
  }, []);

  // Sync role and program with window.location.hash (#curriculum, #faculty, #class-teacher, #hod, #BTECH-CSE)
  useEffect(() => {
    const rawHash = (window.location.hash || '').replace('#', '').trim();
    if (!rawHash) {
      setActiveRole('branches');
      setSelectedProgramId(null);
      return;
    }

    const lower = rawHash.toLowerCase();
    if (lower === 'faculty') {
      setActiveRole('faculty');
      setSelectedProgramId(null);
      return;
    }
    if (lower === 'class-teacher' || lower === 'class_teacher') {
      setActiveRole('class_teacher');
      setSelectedProgramId(null);
      return;
    }
    if (lower === 'hod') {
      setActiveRole('hod');
      setSelectedProgramId(null);
      return;
    }

    // Role is branches / curriculum
    setActiveRole('branches');
    let branchCode = rawHash;
    if (lower.startsWith('curriculum/')) {
      branchCode = rawHash.substring(11);
    } else if (lower === 'curriculum') {
      setSelectedProgramId(null);
      return;
    }

    if (programs.length > 0 && branchCode) {
      const match = programs.find(
        (p) => p.code?.toUpperCase() === branchCode.toUpperCase() || p.id === branchCode
      );
      if (match) setSelectedProgramId(match.id);
    }
  }, [location.hash, programs]);

  const handleRoleChange = (role) => {
    if (isFacultyUser) {
      if (role === 'class_teacher' && !privileges.isClassTeacher) return;
      if (role === 'hod' && !privileges.isHOD) return;
      if (role === 'branches' && !privileges.isHOD) return;
    }
    setActiveRole(role);
    if (role === 'branches') {
      const match = programs.find((p) => p.id === selectedProgramId);
      window.location.hash = match ? `curriculum/${match.code}` : 'curriculum';
    } else if (role === 'faculty') {
      window.location.hash = 'faculty';
    } else if (role === 'class_teacher') {
      window.location.hash = 'class-teacher';
    } else if (role === 'hod') {
      window.location.hash = 'hod';
    }
    setLoading(true);
    setTimeout(() => setLoading(false), 300);
  };

  const selectProgram = (prog) => {
    setSelectedProgramId(prog.id);
    setSelectedRegulationId(null);
    window.location.hash = `curriculum/${prog.code}`;
  };

  const backToBranches = () => {
    setSelectedProgramId(null);
    setSelectedRegulationId(null);
    window.location.hash = 'curriculum';
  };

  const selectRegulation = (reg) => {
    setSelectedRegulationId(reg.id);
  };

  const backToRegulations = () => {
    setSelectedRegulationId(null);
  };

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const openAddModal = (progId, regId) => {
    setEditingSubjectId(null);
    const targetProgId = selectedProgramId || progId || (programs[0]?.id || '');
    const targetRegId = selectedRegulationId || regId || (regulations[0]?.id || '');
    setFormProgramId(targetProgId);
    setFormRegulationId(targetRegId);
    setFormSemesterId('1');
    setFormCode('');
    setFormName('');
    setFormShortName('');
    setFormCredits('4.0');
    setFormType('Theory');
    setShowAdvanced(false);
    setDrawerError(null);
    setBulkRows([createEmptyBulkRow('1'), createEmptyBulkRow('1'), createEmptyBulkRow('1')]);
    setIsAddModalOpen(true);
  };

  const updateBulkRow = (idx, field, value) => {
    setBulkRows((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)));
  };

  const addBulkRows = (count = 1) => {
    setBulkRows((prev) => {
      const lastSem = prev[prev.length - 1]?.semester || '1';
      return [...prev, ...Array.from({ length: count }, () => createEmptyBulkRow(lastSem))];
    });
  };

  const removeBulkRow = (idx) => {
    setBulkRows((prev) => (prev.length <= 1 ? [createEmptyBulkRow('1')] : prev.filter((_, i) => i !== idx)));
  };

  const handleDownloadSampleExcel = () => {
    const activeFormProg = programs.find((p) => p.id === formProgramId) || currentProgram;
    const isAnnual = activeFormProg?.termType === 'ANNUAL';
    const sampleRows = isAnnual
      ? [
          { Semester: 1, Code: 'DP101', Name: 'Pharmaceutics - I', ShortName: 'PHARM-I', Type: 'Theory', Credits: 4 },
          { Semester: 1, Code: 'DP102', Name: 'Pharmaceutical Chemistry Lab', ShortName: 'PCHEM-L', Type: 'Lab', Credits: 2 },
          { Semester: 2, Code: 'DP201', Name: 'Pharmacology', ShortName: 'PHARMACOL', Type: 'Theory', Credits: 4 },
        ]
      : [
          { Semester: 1, Code: 'CS101', Name: 'Programming in C', ShortName: 'C-PROG', Type: 'Theory', Credits: 4 },
          { Semester: 1, Code: 'CS102', Name: 'C Programming Lab', ShortName: 'C-LAB', Type: 'Lab', Credits: 2 },
          { Semester: 2, Code: 'CS201', Name: 'Data Structures & Algorithms', ShortName: 'DSA', Type: 'Theory', Credits: 4 },
        ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Subjects');
    XLSX.writeFile(wb, `${activeFormProg?.code || 'subjects'}_sample_template.xlsx`);
  };

  const handleExcelUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      if (!Array.isArray(rawRows) || rawRows.length === 0) {
        showToast('The uploaded Excel/CSV file is empty.');
        return;
      }
      const mapped = rawRows
        .map((r) => {
          const norm = {};
          Object.keys(r).forEach((k) => {
            norm[String(k).trim().toLowerCase().replace(/[^a-z0-9]/g, '')] = r[k];
          });
          const rawSem = String(norm.semester ?? norm.term ?? norm.year ?? '1').replace(/\D/g, '') || '1';
          const code = String(norm.code ?? norm.subjectcode ?? '').trim().toUpperCase();
          const name = String(norm.name ?? norm.subjectname ?? norm.title ?? '').trim();
          const shortName = String(norm.shortname ?? norm.alias ?? code).trim();
          const typeRaw = String(norm.type ?? norm.subjecttype ?? 'Theory').trim();
          const validTypes = ['Theory', 'Lab', 'Specialization', 'Professional Elective', 'Mini-Project', 'Project'];
          const matchedType = validTypes.find((t) => t.toLowerCase() === typeRaw.toLowerCase()) || 'Theory';
          const credits = String(norm.credits ?? '4.0').trim() || '4.0';
          return { semester: rawSem, code, name, shortName, type: matchedType, credits };
        })
        .filter((r) => r.code || r.name);

      if (mapped.length === 0) {
        showToast('No valid Subject Code / Name columns found in the file.');
        return;
      }
      setBulkRows(mapped);
      showToast(`Loaded ${mapped.length} subject row(s) from ${file.name}. Review credits below and click Save All.`);
    } catch (err) {
      showToast('Failed to read Excel/CSV file: ' + err.message);
    }
  };

  const openEditModal = (sub) => {
    setEditingSubjectId(sub.id);
    setFormProgramId(sub.program_id || sub.programId || (programs[0]?.id || ''));
    setFormRegulationId(sub.regulation_id || sub.regulationId || (regulations[0]?.id || ''));
    setFormSemesterId(String(sub.semester || sub.semester_id || '1'));
    setFormCode(sub.code);
    setFormName(sub.name);
    setFormShortName(sub.short_name || '');
    setFormCredits(String(sub.credits));
    setFormType(sub.type || 'Theory');
    setFormSessions(String(sub.sessions || 45));
    setFormUnits(String(sub.units || 5));
    setFormOutcomes(String(sub.outcomes || 6));
    setFormInternalMax(String(sub.internal_max || 40));
    setFormInternalPass(String(sub.internal_pass || 16));
    setFormExternalMax(String(sub.external_max || 60));
    setFormExternalPass(String(sub.external_pass || 24));
    setDrawerError(null);
    setIsAddModalOpen(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setDrawerError(null);
    const isEdit = Boolean(editingSubjectId);

    if (!isEdit) {
      const validRows = bulkRows.filter((r) => r.code.trim() && r.name.trim());
      if (validRows.length === 0) {
        const msg = 'Please enter at least one Subject Code and Subject Name (or upload an Excel file).';
        setDrawerError(msg);
        showToast(msg);
        return;
      }
      const newCreditsTotal = validRows.reduce((sum, r) => sum + (parseFloat(r.credits) || 0), 0);
      const targetProg = programs.find((p) => p.id === formProgramId);
      const targetReg = regulations.find((r) => r.id === formRegulationId);
      const confirmed = await confirm({
        title: `Confirm Save ${validRows.length} Subject${validRows.length === 1 ? '' : 's'}`,
        message: `Save ${validRows.length} subject(s) to ${targetProg?.code || 'Program'} (${targetReg?.code || 'Regulation'})?`,
        details: [
          `Subjects to create: ${validRows.length}`,
          `Total Credits Adding: +${newCreditsTotal}`,
        ],
        confirmText: `Yes, Save ${validRows.length} Subject${validRows.length === 1 ? '' : 's'}`,
        variant: 'success',
        icon: 'fa-solid fa-table-list',
      });
      if (!confirmed) return;

      setBulkSaving(true);
      const deptId = targetProg?.department_id || targetProg?.departmentId || null;
      const failedRows = [];
      let savedCount = 0;

      for (const row of validRows) {
        try {
          await academicsService.createSubject({
            code: row.code.trim().toUpperCase(),
            name: row.name.trim(),
            shortName: row.shortName.trim() || row.code.trim().toUpperCase(),
            programId: formProgramId || null,
            regulationId: formRegulationId || null,
            semester: parseInt(row.semester, 10) || 1,
            departmentId: deptId,
            credits: parseFloat(row.credits) || 3.0,
            type: row.type || 'Theory',
            sessions: parseInt(formSessions, 10) || 45,
            units: parseInt(formUnits, 10) || 5,
            outcomes: parseInt(formOutcomes, 10) || 6,
            internalMax: parseInt(formInternalMax, 10) || 40,
            internalPass: parseInt(formInternalPass, 10) || 16,
            externalMax: parseInt(formExternalMax, 10) || 60,
            externalPass: parseInt(formExternalPass, 10) || 24,
          });
          savedCount += 1;
        } catch (err) {
          failedRows.push({ ...row, _err: err.response?.data?.message || err.message });
        }
      }

      setBulkSaving(false);
      await loadSubjectsData();

      if (failedRows.length > 0) {
        setBulkRows(failedRows);
        const msg = `Saved ${savedCount} subject(s); ${failedRows.length} failed (kept in table): ${failedRows[0]._err}`;
        setDrawerError(msg);
        showToast(msg);
      } else {
        showToast(`Successfully added ${savedCount} subject(s) to ${targetReg?.code || 'curriculum'}!`);
        setIsAddModalOpen(false);
      }
      return;
    }

    if (!formCode.trim() || !formName.trim()) return;

    const confirmed = await confirm({
      title: 'Confirm Update Subject',
      message: `Save modifications for subject "${formCode.trim().toUpperCase()} - ${formName.trim()}"?`,
      details: [
        `Code: ${formCode.trim().toUpperCase()}`,
        `Title: ${formName.trim()}`,
        `Credits: ${parseFloat(formCredits) || 3.0} Credits`,
        `Type: ${formType}`,
        `Lecture Sessions: ${parseInt(formSessions) || 45} Hours`
      ],
      confirmText: 'Yes, Update Subject',
      variant: 'primary',
      icon: 'fa-solid fa-pen-to-square'
    });
    if (!confirmed) return;

    try {
      const targetProg = programs.find(p => p.id === formProgramId);
      const deptId = targetProg?.department_id || targetProg?.departmentId;

      const payload = {
        code: formCode.trim().toUpperCase(),
        name: formName.trim(),
        shortName: formShortName.trim() || formCode.trim().toUpperCase(),
        programId: formProgramId || null,
        regulationId: formRegulationId || null,
        semester: parseInt(formSemesterId, 10) || 1,
        departmentId: deptId || null,
        credits: parseFloat(formCredits) || 3.0,
        type: formType,
        sessions: parseInt(formSessions) || 45,
        units: parseInt(formUnits) || 5,
        outcomes: parseInt(formOutcomes) || 6,
        internalMax: parseInt(formInternalMax) || 40,
        internalPass: parseInt(formInternalPass) || 16,
        externalMax: parseInt(formExternalMax) || 60,
        externalPass: parseInt(formExternalPass) || 24,
      };

      await academicsService.updateSubject(editingSubjectId, payload);
      showToast(`Subject ${formCode.trim().toUpperCase()} updated successfully!`);
      await loadSubjectsData();
      setIsAddModalOpen(false);
    } catch (err) {
      notify('Failed to save subject: ' + (err.response?.data?.message || err.message), 'error');
    }
  };

  const handleDeleteSubject = async (id, code) => {
    const confirmed = await confirm({
      title: 'Confirm Delete Academic Subject',
      message: `Permanently delete course subject "${code}"?`,
      details: 'This will remove the course curriculum, syllabus mapping, faculty allocations, and timetable slots associated with this subject.',
      confirmText: 'Yes, Delete Subject',
      variant: 'danger',
      icon: 'fa-solid fa-trash-can'
    });
    if (!confirmed) return;

    try {
      await academicsService.deleteSubject(id);
      showToast(`Subject ${code} removed.`);
      await loadSubjectsData();
    } catch (err) {
      notify('Failed to delete subject: ' + (err.response?.data?.message || err.message), 'error');
    }
  };

  // Program metrics calculation
  const getProgramMetrics = (progId) => {
    const progSubs = subjects.filter(s => s.program_id === progId);
    const totalCredits = progSubs.reduce((acc, curr) => acc + (parseFloat(curr.credits) || 0), 0);
    return {
      count: progSubs.length,
      credits: totalCredits
    };
  };

  const currentProgram = programs.find(p => p.id === selectedProgramId);
  const currentRegulation = regulations.find(r => r.id === selectedRegulationId);
  const currentProgramSubjects = selectedProgramId
    ? subjects
        .filter(s => s.program_id === selectedProgramId)
        .filter(s => !selectedRegulationId || s.regulation_id === selectedRegulationId)
        .filter(s => {
          const q = searchQuery.toLowerCase();
          const matchesQuery = !q || s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q) || (s.short_name && s.short_name.toLowerCase().includes(q));
          const matchesSem = !filterSemester || s.semester_id === filterSemester;
          const matchesType = !filterType || s.type === filterType;
          return matchesQuery && matchesSem && matchesType;
        })
    : [];

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedSubjects,
    totalItems
  } = useTablePagination(currentProgramSubjects, 10);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedProgramId, selectedRegulationId, searchQuery, filterSemester, filterType, setCurrentPage]);

  // Persona 1: Faculty search, filter & pagination
  const [facultySearchQuery, setFacultySearchQuery] = useState('');
  const [facultyFilterType, setFacultyFilterType] = useState('');

  const filteredFacultySubjects = useMemo(() => {
    return facultySubjects.filter((sub) => {
      const q = facultySearchQuery.toLowerCase();
      const matchSearch =
        !q ||
        sub.code.toLowerCase().includes(q) ||
        sub.name.toLowerCase().includes(q) ||
        (sub.short_name && sub.short_name.toLowerCase().includes(q));
      const matchType = !facultyFilterType || sub.type.toLowerCase().includes(facultyFilterType.toLowerCase());
      return matchSearch && matchType;
    });
  }, [facultySubjects, facultySearchQuery, facultyFilterType]);

  const facultyPagination = useTablePagination(filteredFacultySubjects, 10);

  // Persona 2: Class Teacher search, filter & pagination
  const [batchSearchQuery, setBatchSearchQuery] = useState('');
  const [batchFilterType, setBatchFilterType] = useState('');

  const filteredBatchSubjects = useMemo(() => {
    return batchSubjectsList.filter((sub) => {
      const q = batchSearchQuery.toLowerCase();
      const matchSearch =
        !q ||
        sub.code.toLowerCase().includes(q) ||
        sub.name.toLowerCase().includes(q) ||
        sub.faculty_name.toLowerCase().includes(q) ||
        sub.employee_code.toLowerCase().includes(q);
      const matchType = !batchFilterType || (sub.subject_type || sub.type).toLowerCase() === batchFilterType.toLowerCase();
      return matchSearch && matchType;
    });
  }, [batchSubjectsList, batchSearchQuery, batchFilterType]);

  const batchPagination = useTablePagination(filteredBatchSubjects, 10);

  // Persona 3: HOD search, filter & pagination
  const [hodSearchQuery, setHodSearchQuery] = useState('');
  const [hodFilterSemester, setHodFilterSemester] = useState('');

  const availableHodSemesters = useMemo(() => {
    const semSet = new Set();
    for (let i = 1; i <= 8; i++) {
      semSet.add(`Semester ${i}`);
    }
    hodSubjectsList.forEach((sub) => {
      if (sub.semester_name) {
        semSet.add(sub.semester_name);
      }
    });
    return Array.from(semSet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [hodSubjectsList]);

  const filteredHodSubjects = useMemo(() => {
    return hodSubjectsList.filter((sub) => {
      const q = hodSearchQuery.toLowerCase();
      const matchSearch =
        !q ||
        sub.code.toLowerCase().includes(q) ||
        sub.name.toLowerCase().includes(q) ||
        sub.faculty_name.toLowerCase().includes(q) ||
        sub.employee_code.toLowerCase().includes(q);
      const matchSem = !hodFilterSemester || sub.semester_name.toLowerCase().includes(hodFilterSemester.toLowerCase());
      return matchSearch && matchSem;
    });
  }, [hodSubjectsList, hodSearchQuery, hodFilterSemester]);

  const hodPagination = useTablePagination(filteredHodSubjects, 10);

  const handleManualRefresh = () => {
    setLoading(true);
    loadSubjectsData().then(() => setLoading(false));
  };

  return (
    <>
      <section className="view-section active">
        {toastMsg && (
          <div style={{ background: '#10B981', color: '#fff', padding: '12px 18px', borderRadius: '10px', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '600', fontSize: '13px' }}>
              <i className="fa-solid fa-circle-check"></i>
              {toastMsg}
            </div>
            <button onClick={() => setToastMsg(null)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '13.5px' }}>
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>
        )}

        {/* Global Academic Instruction Header Banner */}
        <div style={{ background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 60%, #4338ca 100%)', borderRadius: '16px', padding: '20px 24px', color: '#fff', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', boxShadow: '0 10px 25px -8px rgba(79, 70, 229, 0.35)' }}>
          <div style={{ flex: '1 1 auto', minWidth: '280px' }}>
            <div style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.8px', color: '#a5b4fc', marginBottom: '6px', display: 'inline-flex', alignItems: 'center', gap: '6px', width: 'auto', height: 'auto', minWidth: 'auto', boxShadow: 'none' }}>
              <i className="fa-solid fa-graduation-cap"></i> Academic Instruction &amp; Curriculum Portal
            </div>
            <h1 style={{ fontSize: '18px', fontWeight: '700', margin: '0 0 4px', color: '#ffffff', lineHeight: 1.3 }}>
              {activeRole === 'branches' && 'Department Curriculum & Academic Course Subjects'}
              {activeRole === 'faculty' && 'My subjects'}
              {activeRole === 'class_teacher' && (batchSubjectsList.length > 0 && batchSubjectsList[0]?.cohort_name ? `Class Teacher Batch Curriculum — ${batchSubjectsList[0].cohort_name}` : 'Class Teacher Batch Curriculum')}
              {activeRole === 'hod' && 'Department Curriculum & Faculty Allocation Matrix'}
            </h1>
            <div style={{ fontSize: '12.5px', color: '#cbd5e1', lineHeight: 1.4 }}>
              {activeRole === 'branches' && 'Manage semester-wise subjects, credits, syllabus units, and degree requirements'}
              {activeRole === 'faculty' && 'Operational teaching suite • Take lecture attendance, enter continuous evaluations, and map outcomes'}
              {activeRole === 'class_teacher' && (batchSubjectsList.length > 0 && batchSubjectsList[0]?.cohort_name ? `Proctoring desk for ${batchSubjectsList[0].cohort_name} • Review all semester subjects, faculty in-charge, and attendance health` : 'Proctoring desk • Review all semester subjects, faculty in-charge, and attendance health')}
              {activeRole === 'hod' && 'Cross-faculty syllabus completion audit and AICTE teaching workloads'}
            </div>
          </div>

          {/* Persona Switcher: Only render if user has multiple authorized contexts */}
          {(!isFacultyUser || privileges.isClassTeacher || privileges.isHOD) && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px', flexShrink: 0 }}>
              <div style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: '#e0e7ff', letterSpacing: '0.5px' }}>Switch Role Context:</div>
              <div style={{ display: 'inline-flex', background: 'rgba(255, 255, 255, 0.12)', border: '1px solid rgba(255, 255, 255, 0.2)', padding: '3px', borderRadius: '12px', backdropFilter: 'blur(8px)', gap: '4px' }}>
                {(!isFacultyUser || privileges.isHOD) && (
                  <button
                    type="button"
                    onClick={() => { handleRoleChange('branches'); setSelectedProgramId(null); }}
                    style={{
                      padding: '6px 14px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: '700',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      background: activeRole === 'branches' ? '#fff' : 'transparent',
                      color: activeRole === 'branches' ? '#1e1b4b' : '#fff'
                    }}
                  >
                    <i className="fa-solid fa-graduation-cap"></i> Branch Curriculum
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleRoleChange('faculty')}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontWeight: '700',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: activeRole === 'faculty' ? '#fff' : 'transparent',
                    color: activeRole === 'faculty' ? '#1e1b4b' : '#fff'
                  }}
                >
                  <i className="fa-solid fa-chalkboard-user"></i> Course Faculty
                </button>
                {(!isFacultyUser || privileges.isClassTeacher) && (
                  <button
                    type="button"
                    onClick={() => handleRoleChange('class_teacher')}
                    style={{
                      padding: '6px 14px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: '700',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      background: activeRole === 'class_teacher' ? '#fff' : 'transparent',
                      color: activeRole === 'class_teacher' ? '#1e1b4b' : '#fff'
                    }}
                  >
                    <i className="fa-solid fa-users-rectangle"></i> Class Teacher
                  </button>
                )}
                {(!isFacultyUser || privileges.isHOD) && (
                  <button
                    type="button"
                    onClick={() => handleRoleChange('hod')}
                    style={{
                      padding: '6px 14px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: '700',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      background: activeRole === 'hod' ? '#fff' : 'transparent',
                      color: activeRole === 'hod' ? '#1e1b4b' : '#fff'
                    }}
                  >
                    <i className="fa-solid fa-landmark"></i> HOD Desk
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ========================================================
            VIEW 1: BRANCH CURRICULUM (Default & Matches Screenshot!)
            ======================================================== */}
        {activeRole === 'branches' && (
          <>
            {/* If NO branch is selected -> Show the 2 Program Cards View from Screenshot */}
            {selectedProgramId === null ? (
              <div>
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
                        background: 'linear-gradient(135deg, #2563EB, #1D4ED8)',
                        color: '#fff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '20px',
                        boxShadow: '0 4px 14px rgba(37, 99, 235, 0.3)'
                      }}
                    >
                      <i className="fa-solid fa-book-open"></i>
                    </div>
                    <div>
                      <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                        Subjects
                      </h2>
                      <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                        Subjects, electives and credits.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Top 3 Stat Cards from Screenshot */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '16px' }}>
                  <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                      <i className="fa-solid fa-diagram-project"></i>
                    </div>
                    <div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '600', textTransform: 'uppercase' }}>Total Programs</div>
                      <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--text-primary)' }}>{programs.length}</div>
                    </div>
                  </div>

                  <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                      <i className="fa-solid fa-book-bookmark"></i>
                    </div>
                    <div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '600', textTransform: 'uppercase' }}>Total Subjects</div>
                      <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--text-primary)' }}>{subjects.length}</div>
                    </div>
                  </div>

                  <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(59, 130, 246, 0.1)', color: '#2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                      <i className="fa-solid fa-layer-group"></i>
                    </div>
                    <div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '600', textTransform: 'uppercase' }}>Active Semesters</div>
                      <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--text-primary)' }}>8</div>
                    </div>
                  </div>
                </div>

                {/* Program Cards Grid matching user's screenshot exactly! */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 360px), 1fr))', gap: '20px' }}>
                  {programs.map(prog => {
                    const metrics = getProgramMetrics(prog.id);
                    return (
                      <div
                        key={prog.id}
                        style={{
                          background: 'var(--card-bg, #fff)',
                          border: '1px solid var(--border-color)',
                          borderRadius: '16px',
                          padding: '22px',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          boxShadow: '0 4px 20px rgba(0,0,0,0.03)'
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                            <span style={{ background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)', fontWeight: '700', fontSize: '12px', padding: '4px 10px', borderRadius: '6px', letterSpacing: '0.5px' }}>
                              {prog.code}
                            </span>
                            <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', background: 'var(--bg-main, #f1f5f9)', padding: '4px 10px', borderRadius: '6px' }}>
                              Dept: {prog.department_code}
                            </span>
                          </div>

                          <h3 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)', lineHeight: '1.4' }}>
                            {prog.name}
                          </h3>

                          <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '18px' }}>
                            {prog.department_name}
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', padding: '12px', background: 'var(--bg-main, #f8fafc)', borderRadius: '10px', marginBottom: '20px', textAlign: 'center' }}>
                            <div>
                              <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-brand)' }}>{metrics.count}</div>
                              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '600' }}>Subjects</div>
                            </div>
                            <div>
                              <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-success-fg)' }}>{metrics.credits}</div>
                              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '600' }}>Credits</div>
                            </div>
                            <div>
                              <div style={{ fontSize: '14px', fontWeight: '700', color: '#2563EB' }}>{prog.total_semesters}</div>
                              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '600' }}>Semesters</div>
                            </div>
                          </div>
                        </div>

                        <div>
                          <button
                            type="button"
                            onClick={() => selectProgram(prog)}
                            className="btn btn-primary"
                            style={{
                              width: '100%',
                              background: 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)',
                              border: 'none',
                              padding: '11px 16px',
                              fontWeight: '700',
                              fontSize: '13px',
                              borderRadius: '10px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '8px',
                              color: '#fff',
                              cursor: 'pointer',
                              boxShadow: '0 4px 12px rgba(2, 132, 199, 0.25)'
                            }}
                          >
                            <i className="fa-solid fa-eye"></i> View &amp; Manage Subjects
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : selectedRegulationId === null ? (
              /* Level 2: Program Selected -> Show Regulation Cards for this Program */
              <div>
                <div style={{ marginBottom: '20px' }}>
                  <button
                    type="button"
                    onClick={() => backToBranches()}
                    style={{
                      background: 'none',
                      border: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '13px',
                      fontWeight: '700',
                      color: 'var(--c-brand)',
                      cursor: 'pointer',
                      padding: 0,
                      marginBottom: '12px'
                    }}
                  >
                    <i className="fa-solid fa-arrow-left"></i> Back to All Academic Branches
                  </button>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '700', color: 'var(--text-primary)' }}>
                          {currentProgram?.name}
                        </h2>
                        <span style={{ background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)', fontWeight: '700', fontSize: '12px', padding: '4px 10px', borderRadius: '6px' }}>
                          {currentProgram?.code}
                        </span>
                      </div>
                      <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                        {currentProgram?.department_name} &bull; Select a Curriculum Regulation to manage its subjects &amp; credits
                      </div>
                    </div>
                  </div>
                </div>

                {regulations.length === 0 ? (
                  <div className="card" style={{ padding: '40px 24px', textAlign: 'center', borderRadius: '14px', border: '1px solid var(--border-color)' }}>
                    <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '6px' }}>
                      No Academic Regulations Configured
                    </div>
                    <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                      Create regulations (e.g. R24, R26) in Academics &rarr; Regulations first.
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '18px' }}>
                    {regulations.map((reg) => {
                      const regSubs = subjects.filter(
                        (s) => s.program_id === selectedProgramId && s.regulation_id === reg.id
                      );
                      const allocated = regSubs.reduce((acc, s) => acc + (parseFloat(s.credits) || 0), 0);
                      const target = Number(reg.totalCredits) || 160;
                      const left = Math.max(0, target - allocated);
                      return (
                        <div
                          key={reg.id}
                          onClick={() => selectRegulation(reg)}
                          className="card"
                          style={{
                            padding: '20px',
                            borderRadius: '14px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--card-bg, #fff)',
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
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                              <span style={{ background: 'rgba(124, 58, 237, 0.12)', color: 'var(--c-brand)', fontWeight: '700', fontSize: '13px', padding: '4px 10px', borderRadius: '8px' }}>
                                {reg.code}
                              </span>
                              <span style={{ fontSize: '12px', fontWeight: '700', color: left > 0 ? '#4F46E5' : '#059669' }}>
                                {allocated} / {target} Credits
                              </span>
                            </div>
                            <h3 style={{ margin: '0 0 4px', fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                              {reg.name}
                            </h3>
                            <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                              {regSubs.length} Subject{regSubs.length === 1 ? '' : 's'} configured &bull; Pass: {reg.passPercentage ?? 40}%
                            </div>
                          </div>

                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{
                              width: '100%',
                              padding: '8px 12px',
                              borderRadius: '8px',
                              fontSize: '12.5px',
                              fontWeight: '700',
                              color: 'var(--c-brand)',
                              borderColor: 'rgba(124, 58, 237, 0.35)',
                              cursor: 'pointer',
                            }}
                          >
                            Manage {reg.code} Curriculum &rarr;
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* Level 3: Program + Regulation Selected -> Show Regulation-Scoped Subjects Table View */
              <div>
                <div style={{ marginBottom: '20px' }}>
                  <button
                    type="button"
                    onClick={() => backToRegulations()}
                    style={{
                      background: 'none',
                      border: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '13px',
                      fontWeight: '700',
                      color: 'var(--c-brand)',
                      cursor: 'pointer',
                      padding: 0,
                      marginBottom: '12px'
                    }}
                  >
                    <i className="fa-solid fa-arrow-left"></i> Back to {currentProgram?.code} Regulations
                  </button>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '700', color: 'var(--text-primary)' }}>
                          {currentProgram?.name}
                        </h2>
                        <span style={{ background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)', fontWeight: '700', fontSize: '12px', padding: '4px 10px', borderRadius: '6px' }}>
                          {currentProgram?.code}
                        </span>
                        <span style={{ background: 'rgba(13, 148, 136, 0.12)', color: '#0F766E', fontWeight: '700', fontSize: '12px', padding: '4px 10px', borderRadius: '6px' }}>
                          {currentRegulation?.code} — {currentRegulation?.name}
                        </span>
                      </div>
                      <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span>{currentProgram?.department_name}</span>
                        <span>&bull;</span>
                        <span>{currentProgramSubjects.length} Course Subjects</span>
                        <span>&bull;</span>
                        {(() => {
                          const regSubjects = subjects.filter(
                            (s) => s.program_id === selectedProgramId && s.regulation_id === selectedRegulationId
                          );
                          const allocated = regSubjects.reduce((acc, s) => acc + (parseFloat(s.credits) || 0), 0);
                          const target = Number(currentRegulation?.totalCredits) || Number(currentProgram?.total_credits || currentProgram?.totalCredits) || ((currentProgram?.durationYears || 4) * 40) || 160;
                          const left = Math.max(0, target - allocated);
                          return (
                            <span style={{ fontWeight: '700', color: left > 0 ? '#4F46E5' : '#059669', background: left > 0 ? 'rgba(79, 70, 229, 0.08)' : 'rgba(5, 150, 105, 0.08)', padding: '2px 8px', borderRadius: '6px' }}>
                              {allocated} / {target} Total Credits ({left} Left)
                            </span>
                          );
                        })()}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '10px' }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => openAddModal(selectedProgramId, selectedRegulationId)}
                        style={{
                          background: 'var(--c-brand)',
                          border: 'none',
                          padding: '10px 18px',
                          fontWeight: '700',
                          borderRadius: '10px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '8px',
                          color: '#fff',
                          cursor: 'pointer',
                          boxShadow: '0 4px 14px rgba(124, 58, 237, 0.25)'
                        }}
                      >
                        <i className="fa-solid fa-plus-circle"></i> Add Subject to this Branch
                      </button>
                    </div>
                  </div>
                </div>

                {/* Search & Filter Toolbar */}
                <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '16px 20px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
                  <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', flex: 1, maxWidth: '750px' }}>
                    <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
                      <i className="fa-solid fa-search" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)', fontSize: '13px' }}></i>
                      <input
                        type="text"
                        placeholder="Search code, title, alias in this branch..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="form-control"
                        style={{ paddingLeft: '36px', height: '38px', fontSize: '13px', borderRadius: '8px' }}
                      />
                    </div>

                    <select
                      value={filterSemester}
                      onChange={(e) => setFilterSemester(e.target.value)}
                      className="form-control"
                      style={{ width: 'auto', minWidth: '150px', height: '38px', fontSize: '13px', borderRadius: '8px' }}
                    >
                      <option value="">All Semesters</option>
                      <option value="1">Semester 1</option>
                      <option value="2">Semester 2</option>
                      <option value="3">Semester 3</option>
                      <option value="4">Semester 4</option>
                      <option value="5">Semester 5</option>
                      <option value="6">Semester 6</option>
                      <option value="7">Semester 7</option>
                      <option value="8">Semester 8</option>
                    </select>

                    <select
                      value={filterType}
                      onChange={(e) => setFilterType(e.target.value)}
                      className="form-control"
                      style={{ width: 'auto', minWidth: '140px', height: '38px', fontSize: '13px', borderRadius: '8px' }}
                    >
                      <option value="">All Types</option>
                      <option value="Theory">Theory</option>
                      <option value="Lab">Lab</option>
                      <option value="Specialization">Specialization</option>
                    </select>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                      Total in Branch: <strong>{currentProgramSubjects.length}</strong>
                    </span>
                  </div>
                </div>

                {/* Subjects Table */}
                <div className="table-container" style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', overflow: 'hidden' }}>
                  <table className="data-table" style={{ width: '100%', margin: 0 }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-main, #f8fafc)' }}>
                        <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Code</th>
                        <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Subject Title</th>
                        <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Type</th>
                        <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Semester</th>
                        <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>Credits</th>
                        <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        <TableSkeletonLoader columns={6} rows={pageSize || 5} />
                      ) : paginatedSubjects.length > 0 ? (
                        paginatedSubjects.map(sub => (
                          <tr key={sub.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                            <td style={{ padding: '14px 18px' }}>
                              <span style={{ background: 'rgba(124, 58, 237, 0.08)', color: 'var(--c-brand)', fontWeight: '700', fontSize: '12.5px', padding: '4px 10px', borderRadius: '6px', fontFamily: 'monospace' }}>
                                {sub.code}
                              </span>
                            </td>
                            <td style={{ padding: '14px 18px' }}>
                              <div style={{ fontWeight: '700', color: 'var(--text-primary)', fontSize: '13px' }}>
                                {sub.name}
                              </div>
                              {sub.short_name && (
                                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                  Alias: <span style={{ fontWeight: '600' }}>{sub.short_name}</span>
                                </div>
                              )}
                            </td>
                            <td style={{ padding: '14px 18px' }}>
                              <span style={{
                                fontWeight: '700',
                                fontSize: '12px',
                                padding: '4px 10px',
                                borderRadius: '12px',
                                background: sub.type === 'Lab' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(59, 130, 246, 0.1)',
                                color: sub.type === 'Lab' ? '#059669' : '#2563EB',
                                display: 'inline-block'
                              }}>
                                {sub.type}
                              </span>
                            </td>
                            <td style={{ padding: '14px 18px', fontWeight: '600', color: 'var(--text-primary)', fontSize: '13px' }}>
                              <div>{sub.semester_name}</div>
                              {sub.regulation_code && (
                                <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '2px' }}>Reg: {sub.regulation_code}</div>
                              )}
                            </td>
                            <td style={{ padding: '14px 18px' }}>
                              <span style={{ background: 'var(--bg-main, #f1f5f9)', color: 'var(--text-primary)', fontWeight: '700', fontSize: '12.5px', padding: '3px 10px', borderRadius: '6px' }}>
                                {sub.credits} Credits
                              </span>
                            </td>
                            <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                              <div className="action-buttons" style={{ display: 'inline-flex', gap: '6px', justifyContent: 'flex-end' }}>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(sub)}
                                  className="btn-icon"
                                  title="Edit Subject"
                                  style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'none', color: 'var(--text-primary)', cursor: 'pointer' }}
                                >
                                  <i className="fa-solid fa-pen"></i>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSubject(sub.id, sub.code)}
                                  className="btn-icon text-danger"
                                  title="Delete Subject"
                                  style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'none', color: 'var(--c-danger-fg)', cursor: 'pointer' }}
                                >
                                  <i className="fa-solid fa-trash"></i>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="6" style={{ textAlign: 'center', padding: '28px', color: 'var(--text-secondary)' }}>
                            <i className="fa-solid fa-book-open" style={{ fontSize: '32px', marginBottom: '10px', opacity: 0.4, display: 'block' }}></i>
                            No subjects found for this branch matching current filters.
                            <div style={{ marginTop: '12px' }}>
                              <button
                                type="button"
                                onClick={() => openAddModal(selectedProgramId)}
                                className="btn btn-primary"
                                style={{ background: 'var(--c-brand)', border: 'none', padding: '8px 16px', borderRadius: '8px', fontSize: '12.5px', color: '#fff', cursor: 'pointer' }}
                              >
                                <i className="fa-solid fa-plus-circle me-1"></i> Add Subject Now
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
                    itemName="subjects"
                  />
                </div>
              </div>
            )}
          </>
        )}

        {/* ========================================================
            VIEW 2: COURSE FACULTY WORKBENCH
            ======================================================== */}
        {activeRole === 'faculty' && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '22px' }}>
              <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                  <i className="fa-solid fa-book-bookmark"></i>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '700', textTransform: 'uppercase' }}>Allocated Courses</div>
                  <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--text-primary)' }}>{facultySubjects.length} Subjects</div>
                  <div style={{ fontSize: '12px', color: 'var(--c-brand)', fontWeight: '600' }}>Active Teaching Load</div>
                </div>
              </div>

              <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                  <i className="fa-solid fa-clock"></i>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '700', textTransform: 'uppercase' }}>Weekly Teaching Credits</div>
                  <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-success-fg)' }}>
                    {facultySubjects.reduce((acc, s) => acc + (Number(s.credits) || 0), 0).toFixed(1)} Credits
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    {facultySubjects.length > 0 ? 'Complies with AICTE Norms' : 'No active teaching load'}
                  </div>
                </div>
              </div>

              <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(59, 130, 246, 0.1)', color: '#2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                  <i className="fa-solid fa-users"></i>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '700', textTransform: 'uppercase' }}>Target Cohorts</div>
                  <div style={{ fontSize: '15px', fontWeight: '700', color: '#2563EB' }}>
                    {facultySubjects.length > 0 ? `${new Set(facultySubjects.map(s => s.cohort_name || s.semester_name).filter(Boolean)).size} Cohort(s)` : '0 Cohorts'}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    {facultySubjects.length > 0 ? `${facultySubjects.reduce((acc, s) => acc + (Number(s.enrolled_count) || 0), 0)} Enrolled Students` : 'No allocated teaching sections'}
                  </div>
                </div>
              </div>

              <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(245, 158, 11, 0.1)', color: 'var(--c-warning-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                  <i className="fa-solid fa-award"></i>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '700', textTransform: 'uppercase' }}>OBE Course Outcomes</div>
                  <div style={{ fontSize: '20px', fontWeight: '700', color: facultySubjects.length > 0 ? '#059669' : '#94A3B8' }}>
                    {facultySubjects.length > 0 ? 'Active' : '—'}
                  </div>
                  <div style={{ fontSize: '12px', color: facultySubjects.length > 0 ? '#059669' : 'var(--text-secondary)', fontWeight: '600'}}>
                    {facultySubjects.length > 0 ? <><i className="fa-solid fa-circle-check me-1"></i> OBE Framework Active</> : 'Awaiting Course Allocations'}
                  </div>
                </div>
              </div>
            </div>

            {/* Faculty Filter & Search Toolbar */}
            <div
              style={{
                background: 'var(--card-bg, #fff)',
                border: '1px solid var(--border-color, var(--c-border))',
                borderRadius: '12px',
                padding: '10px 14px',
                marginBottom: '16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px'
              }}
            >
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', flex: 1, maxWidth: '750px' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: 'min(100%, 200px)' }}>
                  <i className="fa-solid fa-search" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}></i>
                  <input
                    type="text"
                    placeholder="Filter by course code, title, or alias..."
                    value={facultySearchQuery}
                    onChange={(e) => setFacultySearchQuery(e.target.value)}
                    style={{
                      width: '100%',
                      paddingLeft: '36px',
                      paddingRight: '12px',
                      height: '32px',
                      fontSize: '12px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-color, var(--c-border))',
                      background: 'var(--bg-main, #ffffff)',
                      color: 'var(--text-main, #1e293b)',
                      outline: 'none'
                    }}
                  />
                </div>

                <select
                  value={facultyFilterType}
                  onChange={(e) => setFacultyFilterType(e.target.value)}
                  style={{
                    width: 'auto',
                    minWidth: '140px',
                    height: '32px',
                    fontSize: '12px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color, var(--c-border))',
                    background: 'var(--bg-main, #ffffff)',
                    color: 'var(--text-main, #1e293b)',
                    padding: '0 10px',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="">All Course Types</option>
                  <option value="Theory">Theory</option>
                  <option value="Lab">Lab</option>
                  <option value="Theory + Lab">Theory + Lab</option>
                </select>

                <button
                  type="button"
                  onClick={handleManualRefresh}
                  className="btn btn-outline"
                  title="Refresh Table Data"
                  style={{ height: '32px', padding: '0 12px', borderRadius: '8px', fontSize: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', color: 'var(--c-text)', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
                >
                  <i className={`fa-solid fa-arrows-rotate ${loading ? 'fa-spin' : ''}`} style={{ color: 'var(--c-brand)' }}></i>
                  <span>Refresh</span>
                </button>
              </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <Link
                  to="/unilms/org/attendance"
                  className="btn btn-outline"
                  style={{
                    padding: '6px 12px',
                    borderRadius: '7px',
                    fontWeight: '700',
                    fontSize: '12px',
                    textDecoration: 'none',
                    border: '1px solid var(--c-border)',
                    background: 'var(--c-surface)',
                    color: 'var(--c-text)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <i className="fa-solid fa-clipboard-user" style={{ color: 'var(--c-success-fg)' }}></i> Take Attendance
                </Link>
                <Link
                  to="/unilms/org/assessments"
                  className="btn btn-outline"
                  style={{
                    padding: '6px 12px',
                    borderRadius: '7px',
                    fontWeight: '700',
                    fontSize: '12px',
                    textDecoration: 'none',
                    border: '1px solid var(--c-border)',
                    background: 'var(--c-surface)',
                    color: 'var(--c-text)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <i className="fa-solid fa-file-pen" style={{ color: '#2563EB' }}></i> Enter Marks
                </Link>
                <Link
                  to="/unilms/org/obe/matrix"
                  className="btn btn-primary"
                  style={{
                    background: 'var(--c-brand)',
                    border: 'none',
                    padding: '6px 12px',
                    borderRadius: '7px',
                    fontWeight: '700',
                    fontSize: '12px',
                    textDecoration: 'none',
                    color: '#ffffff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 2px 8px rgba(124, 58, 237, 0.25)'
                  }}
                >
                  <i className="fa-solid fa-award"></i> CO-PO Matrix
                </Link>
              </div>
            </div>

            <div className="table-container" style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', overflow: 'hidden' }}>
              <table className="data-table" style={{ width: '100%', minWidth: '680px', borderCollapse: 'collapse', margin: 0 }}>
                <thead>
                  <tr style={{ background: 'var(--bg-main, #f8fafc)', borderBottom: '1px solid var(--border-color, var(--c-border))' }}>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'left', color: 'var(--text-secondary, #64748b)' }}>Course Code</th>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'left', color: 'var(--text-secondary, #64748b)' }}>Subject Title &amp; Alias</th>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'left', color: 'var(--text-secondary, #64748b)' }}>Target Cohort</th>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'left', color: 'var(--text-secondary, #64748b)' }}>Type</th>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'left', color: 'var(--text-secondary, #64748b)' }}>Credits</th>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'right', color: 'var(--text-secondary, #64748b)' }}>Faculty Quick Tools</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <TableSkeletonLoader columns={6} rows={facultyPagination.pageSize || 5} />
                  ) : facultyPagination.paginatedItems.length > 0 ? (
                    facultyPagination.paginatedItems.map(sub => {
                      const isLab = sub.type.toLowerCase().includes('lab');
                      return (
                        <tr key={sub.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '9px 12px' }}>
                            <span style={{ background: 'rgba(124, 58, 237, 0.08)', color: 'var(--c-brand)', fontWeight: '700', fontSize: '13px', padding: '5px 11px', borderRadius: '6px', fontFamily: 'monospace' }}>
                              {sub.code}
                            </span>
                          </td>
                          <td style={{ padding: '9px 12px' }}>
                            <div style={{ fontWeight: '700', color: 'var(--text-primary)', fontSize: '12.5px' }}>{sub.name}</div>
                            {sub.short_name && (
                              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                Alias: <span style={{ fontWeight: '600', color: 'var(--c-brand)' }}>{sub.short_name}</span>
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '9px 12px' }}>
                            <div style={{ fontWeight: '600', color: 'var(--text-primary)', fontSize: '13px' }}>{sub.cohort_name}</div>
                            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{sub.enrolled_count} Enrolled Students</div>
                          </td>
                          <td style={{ padding: '9px 12px' }}>
                            <span style={{
                              fontWeight: '700',
                              fontSize: '12px',
                              padding: '4px 10px',
                              borderRadius: '12px',
                              background: isLab ? 'rgba(16, 185, 129, 0.1)' : 'rgba(59, 130, 246, 0.1)',
                              color: isLab ? '#059669' : '#2563EB',
                              border: isLab ? '1px solid rgba(16, 185, 129, 0.2)' : '1px solid rgba(59, 130, 246, 0.2)',
                              display: 'inline-block'
                            }}>
                              {sub.type}
                            </span>
                          </td>
                          <td style={{ padding: '9px 12px' }}>
                            <span style={{ background: 'var(--bg-main, #f1f5f9)', color: 'var(--text-primary)', fontWeight: '700', fontSize: '12.5px', padding: '4px 10px', borderRadius: '6px' }}>
                              {sub.credits.toFixed(1)} Credits
                            </span>
                          </td>
                          <td style={{ padding: '9px 12px', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '6px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                              <Link to="/unilms/org/attendance" className="btn btn-outline" style={{ padding: '4px 8px', borderRadius: '5px', fontSize: '12px', fontWeight: '600', color: 'var(--c-success-fg)', background: 'var(--c-surface)', border: '1px solid #d1d5db', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <i className="fa-solid fa-clipboard-user"></i> Attendance
                              </Link>
                              <Link to="/unilms/org/assessments" className="btn btn-outline" style={{ padding: '4px 8px', borderRadius: '5px', fontSize: '12px', fontWeight: '600', color: '#2563EB', background: 'var(--c-surface)', border: '1px solid #d1d5db', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <i className="fa-solid fa-file-pen"></i> Marks
                              </Link>
                              <Link to="/unilms/org/obe/matrix" className="btn btn-outline" style={{ padding: '4px 8px', borderRadius: '5px', fontSize: '12px', fontWeight: '600', color: '#0891B2', background: 'var(--c-surface)', border: '1px solid #d1d5db', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <i className="fa-solid fa-award"></i> CO-PO
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="6" style={{ textAlign: 'center', padding: '36px', color: 'var(--text-secondary, #64748b)' }}>
                        No allocated subjects found matching your filter criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              {/* Standardized Table Pagination */}
              <TablePagination
                currentPage={facultyPagination.currentPage}
                totalItems={facultyPagination.totalItems}
                pageSize={facultyPagination.pageSize}
                pageSizeOptions={[10, 25, 50, 100]}
                onPageChange={facultyPagination.setCurrentPage}
                onPageSizeChange={facultyPagination.setPageSize}
                itemName="allocated courses"
              />
            </div>
          </div>
        )}

        {/* ========================================================
            VIEW 3: CLASS TEACHER PROCTORING VIEW
            Matches reference screenshot with in-table loader & pagination
            ======================================================== */}
        {activeRole === 'class_teacher' && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '22px' }}>
              <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                  <i className="fa-solid fa-users-line"></i>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '700', textTransform: 'uppercase' }}>Class Teacher Section</div>
                  <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-primary)' }}>
                    {batchSubjectsList.length > 0 ? (batchSubjectsList[0]?.cohort_name || 'Active Batch') : 'Unassigned'}
                  </div>
                  <div style={{ fontSize: '12px', color: batchSubjectsList.length > 0 ? '#059669' : 'var(--text-secondary)', fontWeight: '600' }}>
                    {batchSubjectsList.length > 0 ? `${batchSubjectsList.length} Active Courses` : 'No Class Teacher Section Assigned'}
                  </div>
                </div>
              </div>

              <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(79, 70, 229, 0.1)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                  <i className="fa-solid fa-chart-pie"></i>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '700', textTransform: 'uppercase' }}>Cumulative Attendance</div>
                  <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-brand)' }}>
                    {batchSubjectsList.length > 0 ? 'Active' : '—'}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    {batchSubjectsList.length > 0 ? 'Batch Course Schedule Live' : 'No Attendance Records'}
                  </div>
                </div>
              </div>

              <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(239, 68, 68, 0.1)', color: 'var(--c-danger-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                  <i className="fa-solid fa-triangle-exclamation"></i>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '700', textTransform: 'uppercase' }}>Defaulters Watchlist</div>
                  <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-success-fg)' }}>0 Students</div>
                  <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: '600' }}>No Attendance Defaulters</div>
                </div>
              </div>

              <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(245, 158, 11, 0.1)', color: 'var(--c-warning-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                  <i className="fa-solid fa-envelope-open-text"></i>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '700', textTransform: 'uppercase' }}>Pending Leaves &amp; OD</div>
                  <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-text-muted)' }}>0 Requests</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>No Pending Leave/OD Requests</div>
                </div>
              </div>
            </div>

            <div style={{ marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--text-primary, #1e293b)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-book-open" style={{ color: 'var(--c-success-fg)' }}></i> {batchSubjectsList.length > 0 && batchSubjectsList[0]?.cohort_name ? `${batchSubjectsList[0].cohort_name} Semester Curriculum & Teaching Faculty` : 'Batch Semester Curriculum & Teaching Faculty'}
              </h3>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  className="btn btn-outline"
                  title="Refresh Table Data"
                  style={{ padding: '8px 14px', borderRadius: '8px', fontSize: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', color: 'var(--c-text)', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
                >
                  <i className={`fa-solid fa-arrows-rotate ${loading ? 'fa-spin' : ''}`} style={{ color: 'var(--c-success-fg)' }}></i>
                  <span>Refresh</span>
                </button>
                <Link
                  to="/unilms/faculty/class_teacher_monitor"
                  className="btn btn-primary"
                  style={{ background: '#059669', border: 'none', padding: '9px 16px', borderRadius: '8px', fontWeight: '700', fontSize: '12.5px', textDecoration: 'none', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <i className="fa-solid fa-clipboard-check"></i> Open Proctor &amp; Defaulter Desk
                </Link>
              </div>
            </div>

            {/* Class Teacher Search & Filter Bar */}
            <div
              style={{
                background: 'var(--card-bg, #fff)',
                border: '1px solid var(--border-color, var(--c-border))',
                borderRadius: '12px',
                padding: '10px 14px',
                marginBottom: '16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px'
              }}
            >
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', flex: 1, maxWidth: '750px' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: 'min(100%, 200px)' }}>
                  <i className="fa-solid fa-search" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}></i>
                  <input
                    type="text"
                    placeholder="Filter by course code, title, or faculty member..."
                    value={batchSearchQuery}
                    onChange={(e) => setBatchSearchQuery(e.target.value)}
                    style={{
                      width: '100%',
                      paddingLeft: '36px',
                      paddingRight: '12px',
                      height: '32px',
                      fontSize: '12px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-color, var(--c-border))',
                      background: 'var(--bg-main, #ffffff)',
                      color: 'var(--text-main, #1e293b)',
                      outline: 'none'
                    }}
                  />
                </div>

                <select
                  value={batchFilterType}
                  onChange={(e) => setBatchFilterType(e.target.value)}
                  style={{
                    width: 'auto',
                    minWidth: '140px',
                    height: '32px',
                    fontSize: '12px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color, var(--c-border))',
                    background: 'var(--bg-main, #ffffff)',
                    color: 'var(--text-main, #1e293b)',
                    padding: '0 10px',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="">All Course Types</option>
                  <option value="Theory">Theory</option>
                  <option value="Lab">Lab</option>
                </select>
              </div>
            </div>

            {/* Batch Curriculum Data Table matching Screenshot */}
            <div className="table-container" style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color, var(--c-border))', borderRadius: '14px', overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%', boxShadow: '0 4px 15px rgba(0,0,0,0.02)' }}>
              <table className="data-table" style={{ width: '100%', minWidth: '680px', borderCollapse: 'collapse', margin: 0 }}>
                <thead>
                  <tr style={{ background: 'var(--bg-main, #f8fafc)', borderBottom: '1px solid var(--border-color, var(--c-border))' }}>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'left', color: 'var(--text-secondary, #64748b)' }}>Code</th>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'left', color: 'var(--text-secondary, #64748b)' }}>Course Title</th>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'left', color: 'var(--text-secondary, #64748b)' }}>Assigned Faculty Member</th>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'left', color: 'var(--text-secondary, #64748b)' }}>Type</th>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'left', color: 'var(--text-secondary, #64748b)' }}>Credits</th>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'right', color: 'var(--text-secondary, #64748b)' }}>Batch Attendance</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <TableSkeletonLoader columns={6} rows={batchPagination.pageSize || 5} />
                  ) : batchPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan="6" style={{ textAlign: 'center', padding: '36px', color: 'var(--text-secondary, #64748b)' }}>
                        No batch courses found matching your filter criteria.
                      </td>
                    </tr>
                  ) : (
                    batchPagination.paginatedItems.map(bSub => (
                      <tr key={bSub.id} style={{ borderBottom: '1px solid var(--border-color, var(--c-border))' }}>
                        <td style={{ padding: '9px 12px' }}>
                          <span style={{ background: 'rgba(5, 150, 105, 0.08)', color: 'var(--c-success-fg)', fontWeight: '700', fontSize: '13px', padding: '5px 11px', borderRadius: '6px', fontFamily: 'monospace' }}>
                            {bSub.code}
                          </span>
                        </td>
                        <td style={{ padding: '14px 18px', fontWeight: '700', color: 'var(--text-primary, #1e293b)', fontSize: '12.5px' }}>
                          {bSub.name}
                        </td>
                        <td style={{ padding: '9px 12px' }}>
                          <div style={{ fontWeight: '700', color: '#1f2937', fontSize: '13px' }}>
                            {bSub.faculty_name}
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--text-secondary, #64748b)' }}>{bSub.employee_code}</div>
                        </td>
                        <td style={{ padding: '9px 12px' }}>
                          <span style={{ background: bSub.subject_type.toLowerCase() === 'lab' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(124, 58, 237, 0.1)', color: bSub.subject_type.toLowerCase() === 'lab' ? '#059669' : '#7C3AED', fontWeight: '700', fontSize: '12px', padding: '4px 10px', borderRadius: '12px' }}>
                            {bSub.subject_type}
                          </span>
                        </td>
                        <td style={{ padding: '14px 18px', fontWeight: '700', color: 'var(--text-primary, #1e293b)' }}>
                          {bSub.credits} cr
                        </td>
                        <td style={{ padding: '9px 12px', textAlign: 'right' }}>
                          <span style={{ background: 'rgba(16, 185, 129, 0.15)', color: 'var(--c-success-fg)', fontWeight: '700', fontSize: '12px', padding: '4px 10px', borderRadius: '12px' }}>
                            {bSub.attendance_avg} Batch Att.
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              {/* Standardized Table Pagination */}
              <TablePagination
                currentPage={batchPagination.currentPage}
                totalItems={batchPagination.totalItems}
                pageSize={batchPagination.pageSize}
                pageSizeOptions={[10, 25, 50, 100]}
                onPageChange={batchPagination.setCurrentPage}
                onPageSizeChange={batchPagination.setPageSize}
                itemName="batch courses"
              />
            </div>
          </div>
        )}

        {/* ========================================================
            VIEW 4: HOD DESK
            ======================================================== */}
        {activeRole === 'hod' && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '22px' }}>
              <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                  <i className="fa-solid fa-network-wired"></i>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '700', textTransform: 'uppercase' }}>Department Faculty</div>
                  <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-primary)' }}>
                    {hodSubjectsList.filter((s) => s.status === 'Allocated').length} Allocated / {hodSubjectsList.length} Courses
                  </div>
                  <div style={{ fontSize: '12px', color: hodSubjectsList.length > 0 ? '#059669' : 'var(--text-secondary)', fontWeight: '600' }}>
                    {hodSubjectsList.length > 0 ? `${Math.round((hodSubjectsList.filter((s) => s.status === 'Allocated').length / hodSubjectsList.length) * 100)}% Workload Allocated` : '0% Workload Allocated'}
                  </div>
                </div>
              </div>

              <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(245, 158, 11, 0.1)', color: 'var(--c-warning-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                  <i className="fa-solid fa-award"></i>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '700', textTransform: 'uppercase' }}>NBA Tier-1 Attainment</div>
                  <div style={{ fontSize: '20px', fontWeight: '700', color: hodSubjectsList.length > 0 && hodSubjectsList.some(s => s.status === 'Allocated') ? '#D97706' : '#94A3B8' }}>
                    {hodSubjectsList.length > 0 && hodSubjectsList.some(s => s.status === 'Allocated') ? `${Math.round((hodSubjectsList.filter((s) => s.status === 'Allocated').length / hodSubjectsList.length) * 100)}% Overall` : '—'}
                  </div>
                  <div style={{ fontSize: '12px', color: hodSubjectsList.some(s => s.status === 'Allocated') ? '#059669' : 'var(--text-secondary)', fontWeight: '600' }}>
                    {hodSubjectsList.some(s => s.status === 'Allocated') ? (
                      Math.round((hodSubjectsList.filter((s) => s.status === 'Allocated').length / hodSubjectsList.length) * 100) >= 75
                        ? <><i className="fa-solid fa-circle-check me-1"></i> NBA Target Met</>
                        : <><i className="fa-solid fa-clock me-1"></i> Attainment In Progress</>
                    ) : 'Awaiting Faculty Allocation'}
                  </div>
                </div>
              </div>
            </div>

            <div style={{ marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--text-primary, #1e293b)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-network-wired" style={{ color: 'var(--c-brand)' }}></i> Department Courses &amp; Faculty Workload Matrix
              </h3>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  className="btn btn-outline"
                  title="Refresh Table Data"
                  style={{ padding: '8px 14px', borderRadius: '8px', fontSize: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', color: 'var(--c-text)', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
                >
                  <i className={`fa-solid fa-arrows-rotate ${loading ? 'fa-spin' : ''}`} style={{ color: 'var(--c-brand)' }}></i>
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* HOD Search & Filter Bar */}
            <div
              style={{
                background: 'var(--card-bg, #fff)',
                border: '1px solid var(--border-color, var(--c-border))',
                borderRadius: '12px',
                padding: '10px 14px',
                marginBottom: '16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px'
              }}
            >
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', flex: 1, maxWidth: '750px' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: 'min(100%, 200px)' }}>
                  <i className="fa-solid fa-search" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}></i>
                  <input
                    type="text"
                    placeholder="Filter by course code, title, or allocated faculty..."
                    value={hodSearchQuery}
                    onChange={(e) => setHodSearchQuery(e.target.value)}
                    style={{
                      width: '100%',
                      paddingLeft: '36px',
                      paddingRight: '12px',
                      height: '32px',
                      fontSize: '12px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-color, var(--c-border))',
                      background: 'var(--bg-main, #ffffff)',
                      color: 'var(--text-main, #1e293b)',
                      outline: 'none'
                    }}
                  />
                </div>

                <select
                  value={hodFilterSemester}
                  onChange={(e) => setHodFilterSemester(e.target.value)}
                  style={{
                    width: 'auto',
                    minWidth: '150px',
                    height: '32px',
                    fontSize: '12px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color, var(--c-border))',
                    background: 'var(--bg-main, #ffffff)',
                    color: 'var(--text-main, #1e293b)',
                    padding: '0 10px',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="">All Semesters</option>
                  {availableHodSemesters.map((sem) => (
                    <option key={sem} value={sem}>{sem}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="table-container" style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', overflow: 'hidden' }}>
              <table className="data-table" style={{ width: '100%', minWidth: '680px', borderCollapse: 'collapse', margin: 0 }}>
                <thead>
                  <tr style={{ background: 'var(--bg-main, #f8fafc)', borderBottom: '1px solid var(--border-color, var(--c-border))' }}>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'left', color: 'var(--text-secondary, #64748b)' }}>Code</th>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'left', color: 'var(--text-secondary, #64748b)' }}>Course Title</th>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'left', color: 'var(--text-secondary, #64748b)' }}>Allocated Faculty</th>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'left', color: 'var(--text-secondary, #64748b)' }}>Semester / Batch</th>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'left', color: 'var(--text-secondary, #64748b)' }}>Credits</th>
                    <th style={{ padding: '9px 12px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'right', color: 'var(--text-secondary, #64748b)' }}>Syllabus Progress</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <TableSkeletonLoader columns={6} rows={hodPagination.pageSize || 5} />
                  ) : hodPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan="6" style={{ textAlign: 'center', padding: '36px', color: 'var(--text-secondary, #64748b)' }}>
                        No department courses found matching your filter criteria.
                      </td>
                    </tr>
                  ) : (
                    hodPagination.paginatedItems.map(hSub => (
                      <tr key={hSub.id} style={{ borderBottom: '1px solid var(--border-color, var(--c-border))' }}>
                        <td style={{ padding: '9px 12px' }}>
                          <span style={{ background: 'rgba(124, 58, 237, 0.08)', color: 'var(--c-brand)', fontWeight: '700', fontSize: '13px', padding: '5px 11px', borderRadius: '6px', fontFamily: 'monospace' }}>
                            {hSub.code}
                          </span>
                        </td>
                        <td style={{ padding: '14px 18px', fontWeight: '700', color: 'var(--text-primary, #1e293b)', fontSize: '12.5px' }}>
                          {hSub.name}
                        </td>
                        <td style={{ padding: '9px 12px' }}>
                          <div style={{ fontWeight: '700', color: '#1f2937', fontSize: '13px' }}>
                            {hSub.faculty_name}
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--text-secondary, #64748b)' }}>{hSub.employee_code}</div>
                        </td>
                        <td style={{ padding: '14px 18px', fontSize: '13px', color: 'var(--text-primary, #1e293b)', fontWeight: '600' }}>
                          {hSub.semester_name}
                        </td>
                        <td style={{ padding: '14px 18px', fontWeight: '700', color: 'var(--text-primary, #1e293b)' }}>
                          {hSub.credits} cr
                        </td>
                        <td style={{ padding: '9px 12px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                            <div style={{ width: '80px', height: '6px', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
                              <div style={{ width: `${hSub.syllabus_progress}%`, height: '100%', background: '#10b981' }}></div>
                            </div>
                            <span style={{ fontWeight: '700', fontSize: '12px', color: 'var(--c-success-fg)' }}>{hSub.syllabus_progress}%</span>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              {/* Standardized Table Pagination */}
              <TablePagination
                currentPage={hodPagination.currentPage}
                totalItems={hodPagination.totalItems}
                pageSize={hodPagination.pageSize}
                pageSizeOptions={[10, 25, 50, 100]}
                onPageChange={hodPagination.setCurrentPage}
                onPageSizeChange={hodPagination.setPageSize}
                itemName="department courses"
              />
            </div>
          </div>
        )}
      </section>

      {/* ========================================================
          ADD / EDIT SUBJECT DRAWER MODAL
          Configured with full visibility, slide-in animation & backdrop
          ======================================================== */}
      <div
        className={`drawer-overlay ${isAddModalOpen ? 'active' : ''}`}
        id="addModal"
        style={{
          display: isAddModalOpen ? 'flex' : 'none',
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          background: 'rgba(0, 0, 0, 0.55)',
          backdropFilter: 'blur(4px)',
          justifyContent: 'flex-end',
          alignItems: 'stretch',
          zIndex: 99999,
          opacity: isAddModalOpen ? 1 : 0,
          pointerEvents: isAddModalOpen ? 'auto' : 'none',
          transition: 'opacity 0.3s ease'
        }}
        onClick={(e) => {
          if (e.target.id === 'addModal') setIsAddModalOpen(false);
        }}
      >
        <div
          className="drawer-content"
          style={{
            maxWidth: editingSubjectId ? '600px' : '940px',
            width: '100%',
            height: '100vh',
            background: 'var(--c-surface)',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '-15px 0 40px rgba(0,0,0,0.2)',
            transform: isAddModalOpen ? 'translateX(0)' : 'translateX(100%)',
            transition: 'transform 0.35s cubic-bezier(0.16, 1, 0.3, 1)'
          }}
        >
          <form onSubmit={handleFormSubmit} style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <div className="drawer-header" style={{ background: 'var(--c-brand)', color: '#fff', padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: '#fff' }}>
                  <i className="fa-solid fa-book-bookmark me-2"></i>
                  {editingSubjectId ? 'Edit Subject Details' : 'Batch Add Subjects (Grid / Excel Import)'}
                </h3>
                <div style={{ fontSize: '12px', color: '#e9d5ff', marginTop: '2px' }}>
                  Configure course code, credits, semester, and examination syllabus
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                style={{ color: '#fff', background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer' }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div className="drawer-body" style={{ padding: '18px', overflowY: 'auto', flex: 1 }}>
              {drawerError && (
                <div style={{ background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', padding: '10px 14px', borderRadius: '10px', marginBottom: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', fontSize: '13px', fontWeight: '600' }}>
                  <span><i className="fa-solid fa-circle-exclamation me-2"></i>{drawerError}</span>
                  <button type="button" onClick={() => setDrawerError(null)} style={{ background: 'none', border: 'none', color: 'var(--c-danger-fg)', cursor: 'pointer', fontSize: '13.5px' }}>&times;</button>
                </div>
              )}
              {/* Program, Regulation & Semester */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                <div className="form-group">
                  <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>
                    Program <span className="text-danger" style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <select
                    className="form-control"
                    required
                    value={formProgramId}
                    onChange={(e) => setFormProgramId(e.target.value)}
                    disabled={selectedProgramId !== null}
                    style={{
                      fontSize: '13px',
                      fontWeight: '600',
                      background: selectedProgramId !== null ? '#f8fafc' : '#fff',
                      cursor: selectedProgramId !== null ? 'not-allowed' : 'pointer'
                    }}
                  >
                    {programs.map(p => (
                      <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                    ))}
                  </select>
                  {selectedProgramId !== null && (
                    <small style={{ color: 'var(--c-text-muted)', fontSize: '12px', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <i className="fa-solid fa-lock" style={{ color: '#0284C7' }}></i>
                      <span>Fixed to branch: <strong>{currentProgram?.code}</strong></span>
                    </small>
                  )}
                </div>

                {editingSubjectId && (() => {
                  const activeFormProg = programs.find((p) => p.id === formProgramId) || currentProgram;
                  const isAnnualFormProg = activeFormProg?.termType === 'ANNUAL';
                  const termCount = Math.max(1, activeFormProg?.total_semesters || 8);
                  return (
                    <div className="form-group">
                      <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>
                        {isAnnualFormProg ? 'Academic Year / Term' : 'Semester'} <span className="text-danger" style={{ color: 'var(--c-danger-fg)' }}>*</span>
                      </label>
                      <select
                        className="form-control"
                        required
                        value={formSemesterId}
                        onChange={(e) => setFormSemesterId(e.target.value)}
                        style={{ fontSize: '13px', fontWeight: '600' }}
                      >
                        {Array.from({ length: termCount }, (_, i) => i + 1).map((num) => (
                          <option key={num} value={String(num)}>
                            {isAnnualFormProg ? `Year ${num}` : `Semester ${num}`}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })()}
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>
                  Academic Regulation <span className="text-danger" style={{ color: 'var(--c-danger-fg)' }}>*</span>
                </label>
                <select
                  className="form-control"
                  required
                  disabled={selectedRegulationId !== null && !editingSubjectId}
                  value={formRegulationId}
                  onChange={(e) => setFormRegulationId(e.target.value)}
                  style={{
                    fontSize: '13px',
                    fontWeight: '600',
                    background: selectedRegulationId !== null && !editingSubjectId ? '#f8fafc' : '#fff',
                    cursor: selectedRegulationId !== null && !editingSubjectId ? 'not-allowed' : 'pointer',
                  }}
                >
                  {regulations.length === 0 ? (
                    <option value="">No regulations configured</option>
                  ) : (
                    regulations.map(r => (
                      <option key={r.id} value={r.id}>{r.code} — {r.name}</option>
                    ))
                  )}
                </select>
              </div>

              {!editingSubjectId ? (
                /* Excel-style Batch Subject Grid + Excel Sample Download / Upload */
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px', padding: '12px 14px', background: 'var(--c-surface-subtle)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={handleDownloadSampleExcel}
                        className="btn btn-outline"
                        style={{ padding: '6px 12px', fontSize: '12px', fontWeight: '700', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        <i className="fa-solid fa-file-excel" style={{ color: 'var(--c-success-fg)' }}></i> Download Sample Excel
                      </button>
                      <label
                        style={{ padding: '6px 12px', fontSize: '12px', fontWeight: '700', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'var(--c-brand-tint)', color: 'var(--c-brand)', border: '1px solid #C7D2FE', margin: 0 }}
                      >
                        <i className="fa-solid fa-file-arrow-up"></i> Upload Excel / CSV
                        <input type="file" accept=".xlsx,.xls,.csv" onChange={handleExcelUpload} style={{ display: 'none' }} />
                      </label>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button type="button" onClick={() => addBulkRows(1)} className="btn btn-outline" style={{ padding: '6px 10px', fontSize: '12px', fontWeight: '700', borderRadius: '8px', cursor: 'pointer' }}>
                        + Add Row
                      </button>
                      <button type="button" onClick={() => addBulkRows(5)} className="btn btn-outline" style={{ padding: '6px 10px', fontSize: '12px', fontWeight: '700', borderRadius: '8px', cursor: 'pointer' }}>
                        + 5 Rows
                      </button>
                    </div>
                  </div>

                  {(() => {
                    const activeFormProg = programs.find((p) => p.id === formProgramId) || currentProgram;
                    const activeFormReg = regulations.find((r) => r.id === formRegulationId) || currentRegulation;
                    const isAnnualFormProg = activeFormProg?.termType === 'ANNUAL';
                    const termCount = Math.max(1, activeFormProg?.total_semesters || 8);
                    const existingAllocated = subjects
                      .filter((s) => s.program_id === formProgramId && s.regulation_id === formRegulationId)
                      .reduce((acc, s) => acc + (parseFloat(s.credits) || 0), 0);
                    const validRows = bulkRows.filter((r) => r.code.trim() && r.name.trim());
                    const newCredits = validRows.reduce((acc, r) => acc + (parseFloat(r.credits) || 0), 0);
                    const targetCredits = Number(activeFormReg?.totalCredits) || ((activeFormProg?.durationYears || 4) * 40) || 160;
                    const totalAfter = existingAllocated + newCredits;
                    const leftAfter = Math.max(0, targetCredits - totalAfter);

                    return (
                      <>
                        <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '10px' }}>
                          <table style={{ width: '100%', minWidth: '720px', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                            <thead>
                              <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '1px solid var(--border-color)' }}>
                                <th style={{ padding: '8px', width: '32px', textAlign: 'center' }}>#</th>
                                <th style={{ padding: '8px', width: '125px', textAlign: 'left' }}>{isAnnualFormProg ? 'Year' : 'Semester'}</th>
                                <th style={{ padding: '8px', width: '115px', textAlign: 'left' }}>Code *</th>
                                <th style={{ padding: '8px', textAlign: 'left' }}>Subject Name *</th>
                                <th style={{ padding: '8px', width: '95px', textAlign: 'left' }}>Alias</th>
                                <th style={{ padding: '8px', width: '115px', textAlign: 'left' }}>Type</th>
                                <th style={{ padding: '8px', width: '80px', textAlign: 'left' }}>Credits</th>
                                <th style={{ padding: '8px', width: '36px' }}></th>
                              </tr>
                            </thead>
                            <tbody>
                              {bulkRows.map((row, idx) => (
                                <tr key={idx} style={{ borderBottom: '1px solid #F1F5F9', background: row._err ? '#FEF2F2' : '#fff' }}>
                                  <td style={{ padding: '6px', textAlign: 'center', color: 'var(--c-text-muted)', fontWeight: '700' }}>{idx + 1}</td>
                                  <td style={{ padding: '4px 6px' }}>
                                    <select
                                      className="form-control"
                                      value={row.semester}
                                      onChange={(e) => updateBulkRow(idx, 'semester', e.target.value)}
                                      style={{ padding: '5px 6px', fontSize: '12px', height: '32px' }}
                                    >
                                      {Array.from({ length: termCount }, (_, i) => i + 1).map((num) => (
                                        <option key={num} value={String(num)}>
                                          {isAnnualFormProg ? `Year ${num}` : `Sem ${num}`}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                  <td style={{ padding: '4px 6px' }}>
                                    <input
                                      type="text"
                                      placeholder="CS101"
                                      className="form-control"
                                      value={row.code}
                                      onChange={(e) => updateBulkRow(idx, 'code', e.target.value)}
                                      style={{ padding: '5px 8px', fontSize: '12px', height: '32px', fontWeight: '700' }}
                                    />
                                  </td>
                                  <td style={{ padding: '4px 6px' }}>
                                    <input
                                      type="text"
                                      placeholder="Subject Title"
                                      className="form-control"
                                      value={row.name}
                                      onChange={(e) => updateBulkRow(idx, 'name', e.target.value)}
                                      style={{ padding: '5px 8px', fontSize: '12px', height: '32px' }}
                                    />
                                    {row._err && (
                                      <div style={{ color: 'var(--c-danger-fg)', fontSize: '12px', marginTop: '3px', fontWeight: '600' }}>{row._err}</div>
                                    )}
                                  </td>
                                  <td style={{ padding: '4px 6px' }}>
                                    <input
                                      type="text"
                                      placeholder="Alias"
                                      className="form-control"
                                      value={row.shortName}
                                      onChange={(e) => updateBulkRow(idx, 'shortName', e.target.value)}
                                      style={{ padding: '5px 8px', fontSize: '12px', height: '32px' }}
                                    />
                                  </td>
                                  <td style={{ padding: '4px 6px' }}>
                                    <select
                                      className="form-control"
                                      value={row.type}
                                      onChange={(e) => updateBulkRow(idx, 'type', e.target.value)}
                                      style={{ padding: '5px 6px', fontSize: '12px', height: '32px' }}
                                    >
                                      <option value="Theory">Theory</option>
                                      <option value="Lab">Lab</option>
                                      <option value="Specialization">Specialization</option>
                                      <option value="Professional Elective">Professional Elective</option>
                                      <option value="Mini-Project">Mini-Project</option>
                                      <option value="Project">Project</option>
                                    </select>
                                  </td>
                                  <td style={{ padding: '4px 6px' }}>
                                    <input
                                      type="number"
                                      step="0.5"
                                      min="0"
                                      max="20"
                                      className="form-control"
                                      value={row.credits}
                                      onChange={(e) => updateBulkRow(idx, 'credits', e.target.value)}
                                      style={{ padding: '5px 6px', fontSize: '12px', height: '32px', fontWeight: '700' }}
                                    />
                                  </td>
                                  <td style={{ padding: '4px', textAlign: 'center' }}>
                                    <button
                                      type="button"
                                      onClick={() => removeBulkRow(idx)}
                                      title="Remove row"
                                      style={{ background: 'none', border: 'none', color: 'var(--c-danger-fg)', cursor: 'pointer', fontSize: '13.5px', fontWeight: '700' }}
                                    >
                                      &times;
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        <div style={{ marginTop: '14px', padding: '12px 16px', borderRadius: '10px', background: 'rgba(124, 58, 237, 0.06)', border: '1px solid rgba(124, 58, 237, 0.2)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', fontSize: '12.5px', fontWeight: '700' }}>
                          <span style={{ color: 'var(--c-text)' }}>
                            Rows Ready: <strong style={{ color: 'var(--c-text-strong)' }}>{validRows.length}</strong> &bull; New Credits: <strong style={{ color: 'var(--c-brand)' }}>+{newCredits}</strong>
                          </span>
                          <span style={{ color: leftAfter > 0 ? '#4F46E5' : '#059669' }}>
                            {activeFormReg?.code || 'Regulation'} Total After Save: {totalAfter} / {targetCredits} Credits ({leftAfter} Left)
                          </span>
                        </div>
                      </>
                    );
                  })()}
                </div>
              ) : (
                <>
              {/* Subject Code & Name */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '16px', marginBottom: '16px' }}>
                <div className="form-group">
                  <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>
                    Subject Code <span className="text-danger" style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CS204"
                    className="form-control"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    style={{ fontWeight: '700', fontSize: '13px' }}
                  />
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>
                    Subject Name <span className="text-danger" style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Operating Systems & Linux Kernel"
                    className="form-control"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    style={{ fontSize: '13px' }}
                  />
                </div>
              </div>

              {/* Short Name, Credits & Type */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px', marginBottom: '20px' }}>
                <div className="form-group">
                  <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Short Name</label>
                  <input
                    type="text"
                    placeholder="e.g. OS"
                    className="form-control"
                    value={formShortName}
                    onChange={(e) => setFormShortName(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>
                    Credits <span className="text-danger" style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="20"
                    required
                    className="form-control"
                    value={formCredits}
                    onChange={(e) => setFormCredits(e.target.value)}
                    style={{ fontWeight: '700' }}
                  />
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Subject Type</label>
                  <select
                    className="form-control"
                    value={formType}
                    onChange={(e) => setFormType(e.target.value)}
                  >
                    <option value="Theory">Theory</option>
                    <option value="Lab">Lab</option>
                    <option value="Specialization">Specialization</option>
                    <option value="Professional Elective">Professional Elective</option>
                    <option value="Mini-Project">Mini-Project</option>
                    <option value="Project">Project</option>
                  </select>
                </div>
              </div>
                </>
              )}

              {/* Advanced Settings Accordion (available for both Create and Edit) */}
              <div style={{ border: '1px solid var(--border-color)', borderRadius: '12px', overflow: 'hidden', background: 'var(--bg-main, #f8fafc)', marginTop: '14px' }}>
                <button
                  type="button"
                  onClick={() => setShowAdvanced(!showAdvanced)}
                  style={{
                    width: '100%',
                    padding: '14px 18px',
                    background: 'none',
                    border: 'none',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <i className="fa-solid fa-sliders" style={{ color: 'var(--c-brand)' }}></i> Advanced Syllabus & Marks Settings
                    <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', background: 'rgba(0,0,0,0.06)', padding: '2px 8px', borderRadius: '12px' }}>Optional</span>
                  </span>
                  <i className={`fa-solid ${showAdvanced ? 'fa-chevron-up' : 'fa-chevron-down'}`} style={{ fontSize: '12px', color: 'var(--text-secondary)' }}></i>
                </button>

                <div style={{ display: showAdvanced ? 'block' : 'none', padding: '18px', borderTop: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Sessions</label>
                      <input type="number" min="0" className="form-control" value={formSessions} onChange={(e) => setFormSessions(e.target.value)} />
                    </div>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Units</label>
                      <input type="number" min="0" className="form-control" value={formUnits} onChange={(e) => setFormUnits(e.target.value)} />
                    </div>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Outcomes (COs)</label>
                      <input type="number" min="0" className="form-control" value={formOutcomes} onChange={(e) => setFormOutcomes(e.target.value)} />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>Internal Max / Pass</label>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <input type="number" min="0" className="form-control" placeholder="Max" value={formInternalMax} onChange={(e) => setFormInternalMax(e.target.value)} />
                        <input type="number" min="0" className="form-control" placeholder="Pass" value={formInternalPass} onChange={(e) => setFormInternalPass(e.target.value)} />
                      </div>
                    </div>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '4px' }}>External Max / Pass</label>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <input type="number" min="0" className="form-control" placeholder="Max" value={formExternalMax} onChange={(e) => setFormExternalMax(e.target.value)} />
                        <input type="number" min="0" className="form-control" placeholder="Pass" value={formExternalPass} onChange={(e) => setFormExternalPass(e.target.value)} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="drawer-footer" style={{ padding: '16px 24px', display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid var(--border-color)', background: 'var(--bg-main, #f8fafc)' }}>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setIsAddModalOpen(false)}
                style={{ borderRadius: '8px', fontWeight: '600', padding: '10px 20px', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={bulkSaving}
                className="btn btn-primary"
                style={{
                  background: 'var(--c-brand)',
                  border: 'none',
                  padding: '10px 24px',
                  borderRadius: '8px',
                  fontWeight: '700',
                  color: '#fff',
                  cursor: bulkSaving ? 'wait' : 'pointer',
                  boxShadow: '0 4px 12px rgba(124, 58, 237, 0.25)'
                }}
              >
                {editingSubjectId ? 'Update Subject' : (bulkSaving ? 'Saving...' : 'Save All Subjects')}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Enterprise Confirmation Dialog */}
      <ConfirmDialog />
    </>
  );
};

export default OrgAcademicsSubjects;