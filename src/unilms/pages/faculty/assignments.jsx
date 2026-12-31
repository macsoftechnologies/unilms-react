import { notify } from '../../utils/notify';
import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog, IndianDateInput } from '../../components';
import apiClient from '../../services/api';
import academicsService from '../../services/academics.service';
import facultyService from '../../services/faculty.service';
import studentsService from '../../services/students.service';
import filesService from '../../services/files.service';
import obeService from '../../services/obe.service';
import { ActivityOptions, GroupGradingPanel, emptyActivity, activityFromAssessment, activityPayload, rubricTotal } from '../../components/LearningActivityFields';
import { ACTIVITY_TYPE_LABELS } from '../../services/learningActivities.service';

const FacultyAssignments = ({ defaultView = 'list' }) => {
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get('create') === 'true' || defaultView === 'create' ? 'create' : 'list';

  // Enterprise Confirmation Dialog Hook
  const { confirm, ConfirmDialog } = useConfirmDialog();

  // Master Data
  const [departments, setDepartments] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [students, setStudents] = useState([]);
  const [allocations, setAllocations] = useState([]);
  // The user's own subject + section allocations: the only places they can publish an assignment.
  const [myAllocations, setMyAllocations] = useState([]);
  const [rules, setRules] = useState(null);
  const [submissionRows, setSubmissionRows] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [attachmentMeta, setAttachmentMeta] = useState({ fileId: null, url: '', name: '' });
  const [uploadingAttachment, setUploadingAttachment] = useState(false);

  // 4-Tier Cascading Filter State
  const [selectedDeptId, setSelectedDeptId] = useState('ALL');
  const [selectedProgramId, setSelectedProgramId] = useState('ALL');
  const [selectedCohortId, setSelectedCohortId] = useState('ALL');
  const [selectedSubjectId, setSelectedSubjectId] = useState('ALL');
  const [selectedModalityFilter, setSelectedModalityFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // UI & Form View States
  const [viewMode, setViewMode] = useState(initialMode); // 'list' | 'create'
  const [editingAssessment, setEditingAssessment] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);

  // Submissions Modal & Grading State
  const [activeSubmissionsModal, setActiveSubmissionsModal] = useState(null);
  const [studentGrades, setStudentGrades] = useState({});
  const [savingGrades, setSavingGrades] = useState(false);
  const [publishingResultsId, setPublishingResultsId] = useState(null);

  // Studio Creation Form State
  const emptyQuizItem = (idx = 1) => ({
    id: `q-${Date.now()}-${idx}`,
    question: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    marks: 1,
    pauseMinutes: 0,
    pauseSeconds: 30,
  });
  const [selectedModality, setSelectedModality] = useState('file_upload');
  const [formSemester, setFormSemester] = useState('ALL');
  const [subjectCos, setSubjectCos] = useState([]);
  const [quizQuestions, setQuizQuestions] = useState([emptyQuizItem(1)]);
  const [activity, setActivity] = useState(emptyActivity()); // Phase 2: group work, rubric, task kind
  const [submissionGroups, setSubmissionGroups] = useState([]);
  const [formData, setFormData] = useState({
    allocation_id: '',
    dept_id: '',
    program_id: '',
    cohort_id: '',
    subject_id: '',
    title: '',
    co_link: '',
    description: '',
    max_marks: '',
    weightage: '',
    due_date: '',
    time_limit_mins: '',
    max_attempts: '1',
    shuffle_questions: false,
    allow_late: false,
    is_published: true,
    results_published: false,
    allowed_extensions: '.pdf, .zip, .docx',
    max_file_size_mb: '',
    video_source_type: 'youtube',
    video_url: '',
    min_word_count: '',
    max_word_count: '',
  });


  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  useEffect(() => {
    const allocObj = myAllocations.find((a) => a.id === formData.allocation_id);
    const activeSubId = editingAssessment?.subject_id || allocObj?.subjectId || allocObj?.subject?.id || '';
    if (!activeSubId) {
      setSubjectCos([]);
      return;
    }
    let mounted = true;
    obeService.getCos(activeSubId)
      .then((list) => {
        if (mounted) setSubjectCos(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (mounted) setSubjectCos([]);
      });
    return () => { mounted = false; };
  }, [formData.allocation_id, editingAssessment?.subject_id, myAllocations]);

  const loadAllData = async () => {
    setLoading(true);
    try {
      const activePersona = localStorage.getItem('faculty_persona') || 'faculty';
      const storedPrivs = (() => {
        try {
          const cached = localStorage.getItem('unilms_privileges');
          return cached ? JSON.parse(cached) : null;
        } catch {
          return null;
        }
      })();

      const [deptRes, progRes, cohortRes, subRes, stuRes, asgRes, allocRes, myAllocRes, rulesRes] = await Promise.allSettled([
        academicsService.getDepartments(),
        academicsService.getPrograms(),
        academicsService.getCohorts(),
        academicsService.getSubjects(),
        studentsService.getStudents(),
        academicsService.getAssessments({ kind: 'ASSIGNMENT' }),
        facultyService.getAllocations({ scope: activePersona === 'hod' ? 'hod' : activePersona === 'class_teacher' ? 'class_teacher' : 'faculty' }),
        facultyService.getAllocations({ scope: 'faculty' }),
        facultyService.getAcademicRules(),
      ]);
      const mine = myAllocRes.status === 'fulfilled' ? (Array.isArray(myAllocRes.value) ? myAllocRes.value : myAllocRes.value?.data || []) : [];
      setMyAllocations(mine.filter((a) => a.sectionId || a.electiveClassId));
      if (rulesRes.status === 'fulfilled' && rulesRes.value) setRules(rulesRes.value.data || rulesRes.value);

      let dList = deptRes.status === 'fulfilled' && Array.isArray(deptRes.value) ? deptRes.value : [];
      let pList = progRes.status === 'fulfilled' && Array.isArray(progRes.value) ? progRes.value : [];
      let cList = cohortRes.status === 'fulfilled' && Array.isArray(cohortRes.value) ? cohortRes.value : [];
      let sList = subRes.status === 'fulfilled' && Array.isArray(subRes.value) ? subRes.value : [];
      const stuList = stuRes.status === 'fulfilled' && Array.isArray(stuRes.value) ? stuRes.value : [];
      const aList = asgRes.status === 'fulfilled' && Array.isArray(asgRes.value) ? asgRes.value : [];
      const allocList = allocRes.status === 'fulfilled' && Array.isArray(allocRes.value) ? allocRes.value : [];
      setAllocations(allocList);

      // Scoping based on Persona and Assigned Allocations
      if (activePersona === 'hod') {
        const hodDeptId = storedPrivs?.departmentId;
        const hodDeptName = (storedPrivs?.department || '').toLowerCase();
        if (hodDeptId || hodDeptName) {
          dList = dList.filter(d => (hodDeptId && d.id === hodDeptId) || (hodDeptName && d.name.toLowerCase() === hodDeptName));
          const allowedDeptIds = new Set(dList.map(d => d.id));
          pList = pList.filter(p => allowedDeptIds.has(p.departmentId));
          const allowedProgIds = new Set(pList.map(p => p.id));
          cList = cList.filter(c => allowedProgIds.has(c.programId));
          sList = sList.filter(s => allowedDeptIds.has(s.departmentId));
        }
      } else if (activePersona === 'class_teacher') {
        const assigned = (storedPrivs?.assignedSections || []).map(s => s.toLowerCase());
        if (assigned.length > 0) {
          cList = cList.filter(c => assigned.some(sec => (c.name || '').toLowerCase().includes(sec) || sec.includes((c.name || '').toLowerCase())));
          const allowedProgIds = new Set(cList.map(c => c.programId).filter(Boolean));
          if (allowedProgIds.size > 0) pList = pList.filter(p => allowedProgIds.has(p.id));
          const allowedDeptIds = new Set(pList.map(p => p.departmentId).filter(Boolean));
          if (allowedDeptIds.size > 0) {
            dList = dList.filter(d => allowedDeptIds.has(d.id));
            sList = sList.filter(s => allowedDeptIds.has(s.departmentId));
          }
        }
      } else {
        // Faculty View: Scope strictly to faculty's allocated subjects, cohorts, programs, and department
        if (allocList.length > 0) {
          const allocatedSubIds = new Set(allocList.map(a => a.subjectId || a.subject?.id).filter(Boolean));
          const allocatedCohortIds = new Set(allocList.map(a => a.cohortId || a.cohort?.id).filter(Boolean));
          const allocatedCohorts = new Set(allocList.map(a => a.cohortName || a.semesterName).filter(Boolean));

          sList = sList.filter(s => allocatedSubIds.has(s.id));
          if (allocatedCohortIds.size > 0 || allocatedCohorts.size > 0) {
            cList = cList.filter(c => allocatedCohortIds.has(c.id) || allocatedCohorts.has(c.name));
          }

          const facDeptIds = new Set([
            storedPrivs?.departmentId,
            ...sList.map(s => s.departmentId),
            ...allocList.map(a => a.subject?.departmentId),
          ].filter(Boolean));
          const facDeptName = (storedPrivs?.department || '').toLowerCase();
          if (facDeptIds.size > 0 || facDeptName) {
            const filteredD = dList.filter(d => facDeptIds.has(d.id) || (facDeptName && d.name.toLowerCase().includes(facDeptName)));
            if (filteredD.length > 0) dList = filteredD;
          }
          const allowedDeptIds = new Set(dList.map(d => d.id));
          const allowedProgIds = new Set(cList.map(c => c.programId).filter(Boolean));
          pList = pList.filter(p =>
            (allowedProgIds.size > 0 && allowedProgIds.has(p.id)) ||
            (allowedDeptIds.size > 0 && allowedDeptIds.has(p.departmentId))
          );
        } else if (storedPrivs?.departmentId || storedPrivs?.department) {
          const facDeptId = storedPrivs?.departmentId;
          const facDeptName = (storedPrivs?.department || '').toLowerCase();
          const filteredD = dList.filter(d => (facDeptId && d.id === facDeptId) || (facDeptName && d.name.toLowerCase() === facDeptName));
          if (filteredD.length > 0) {
            dList = filteredD;
            const allowedDeptIds = new Set(dList.map(d => d.id));
            pList = pList.filter(p => allowedDeptIds.has(p.departmentId));
            const allowedProgIds = new Set(pList.map(p => p.id));
            cList = cList.filter(c => allowedProgIds.has(c.programId));
            sList = sList.filter(s => allowedDeptIds.has(s.departmentId));
          }
        }
      }

      setDepartments(dList);
      setPrograms(pList);
      setCohorts(cList);
      setSubjects(sList);
      setStudents(stuList);

      if (dList.length === 1 && selectedDeptId === 'ALL') {
        setSelectedDeptId(dList[0].id);
      }

      const combined = aList.map((a) => {
        const sub = a.subject || sList.find(s => s.id === a.subjectId) || {};
        const coh = cList.find(c => (a.cohortId && c.id === a.cohortId) || c.name === a.cohortName || (a.cohortName && c.name && a.cohortName.startsWith(c.name))) || {};
        const prog = pList.find(p => p.id === coh.programId) || {};
        const dept = dList.find(d => d.id === prog.departmentId || d.id === sub.departmentId) || {};

        const dDate = (a.dueAt || a.assessmentDate) ? new Date(a.dueAt || a.assessmentDate) : new Date();
        const dueDisplay = `${String(dDate.getDate()).padStart(2, '0')}/${String(dDate.getMonth() + 1).padStart(2, '0')}/${dDate.getFullYear()}`; // dd/mm/yyyy
        let hours = dDate.getHours();
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12 || 12;
        const dueTimeDisplay = `${String(hours).padStart(2, '0')}:${String(dDate.getMinutes()).padStart(2, '0')} ${ampm}`;

        const mappedType =
          a.submissionType === 'CBT_QUIZ' || a.examType === 'CBT Quiz'
            ? 'cbt_quiz'
            : a.submissionType === 'INTERACTIVE_VIDEO'
            ? 'interactive_video'
            : a.submissionType === 'TEXT'
            ? 'essay'
            : 'file_upload';

        return {
          id: a.id,
          title: a.name || '',
          description: a.description || '',
          subject_id: a.subjectId || sub.id,
          subject_code: sub.code || '',
          subject_name: sub.name || '',
          department_id: dept.id || '',
          department_name: dept.name || '',
          program_id: prog.id || '',
          program_name: prog.name || '',
          cohort_id: a.cohortId || coh.id || '',
          cohort_name: a.cohortName || coh.name || '',
          mode: a.examType || '',
          type: mappedType,
          submission_type: a.submissionType || 'FILE',
          video_url: a.videoUrl || '',
          duration_minutes: a.durationMinutes ?? '',
          quiz_questions: Array.isArray(a.quizConfigJson) ? a.quizConfigJson : [],
          max_marks: Number(a.maxMarks),
          weightage: Number(a.weightage),
          due_date: (a.dueAt || a.assessmentDate) ? new Date(a.dueAt || a.assessmentDate).toISOString() : '',
          due_display: dueDisplay,
          due_time_display: dueTimeDisplay,
          submission_count: a._count?.submissions ?? a._count?.marks ?? 0,
          status: a.status === 'ACTIVE' ? 'Published & Live' : 'Draft',
          is_published: a.status === 'ACTIVE',
          results_published: Boolean(a.resultsPublished),
          co_link: Array.isArray(a.coCodesJson) && a.coCodesJson.length > 0 ? a.coCodesJson.join(', ') : '',
          section_id: a.sectionId || '',
          activityType: a.activityType || 'STANDARD',
          isGroupAssignment: Boolean(a.isGroupAssignment),
          groupSetId: a.groupSetId || '',
          peerRatingEnabled: Boolean(a.peerRatingEnabled),
          rubricJson: Array.isArray(a.rubricJson) ? a.rubricJson : [],
        };
      });

      setAssessments(combined);
    } catch (e) {
      console.warn('Failed to load assessments:', e.message);
      setAssessments([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  // Filter Cascades
  const filteredPrograms = programs.filter(p => {
    if (selectedDeptId === 'ALL') return true;
    return p.departmentId === selectedDeptId || p.department?.id === selectedDeptId;
  });

  const filteredCohorts = cohorts.filter(c => {
    if (selectedProgramId !== 'ALL') return c.programId === selectedProgramId;
    if (selectedDeptId !== 'ALL') {
      const deptProgIds = new Set(filteredPrograms.map(p => p.id));
      return !c.programId || deptProgIds.has(c.programId);
    }
    return true;
  });

  const filteredSubjects = subjects.filter(s => {
    if (selectedDeptId !== 'ALL' && s.departmentId && s.departmentId !== selectedDeptId) return false;
    if (selectedCohortId !== 'ALL' && allocations.some(a => a.subjectId === s.id)) {
      if (!allocations.some(a => a.subjectId === s.id && a.cohortId === selectedCohortId)) return false;
    } else if (selectedProgramId !== 'ALL' && allocations.some(a => a.subjectId === s.id)) {
      const progCohorts = new Set(cohorts.filter(c => c.programId === selectedProgramId).map(c => c.id));
      if (!allocations.some(a => a.subjectId === s.id && (!a.cohortId || progCohorts.has(a.cohortId)))) return false;
    }
    return true;
  });

  const handleDeptFilterChange = (deptId) => {
    setSelectedDeptId(deptId);
    setSelectedProgramId('ALL');
    setSelectedCohortId('ALL');
    setSelectedSubjectId('ALL');
  };

  const handleProgramFilterChange = (progId) => {
    setSelectedProgramId(progId);
    setSelectedCohortId('ALL');
    setSelectedSubjectId('ALL');
  };

  const handleCohortFilterChange = (cohortId) => {
    setSelectedCohortId(cohortId);
    setSelectedSubjectId('ALL');
  };

  const filteredAssessments = assessments.filter((a) => {
    if (selectedDeptId !== 'ALL' && a.department_id && a.department_id !== selectedDeptId) return false;
    if (selectedProgramId !== 'ALL' && a.program_id && a.program_id !== selectedProgramId) return false;
    if (selectedCohortId !== 'ALL' && a.cohort_id && a.cohort_id !== selectedCohortId) return false;
    if (selectedSubjectId !== 'ALL' && a.subject_id !== selectedSubjectId && a.subject_code !== selectedSubjectId) return false;
    if (selectedModalityFilter !== 'ALL' && a.type !== selectedModalityFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = a.title?.toLowerCase().includes(q);
      const matchCode = a.subject_code?.toLowerCase().includes(q);
      const matchSub = a.subject_name?.toLowerCase().includes(q);
      if (!matchTitle && !matchCode && !matchSub) return false;
    }
    return true;
  });

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedAssessments,
    totalItems
  } = useTablePagination(filteredAssessments, 10);

  // Form Handlers
  const handleOpenCreate = () => {
    setEditingAssessment(null);
    setSelectedModality('file_upload');
    setQuizQuestions([emptyQuizItem(1)]);
    // Defaults come from the college's academic rules; nothing is pre-filled from sample data.
    const ar = rules?.assignment || {};
    setFormData({
      ...{
      allocation_id: '',
      dept_id: '',
      program_id: '',
      cohort_id: '',
      subject_id: '',
      title: '',
      co_link: '',
      description: '',
      max_marks: '',
      weightage: '',
      due_date: '',
      time_limit_mins: '',
      max_attempts: '1',
      shuffle_questions: false,
      allow_late: false,
      is_published: true,
      allowed_extensions: '.pdf, .zip, .docx',
      max_file_size_mb: '',
      video_source_type: 'youtube',
      video_url: '',
      min_word_count: '',
      max_word_count: '',
    },
      allocation_id: myAllocations[0]?.id || '',
      max_marks: ar.maxMarks ?? '',
      weightage: ar.weightage ?? '',
      time_limit_mins: ar.timeLimitMins || '',
      max_file_size_mb: ar.maxFileSizeMb ?? '',
      min_word_count: ar.minWordCount || '',
      max_word_count: ar.maxWordCount || '',
    });
    setActivity(emptyActivity());
    setViewMode('create');
  };

  const toLocalDateTimeInput = (val) => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 16);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const handleOpenEdit = (a) => {
    setEditingAssessment(a);
    setActivity(activityFromAssessment(a));
    setSelectedModality(a.type || 'file_upload');
    if (Array.isArray(a.quiz_questions) && a.quiz_questions.length > 0) {
      setQuizQuestions(
        a.quiz_questions.map((q, idx) => {
          const totalSec = Number(q.pauseAtSeconds || 0);
          return {
            id: q.id || `q-${idx + 1}`,
            question: q.question || '',
            options: Array.isArray(q.options) && q.options.length >= 2 ? q.options : ['', '', '', ''],
            correctIndex: Number(q.correctIndex || 0),
            marks: Number(q.marks || 1),
            pauseMinutes: Math.floor(totalSec / 60),
            pauseSeconds: totalSec % 60,
          };
        })
      );
    } else {
      setQuizQuestions([emptyQuizItem(1)]);
    }
    setFormData({
      ...{
      allocation_id: '',
      dept_id: '',
      program_id: '',
      cohort_id: '',
      subject_id: '',
      title: '',
      co_link: '',
      description: '',
      max_marks: '',
      weightage: '',
      due_date: '',
      time_limit_mins: '',
      max_attempts: '1',
      shuffle_questions: false,
      allow_late: false,
      is_published: true,
      results_published: false,
      allowed_extensions: '.pdf, .zip, .docx',
      max_file_size_mb: '',
      video_source_type: 'youtube',
      video_url: '',
      min_word_count: '',
      max_word_count: '',
    },
      allocation_id: '',
      dept_id: a.department_id || '',
      program_id: a.program_id || '',
      cohort_id: a.cohort_id || '',
      subject_id: a.subject_id || '',
      title: a.title,
      co_link: a.co_link || '',
      description: a.description || '',
      max_marks: a.max_marks ?? '',
      weightage: a.weightage ?? '',
      due_date: toLocalDateTimeInput(a.due_date),
      time_limit_mins: a.duration_minutes ?? '',
      video_url: a.video_url || '',
      is_published: a.is_published !== undefined ? a.is_published : true,
      results_published: Boolean(a.results_published),
    });
    setViewMode('create');
  };

  const handleSaveAssessment = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      notify('Please enter an assessment title.');
      return;
    }

    const chosenAlloc = editingAssessment ? null : myAllocations.find((al) => al.id === formData.allocation_id);
    if (!editingAssessment && !chosenAlloc) {
      notify('Select one of your allocated subjects and sections.');
      return;
    }
    const quizLike = selectedModality === 'cbt_quiz' || selectedModality === 'interactive_video';
    const activityToSave = quizLike ? { ...activity, isGroupAssignment: false, peerRatingEnabled: false, rubric: [] } : activity;
    const hasRubric = (activityToSave.rubric || []).some((c) => String(c.criterion || '').trim());
    if (hasRubric) {
      const bad = activityToSave.rubric.find((c) => String(c.criterion || '').trim() && !(Number(c.max) > 0));
      if (bad) { notify(`Enter marks for the rubric criterion "${bad.criterion}".`); return; }
    } else if (activity.activityType === 'SELF_STUDY' && (formData.max_marks === '' || Number(formData.max_marks) === 0)) {
      // A self-study task may carry 0 marks.
    } else if (formData.max_marks === '' || Number(formData.max_marks) <= 0) {
      notify('Enter maximum marks.');
      return;
    }
    if (activityToSave.isGroupAssignment && !activityToSave.groupSetId) {
      notify('Choose the group set for this group assignment, or untick Group work.');
      return;
    }
    const effectiveMaxMarks = hasRubric ? rubricTotal(activityToSave.rubric.filter((c) => String(c.criterion || '').trim())) : formData.max_marks === '' ? 0 : parseFloat(formData.max_marks);
    if (!formData.due_date) {
      notify('Please select a due date.');
      return;
    }
    const dDate = new Date(formData.due_date);
    if (Number.isNaN(dDate.getTime())) {
      notify('Please enter a valid deadline date.');
      return;
    }
    if (!editingAssessment && dDate.getTime() < Date.now()) {
      notify('Deadline cannot be in the past. Please choose a future date and time.');
      return;
    }
    const dueDisplay = `${String(dDate.getDate()).padStart(2, '0')}/${String(dDate.getMonth() + 1).padStart(2, '0')}/${dDate.getFullYear()}`; // dd/mm/yyyy
    let hours = dDate.getHours();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    const dueTimeDisplay = `${String(hours).padStart(2, '0')}:${String(dDate.getMinutes()).padStart(2, '0')} ${ampm}`;

    const isQuizMode = selectedModality === 'cbt_quiz' || selectedModality === 'interactive_video';
    let preparedQuizPayload = [];
    if (isQuizMode) {
      if (selectedModality === 'interactive_video' && !String(formData.video_url || '').trim()) {
        notify('Please enter a YouTube or Vimeo video URL for Interactive Video.');
        return;
      }
      if (!quizQuestions.length) {
        notify(selectedModality === 'interactive_video' ? 'Add at least one video-pause MCQ checkpoint.' : 'Add at least one MCQ question.');
        return;
      }
      for (let i = 0; i < quizQuestions.length; i++) {
        const q = quizQuestions[i];
        if (!String(q.question || '').trim()) {
          notify(`Question ${i + 1} text cannot be empty.`);
          return;
        }
        const cleanedOpts = (q.options || []).map((o) => String(o || '').trim()).filter(Boolean);
        if (cleanedOpts.length < 2) {
          notify(`Question ${i + 1} needs at least 2 options.`);
          return;
        }
        const pauseTotalSec = Number(q.pauseMinutes || 0) * 60 + Number(q.pauseSeconds || 0);
        if (selectedModality === 'interactive_video' && pauseTotalSec < 1) {
          notify(`Checkpoint ${i + 1} must pause at 1 second or later.`);
          return;
        }
        preparedQuizPayload.push({
          id: q.id || `q-${i + 1}`,
          question: q.question.trim(),
          options: cleanedOpts,
          correctIndex: Math.min(Number(q.correctIndex || 0), cleanedOpts.length - 1),
          marks: Number(q.marks || 1) > 0 ? Number(q.marks || 1) : 1,
          ...(selectedModality === 'interactive_video' ? { pauseAtSeconds: pauseTotalSec } : {}),
        });
      }
    }
    const sub = chosenAlloc?.subject || subjects.find((s) => s.id === formData.subject_id) || { code: editingAssessment?.subject_code || '', name: editingAssessment?.subject_name || '' };
    const coh = chosenAlloc
      ? { id: chosenAlloc.cohortId, name: chosenAlloc.cohort?.name && chosenAlloc.section?.name ? `${chosenAlloc.cohort.name} • ${chosenAlloc.section.name}` : chosenAlloc.section?.name || chosenAlloc.cohortName || '' }
      : { id: editingAssessment?.cohort_id || '', name: editingAssessment?.cohort_name || '' };

    const modeLabels = {
      file_upload: 'Lab / File Upload',
      cbt_quiz: 'CBT Quiz',
      interactive_video: 'Interactive Video Checkpoint',
      essay: 'Theory / Essay Evaluation'
    };

    const confirmed = await confirm({
      title: editingAssessment ? 'Confirm Update Assessment' : 'Confirm Deploy Assignment',
      message: `Are you sure you want to ${editingAssessment ? 'update' : 'deploy'} "${formData.title.trim()}"?`,
      details: [
        `Subject: ${sub.code} - ${sub.name}`,
        `Target Cohort: ${coh.name}`,
        `Evaluation Modality: ${modeLabels[selectedModality]}`,
        `Kind: ${ACTIVITY_TYPE_LABELS[activity.activityType] || 'Assignment'}${activityToSave.isGroupAssignment ? ' (group work)' : ''}${hasRubric ? ' • marked with a rubric' : ''}`,
        `Max Marks: ${effectiveMaxMarks} | Weightage: ${formData.weightage}%`,
        `Deadline: ${dueDisplay} at ${dueTimeDisplay}`
      ],
      confirmText: editingAssessment ? 'Yes, Update' : 'Yes, Deploy & Notify',
      variant: editingAssessment ? 'primary' : 'success'
    });
    if (!confirmed) return;

    const submissionTypeVal =
      selectedModality === 'essay'
        ? 'TEXT'
        : selectedModality === 'file_upload'
        ? 'FILE'
        : selectedModality === 'cbt_quiz'
        ? 'CBT_QUIZ'
        : selectedModality === 'interactive_video'
        ? 'INTERACTIVE_VIDEO'
        : 'BOTH';

    if (editingAssessment) {
      try {
        await academicsService.updateAssessment(editingAssessment.id, {
          name: formData.title.trim(),
          cohortName: coh.name,
          description: formData.description || '',
          examType: modeLabels[selectedModality] || 'Lab / File Upload',
          submissionType: submissionTypeVal,
          videoUrl: selectedModality === 'interactive_video' ? formData.video_url.trim() : null,
          durationMinutes: selectedModality === 'cbt_quiz' && formData.time_limit_mins ? Number(formData.time_limit_mins) : null,
          quizConfigJson: isQuizMode ? preparedQuizPayload : [],
          resultsPublished: isQuizMode ? Boolean(formData.results_published) : false,
          maxMarks: effectiveMaxMarks,
          ...activityPayload(activityToSave),
          co_link: formData.co_link || '',
          coCodes: String(formData.co_link || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
          weightage: formData.weightage === '' ? undefined : parseFloat(formData.weightage),
          attachmentFileId: attachmentMeta.fileId || null,
          attachmentUrl: attachmentMeta.url || null,
          attachmentName: attachmentMeta.name || null,
          dueAt: formData.due_date ? new Date(formData.due_date).toISOString() : null,
          dueDate: formData.due_date ? new Date(formData.due_date).toISOString() : null,
          co_link: formData.co_link || '',
          coCodes: String(formData.co_link || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
          status: formData.is_published ? 'ACTIVE' : 'DRAFT'
        });
        showToast(`Assessment "${formData.title}" updated successfully!`);
      } catch (err) {
        console.warn('Backend updateAssessment failed:', err.message);
        showToast(`Failed to update assessment: ${err.response?.data?.message || err.message}`);
        return;
      }
      await loadAllData();
    } else {
      try {
        const matchedAlloc = chosenAlloc;
        await academicsService.createAssessment({
          allocationId: matchedAlloc?.id,
          subjectId: sub.id,
          cohortId: matchedAlloc?.cohortId || coh.id || null,
          sectionId: matchedAlloc?.sectionId || null,
          kind: 'ASSIGNMENT',
          name: formData.title.trim(),
          description: formData.description || '',
          cohortName: matchedAlloc?.cohortName || coh.name,
          examType: modeLabels[selectedModality] || 'Assignment',
          submissionType: submissionTypeVal,
          videoUrl: selectedModality === 'interactive_video' ? formData.video_url.trim() : null,
          durationMinutes: selectedModality === 'cbt_quiz' && formData.time_limit_mins ? Number(formData.time_limit_mins) : null,
          quizConfigJson: isQuizMode ? preparedQuizPayload : [],
          resultsPublished: isQuizMode ? Boolean(formData.results_published) : false,
          maxMarks: effectiveMaxMarks,
          ...activityPayload(activityToSave),
          co_link: formData.co_link || '',
          coCodes: String(formData.co_link || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
          weightage: formData.weightage === '' ? undefined : parseFloat(formData.weightage),
          attachmentFileId: attachmentMeta.fileId || null,
          attachmentUrl: attachmentMeta.url || null,
          attachmentName: attachmentMeta.name || null,
          dueAt: formData.due_date ? new Date(formData.due_date).toISOString() : null,
          dueDate: formData.due_date ? new Date(formData.due_date).toISOString() : null,
          co_link: formData.co_link || '',
          coCodes: String(formData.co_link || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
          status: formData.is_published ? 'ACTIVE' : 'DRAFT'
        });
        showToast(`Assessment "${formData.title}" created & published!`);
      } catch (err) {
        console.warn('Backend createAssessment failed:', err.message);
        showToast(`Failed to create assessment: ${err.response?.data?.message || err.message}`);
        return;
      }
      await loadAllData();
    }

    setViewMode('list');
  };

  const handleDelete = async (id, title) => {
    const confirmed = await confirm({
      title: 'Confirm Delete Course Assessment',
      message: `Are you sure you want to delete "${title}"?`,
      details: 'This will remove the assignment task, attached files, and all recorded student marks.',
      confirmText: 'Yes, Delete Assessment',
      cancelText: 'Keep Assessment',
      variant: 'danger',
      icon: 'fa-solid fa-trash-can'
    });
    if (!confirmed) return;

    try {
      await academicsService.deleteAssessment(id);
      showToast(`Assessment "${title}" deleted.`);
    } catch (e) {
      console.warn('Backend deleteAssessment failed:', e.message);
      showToast(`Failed to delete assessment: ${e.message}`);
    }
    await loadAllData();
  };

  const handleTogglePublishResults = async (assessment, nextPublished) => {
    if (!assessment) return;
    const confirmed = await confirm({
      title: nextPublished ? 'Publish Results & Answer Key' : 'Hide Results & Answer Key',
      message: nextPublished
        ? `Publish scores and official answer keys for "${assessment.title}" to all students in ${assessment.cohort_name}?`
        : `Hide published scores and answer keys for "${assessment.title}" from students?`,
      details: nextPublished
        ? 'Once published, all submitted students can view their scores and correct answers.'
        : 'Students will only see "Submitted — awaiting result publication" until published again.',
      confirmText: nextPublished ? 'Yes, Publish Results' : 'Yes, Hide Results',
      variant: nextPublished ? 'success' : 'primary',
    });
    if (!confirmed) return;

    setPublishingResultsId(assessment.id);
    try {
      await apiClient.post(`/academics/assessments/${assessment.id}/publish-results`, {
        published: nextPublished,
      });
      showToast(
        nextPublished
          ? `Results & answer key published for "${assessment.title}"!`
          : `Results hidden for "${assessment.title}".`,
      );
      setAssessments((prev) =>
        prev.map((item) =>
          item.id === assessment.id ? { ...item, results_published: nextPublished } : item,
        ),
      );
      if (activeSubmissionsModal?.id === assessment.id) {
        setActiveSubmissionsModal((prev) =>
          prev ? { ...prev, results_published: nextPublished } : prev,
        );
        await handleOpenSubmissions({ ...assessment, results_published: nextPublished });
      }
    } catch (e) {
      showToast('Failed to update result publication: ' + (e.response?.data?.message || e.message));
    } finally {
      setPublishingResultsId(null);
    }
  };

  // Submissions & Grading Drawer Handlers
  const handleOpenSubmissions = async (assessment) => {
    setActiveSubmissionsModal(assessment);
    setSubmissionRows([]);
    setSavingGrades(true);
    try {
      const res = await apiClient.get(`/academics/assessments/${assessment.id}/submissions`);
      const payload = res?.data?.data || res?.data || res || {};
      const rows = Array.isArray(payload.submissions) ? payload.submissions : [];
      setSubmissionRows(rows);
      setSubmissionGroups(Array.isArray(payload.groups) ? payload.groups : []);

      const gradeMap = {};
      rows.forEach((r) => {
        gradeMap[r.studentId] = {
          submissionId: r.submissionId,
          score: r.score !== null && r.score !== undefined ? r.score : '',
          remarks: r.feedback || '',
        };
      });
      setStudentGrades(gradeMap);
    } catch (e) {
      showToast('Failed to load submissions: ' + (e.response?.data?.message || e.message));
    } finally {
      setSavingGrades(false);
    }
  };

  const handleScoreChange = (studentId, score) => {
    setStudentGrades(prev => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        score: score === '' ? '' : parseFloat(score)
      }
    }));
  };

  const handleRemarksChange = (studentId, remarks) => {
    setStudentGrades(prev => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        remarks
      }
    }));
  };

  const handleSaveGradesLedger = async () => {
    if (!activeSubmissionsModal) return;

    const toGrade = submissionRows.filter((r) => {
      const g = studentGrades[r.studentId];
      return r.submissionId && g && g.score !== '' && g.score !== null && g.score !== undefined;
    });

    if (toGrade.length === 0) {
      notify('Enter marks for at least one submitted student before saving.');
      return;
    }

    const confirmed = await confirm({
      title: 'Confirm Grades Ledger Submission',
      message: `Submit and publish marks for "${activeSubmissionsModal.title}"?`,
      details: [
        `Target Cohort: ${activeSubmissionsModal.cohort_name}`,
        `Max Possible Marks: ${activeSubmissionsModal.max_marks} pts`,
        `Submissions Graded in this Session: ${toGrade.length}`
      ],
      confirmText: 'Yes, Submit Grades',
      variant: 'success',
      icon: 'fa-solid fa-check-double'
    });
    if (!confirmed) return;

    setSavingGrades(true);
    try {
      for (const r of toGrade) {
        const g = studentGrades[r.studentId];
        await apiClient.patch(`/academics/submissions/${r.submissionId}/grade`, {
          score: Number(g.score),
          feedback: g.remarks || '',
        });
      }
      showToast(`Grades saved and published to student portals!`);
      setActiveSubmissionsModal(null);
      await loadAllData();
    } catch (e) {
      notify('Failed to grade submission: ' + (e.response?.data?.message || e.message));
    } finally {
      setSavingGrades(false);
    }
  };

  return (
    <>
      <div className="view-section active">
        {/* Enterprise Confirmation Dialog */}
        <ConfirmDialog />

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

        {viewMode === 'list' ? (
          <>
            {/* Top Header Card */}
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
                    background: 'var(--c-brand)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '20px',
                    boxShadow: '0 4px 14px rgba(124, 58, 237, 0.3)'
                  }}
                >
                  <i className="fa-solid fa-file-pen"></i>
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '700', color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                      Assignments
                    </h2>
                    <span className="badge" style={{ background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)', fontWeight: '700', fontSize: '12px', padding: '3px 8px', borderRadius: '6px' }}>
                      CONTINUOUS EVALUATION
                    </span>
                  </div>
                  <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
                    Continuous Internal Evaluation (CIE): Lab File Uploads, CBT Quizzes, Video Checkpoints, and Student Submissions Grading.
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="btn btn-primary"
                  style={{
                    background: 'var(--c-brand)',
                    border: 'none',
                    padding: '10px 20px',
                    borderRadius: '10px',
                    fontWeight: '700',
                    fontSize: '13px',
                    color: '#fff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    cursor: 'pointer',
                    boxShadow: '0 4px 14px rgba(124, 58, 237, 0.25)'
                  }}
                >
                  <i className="fa-solid fa-plus"></i> Create Assignment
                </button>
              </div>
            </div>

            {/* KPI Metric Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px', marginBottom: '22px' }}>
              <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '16px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Active Tasks</div>
                  <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--text-primary)', marginTop: '4px' }}>{assessments.length}</div>
                </div>
                <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
                  <i className="fa-solid fa-list-check"></i>
                </div>
              </div>

              <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '16px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Submissions Graded</div>
                  <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-success-fg)', marginTop: '4px' }}>
                    {assessments.reduce((sum, a) => sum + (a.submission_count || 0), 0)}
                  </div>
                </div>
                <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(5, 150, 105, 0.1)', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
                  <i className="fa-solid fa-circle-check"></i>
                </div>
              </div>

              <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '16px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Active Enrolled Students</div>
                  <div style={{ fontSize: '20px', fontWeight: '700', color: '#2563EB', marginTop: '4px' }}>
                    {students.length} Enrolled
                  </div>
                </div>
                <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(37, 99, 235, 0.1)', color: '#2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
                  <i className="fa-solid fa-graduation-cap"></i>
                </div>
              </div>

              <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '16px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>OBE Outcome Link</div>
                  <div style={{ fontSize: '15px', fontWeight: '700', color: 'var(--c-brand)', marginTop: '4px' }}>
                    {(() => {
                      const linked = Array.from(new Set(
                        assessments.flatMap((a) => String(a.co_link || '').split(',').map((c) => c.trim().toUpperCase()).filter(Boolean))
                      )).sort();
                      return linked.length > 0 ? linked.join(', ') : 'No CO linked';
                    })()}
                  </div>
                </div>
                <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>
                  <i className="fa-solid fa-bullseye"></i>
                </div>
              </div>
            </div>

            {/* 🌟 4-TIER CASCADING ACADEMIC FILTER BAR 🌟 */}
            <div
              style={{
                background: 'var(--card-bg, #fff)',
                border: '1px solid var(--border-color)',
                borderRadius: '14px',
                padding: '16px 20px',
                marginBottom: '20px',
                boxShadow: '0 2px 10px rgba(0,0,0,0.02)'
              }}
            >
              <div style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-filter" style={{ color: 'var(--c-brand)' }}></i>
                <span>Filters</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                {/* Tier 1: Department */}
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '6px' }}>
                    1. DEPARTMENT
                  </label>
                  <select
                    value={selectedDeptId}
                    onChange={(e) => handleDeptFilterChange(e.target.value)}
                    className="form-control"
                    style={{ width: '100%', height: '38px', borderRadius: '8px', fontSize: '13px' }}
                  >
                    <option value="ALL">All Departments</option>
                    {departments.map(d => (
                      <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
                    ))}
                  </select>
                </div>

                {/* Tier 2: Degree Program */}
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '6px' }}>
                    2. DEGREE PROGRAM
                  </label>
                  <select
                    value={selectedProgramId}
                    onChange={(e) => handleProgramFilterChange(e.target.value)}
                    className="form-control"
                    style={{ width: '100%', height: '38px', borderRadius: '8px', fontSize: '13px' }}
                  >
                    <option value="ALL">All Programs</option>
                    {filteredPrograms.map(p => (
                      <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                    ))}
                  </select>
                </div>

                {/* Tier 3: Cohort / Batch */}
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '6px' }}>
                    3. ADMITTED BATCH / COHORT
                  </label>
                  <select
                    value={selectedCohortId}
                    onChange={(e) => handleCohortFilterChange(e.target.value)}
                    className="form-control"
                    style={{ width: '100%', height: '38px', borderRadius: '8px', fontSize: '13px' }}
                  >
                    <option value="ALL">All Cohorts / Batches</option>
                    {filteredCohorts.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                {/* Tier 4: Course Subject */}
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '6px' }}>
                    4. COURSE SUBJECT
                  </label>
                  <select
                    value={selectedSubjectId}
                    onChange={(e) => setSelectedSubjectId(e.target.value)}
                    className="form-control"
                    style={{ width: '100%', height: '38px', borderRadius: '8px', fontSize: '13px' }}
                  >
                    <option value="ALL">All Subjects</option>
                    {filteredSubjects.map(s => (
                      <option key={s.id} value={s.id}>{s.code} - {s.name}</option>
                    ))}
                  </select>
                </div>

                {/* Modality Filter */}
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '6px' }}>
                    MODALITY TYPE
                  </label>
                  <select
                    value={selectedModalityFilter}
                    onChange={(e) => setSelectedModalityFilter(e.target.value)}
                    className="form-control"
                    style={{ width: '100%', height: '38px', borderRadius: '8px', fontSize: '13px' }}
                  >
                    <option value="ALL">All Modalities</option>
                    <option value="file_upload">Lab File Upload</option>
                    <option value="cbt_quiz">CBT Quiz</option>
                    <option value="interactive_video">Interactive Video</option>
                    <option value="essay">Theory / Essay</option>
                  </select>
                </div>

                {/* Search Box */}
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '6px' }}>
                    SEARCH ASSIGNMENTS
                  </label>
                  <div style={{ position: 'relative' }}>
                    <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '12px', top: '12px', color: 'var(--c-text-muted)', fontSize: '13px' }}></i>
                    <input
                      type="text"
                      placeholder="Search title, subject..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="form-control"
                      style={{ width: '100%', height: '38px', borderRadius: '8px', paddingLeft: '34px', fontSize: '13px' }}
                    />
                  </div>
                </div>
              </div>

              {/* Active Filter Pills */}
              {(selectedDeptId !== 'ALL' || selectedProgramId !== 'ALL' || selectedCohortId !== 'ALL' || selectedSubjectId !== 'ALL' || selectedModalityFilter !== 'ALL' || searchQuery.trim()) && (
                <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px dashed var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)' }}>Active Filters:</span>
                    {selectedDeptId !== 'ALL' && (
                      <span className="badge" style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: '600' }}>
                        Dept: {departments.find(d => d.id === selectedDeptId)?.name}
                      </span>
                    )}
                    {selectedProgramId !== 'ALL' && (
                      <span className="badge" style={{ background: 'var(--c-info-bg)', color: '#1D4ED8', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: '600' }}>
                        Program: {programs.find(p => p.id === selectedProgramId)?.name}
                      </span>
                    )}
                    {selectedCohortId !== 'ALL' && (
                      <span className="badge" style={{ background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: '600' }}>
                        Cohort: {cohorts.find(c => c.id === selectedCohortId)?.name}
                      </span>
                    )}
                    {selectedSubjectId !== 'ALL' && (
                      <span className="badge" style={{ background: 'var(--c-warning-bg)', color: 'var(--c-warning-fg)', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: '600' }}>
                        Subject: {subjects.find(s => s.id === selectedSubjectId || s.code === selectedSubjectId)?.name}
                      </span>
                    )}
                    {selectedModalityFilter !== 'ALL' && (
                      <span className="badge" style={{ background: '#FCE7F3', color: '#BE185D', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: '600' }}>
                        Modality: {selectedModalityFilter.toUpperCase()}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      setSelectedDeptId('ALL');
                      setSelectedProgramId('ALL');
                      setSelectedCohortId('ALL');
                      setSelectedSubjectId('ALL');
                      setSelectedModalityFilter('ALL');
                      setSearchQuery('');
                    }}
                    style={{ background: 'transparent', border: 'none', color: 'var(--c-danger-fg)', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <i className="fa-solid fa-rotate-left"></i> Reset All
                  </button>
                </div>
              )}
            </div>

            {/* Assignments Table */}
            <div className="table-responsive" style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '14px', overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%', boxShadow: '0 4px 16px rgba(0,0,0,0.02)' }}>
              <table className="data-table" style={{ width: '100%', minWidth: '850px', margin: 0 }}>
                <thead>
                  <tr style={{ background: 'var(--bg-main, #f8fafc)' }}>
                    <th style={{ padding: '14px 20px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>ASSIGNMENT / EVALUATION</th>
                    <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>SUBJECT &amp; COHORT</th>
                    <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>MODALITY</th>
                    <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>DUE DATE</th>
                    <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>SUBMISSIONS</th>
                    <th style={{ padding: '14px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>STATUS</th>
                    <th style={{ textAlign: 'right', padding: '14px 20px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <TableSkeletonLoader columns={7} rows={pageSize || 5} />
                  ) : paginatedAssessments.length > 0 ? (
                    paginatedAssessments.map((a) => (
                      <tr key={a.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '14px 20px', maxWidth: '280px' }}>
                          <div style={{ fontWeight: '700', color: 'var(--text-primary)', fontSize: '13.5px' }}>
                            {a.title}
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                            Max Marks: <strong>{a.max_marks}</strong> &bull; Weightage: <strong>{a.weightage}%</strong>
                          </div>
                          {(a.activityType !== 'STANDARD' || a.isGroupAssignment || a.rubricJson?.length > 0) && (
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
                              {a.activityType !== 'STANDARD' && <span className="badge" style={{ background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', fontSize: '12px' }}>{ACTIVITY_TYPE_LABELS[a.activityType]}</span>}
                              {a.isGroupAssignment && <span className="badge" style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', fontSize: '12px' }}><i className="fa-solid fa-people-group me-1"></i>Group work</span>}
                              {a.rubricJson?.length > 0 && <span className="badge" style={{ background: '#EFF6FF', color: '#1D4ED8', fontSize: '12px' }}>Rubric</span>}
                            </div>
                          )}
                          <div style={{ fontSize: '12px', color: 'var(--c-brand)', fontWeight: '600', marginTop: '4px' }}>
                            <i className="fa-solid fa-bullseye me-1"></i> {a.co_link || 'No CO linked'}
                          </div>
                        </td>

                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ fontWeight: '700', color: 'var(--c-brand)', fontSize: '13px' }}>
                            {a.subject_code} - {a.subject_name}
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                            <i className="fa-solid fa-users" style={{ marginRight: '4px', opacity: 0.6 }}></i>
                            {a.cohort_name}
                          </div>
                        </td>

                        <td style={{ padding: '14px 16px' }}>
                          <span className="badge" style={{
                            background: a.type === 'cbt_quiz'
                              ? 'rgba(99, 102, 241, 0.12)'
                              : a.type === 'interactive_video'
                                ? 'rgba(14, 165, 233, 0.12)'
                                : a.type === 'essay'
                                  ? 'rgba(245, 158, 11, 0.14)'
                                  : 'rgba(124, 58, 237, 0.12)',
                            color: a.type === 'cbt_quiz'
                              ? '#4F46E5'
                              : a.type === 'interactive_video'
                                ? '#0284C7'
                                : a.type === 'essay'
                                  ? '#B45309'
                                  : '#7C3AED',
                            fontWeight: '700',
                            padding: '4px 10px',
                            borderRadius: '6px',
                            fontSize: '12px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}>
                            <i className={`fa-solid ${
                              a.type === 'cbt_quiz'
                                ? 'fa-stopwatch'
                                : a.type === 'interactive_video'
                                  ? 'fa-video'
                                  : a.type === 'essay'
                                    ? 'fa-book-open'
                                    : 'fa-laptop-code'
                            }`}></i>
                            {a.mode}
                          </span>
                        </td>

                        <td style={{ padding: '14px 16px', fontSize: '13px' }}>
                          <div style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{a.due_display}</div>
                          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{a.due_time_display}</div>
                        </td>

                        <td style={{ padding: '14px 16px' }}>
                          <button
                            type="button"
                            onClick={() => handleOpenSubmissions(a)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              background: 'rgba(16, 185, 129, 0.1)',
                              color: 'var(--c-success-fg)',
                              border: '1px solid rgba(16, 185, 129, 0.25)',
                              padding: '5px 12px',
                              borderRadius: '8px',
                              fontSize: '12px',
                              fontWeight: '700',
                              cursor: 'pointer'
                            }}
                          >
                            <i className="fa-solid fa-user-check"></i>
                            {a.submission_count ?? 0} Submissions / Grade
                          </button>
                        </td>

                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-start' }}>
                            <span className="badge" style={{
                              background: a.is_published ? 'rgba(16, 185, 129, 0.1)' : 'rgba(100, 116, 139, 0.1)',
                              color: a.is_published ? '#059669' : '#64748b',
                              fontWeight: '700',
                              padding: '4px 10px',
                              borderRadius: '6px',
                              fontSize: '12px'
                            }}>
                              {a.status}
                            </span>
                            {(a.type === 'cbt_quiz' || a.type === 'interactive_video') && (
                              <button
                                type="button"
                                disabled={publishingResultsId === a.id}
                                onClick={() => handleTogglePublishResults(a, !a.results_published)}
                                style={{
                                  border: `1px solid ${a.results_published ? '#A7F3D0' : '#FDE68A'}`,
                                  background: a.results_published ? '#ECFDF5' : '#FFFBEB',
                                  color: a.results_published ? '#047857' : '#B45309',
                                  fontSize: '12px',
                                  fontWeight: '700',
                                  padding: '3px 8px',
                                  borderRadius: '6px',
                                  cursor: 'pointer'
                                }}
                                title={a.results_published ? 'Click to hide answers from students' : 'Click to publish scores and answer key to students'}
                              >
                                <i className={`fa-solid ${a.results_published ? 'fa-eye' : 'fa-eye-slash'} me-1`}></i>
                                {a.results_published ? 'Results Published' : 'Publish Results'}
                              </button>
                            )}
                          </div>
                        </td>

                        <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(a)}
                              className="btn btn-outline"
                              style={{ width: '32px', height: '32px', padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: '6px', color: 'var(--c-brand)', borderColor: '#DDD6FE' }}
                              title="Edit Assessment"
                            >
                              <i className="fa-solid fa-pen-to-square"></i>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(a.id, a.title)}
                              className="btn btn-outline"
                              style={{ width: '32px', height: '32px', padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: '6px', color: 'var(--c-danger-fg)', borderColor: '#FECACA' }}
                              title="Delete Assessment"
                            >
                              <i className="fa-solid fa-trash-can"></i>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
                        <i className="fa-solid fa-clipboard-list" style={{ fontSize: '32px', marginBottom: '10px', opacity: 0.5, display: 'block' }}></i>
                        No assignments found matching the selected filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div style={{ marginTop: '16px' }}>
              <TablePagination
                currentPage={currentPage}
                setCurrentPage={setCurrentPage}
                pageSize={pageSize}
                setPageSize={setPageSize}
                totalItems={totalItems}
              />
            </div>
          </>
        ) : (
          /* Create / Edit Studio */
          <div style={{ maxWidth: '1000px', margin: '0 auto', paddingBottom: '30px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '22px' }}>
              <div>
                <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)' }}>
                  {editingAssessment ? 'Edit Course Assessment' : 'Continuous Assessment Creator Studio'}
                </h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: '13px', margin: '4px 0 0' }}>
                  Create and grade assignments, quizzes and lab work.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="btn btn-outline"
                style={{ background: 'var(--c-surface)', padding: '8px 18px', borderRadius: '8px', fontWeight: '600', border: '1px solid var(--c-border)', fontSize: '13px', cursor: 'pointer' }}
              >
                <i className="fa-solid fa-arrow-left"></i> Back to Desk
              </button>
            </div>

            <form onSubmit={handleSaveAssessment}>
              <div style={{ background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '16px', padding: '20px', boxShadow: '0 4px 20px rgba(0,0,0,0.03)', marginBottom: '22px' }}>
                {/* Modality Selector Tabs */}
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '10px' }}>
                    Select Evaluation Modality
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                    {[
                      { key: 'file_upload', label: 'Lab / File Upload', icon: 'fa-laptop-code', sub: 'PDF, ZIP, Code artifacts' },
                      { key: 'cbt_quiz', label: 'CBT Online Quiz', icon: 'fa-stopwatch', sub: 'Timed MCQ assessment' },
                      { key: 'interactive_video', label: 'Interactive Video', icon: 'fa-video', sub: 'Knowledge checkpoints' },
                      { key: 'essay', label: 'Theory / Long Essay', icon: 'fa-book-open', sub: 'In-depth written answers' }
                    ].map(m => (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setSelectedModality(m.key)}
                        style={{
                          padding: '14px 16px',
                          borderRadius: '12px',
                          border: selectedModality === m.key ? '2px solid #7C3AED' : '1px solid var(--border-color)',
                          background: selectedModality === m.key ? 'rgba(124, 58, 237, 0.06)' : 'var(--card-bg, #fff)',
                          cursor: 'pointer',
                          textAlign: 'left'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: selectedModality === m.key ? '#7C3AED' : 'var(--text-primary)', fontWeight: '700', fontSize: '13.5px' }}>
                          <i className={`fa-solid ${m.icon}`}></i>
                          {m.label}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                          {m.sub}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Where it is published: one of the user's own subject + section allocations */}
                <div style={{ marginBottom: '20px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '8px' }}>
                    Subject &amp; Section *
                  </label>
                  {editingAssessment ? (
                    <div className="form-control" style={{ height: '42px', display: 'flex', alignItems: 'center', fontSize: '13px', background: 'var(--c-surface-subtle)' }}>
                      {editingAssessment.subject_code} - {editingAssessment.subject_name} ({editingAssessment.cohort_name})
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: '170px 1fr', gap: '10px' }}>
                      <select
                        value={formSemester}
                        onChange={(e) => {
                          const nextSem = e.target.value;
                          setFormSemester(nextSem);
                          const filtered = nextSem === 'ALL' ? myAllocations : myAllocations.filter((al) => String(al.subject?.semester ?? '') === String(nextSem));
                          if (filtered.length > 0 && !filtered.some((al) => al.id === formData.allocation_id)) {
                            setFormData({ ...formData, allocation_id: filtered[0].id });
                          } else if (filtered.length === 0) {
                            setFormData({ ...formData, allocation_id: '' });
                          }
                        }}
                        className="form-control"
                        style={{ width: '100%', height: '42px', borderRadius: '8px', fontSize: '13px' }}
                      >
                        <option value="ALL">All Semesters</option>
                        {Array.from(new Set(myAllocations.map((al) => al.subject?.semester).filter((n) => n !== null && n !== undefined)))
                          .sort((a, b) => Number(a) - Number(b))
                          .map((sem) => (
                            <option key={sem} value={String(sem)}>Semester {sem}</option>
                          ))}
                      </select>
                      <select
                        value={formData.allocation_id}
                        onChange={(e) => setFormData({ ...formData, allocation_id: e.target.value })}
                        className="form-control"
                        style={{ width: '100%', height: '42px', borderRadius: '8px', fontSize: '13px' }}
                        required
                      >
                        {(() => {
                          const filtered = formSemester === 'ALL' ? myAllocations : myAllocations.filter((al) => String(al.subject?.semester ?? '') === String(formSemester));
                          return (
                            <>
                              <option value="">{filtered.length ? '-- Select subject & section --' : 'No subject allocated in this semester'}</option>
                              {filtered.map((al) => (
                                <option key={al.id} value={al.id}>
                                  {al.subject?.code} - {al.subject?.name}
                                  {al.subject?.semester ? ` [Sem ${al.subject.semester}]` : ''}
                                  {al.cohort?.name || al.section?.name ? ` (${[al.cohort?.name, al.section?.name].filter(Boolean).join(' • ')})` : ''}
                                </option>
                              ))}
                            </>
                          );
                        })()}
                      </select>
                    </div>
                  )}
                </div>

                {/* Title & Description */}
                <div style={{ marginBottom: '20px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '8px' }}>
                    Assessment Title
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Lab Milestone 1: Multi-Stage Dockerfile & Container Architecture"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className="form-control"
                    style={{ width: '100%', height: '42px', borderRadius: '8px', fontSize: '13.5px' }}
                    required
                  />
                </div>

                <div style={{ marginBottom: '20px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '8px' }}>
                    Task Instructions / Problem Statement
                  </label>
                  <textarea
                    rows={4}
                    placeholder="Describe evaluation objectives, deliverables, rubrics, and formatting standards..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="form-control"
                    style={{ width: '100%', borderRadius: '8px', padding: '10px 14px', fontSize: '13.5px' }}
                  />
                </div>

                <div style={{ marginBottom: '20px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '8px' }}>
                    Question Paper / Reference Attachment (Optional PDF)
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                      disabled={uploadingAttachment}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingAttachment(true);
                        try {
                          const up = await filesService.uploadFile(file, 'assignments');
                          const fObj = up?.data || up;
                          setAttachmentMeta({
                            fileId: fObj?.id || null,
                            url: fObj?.url || fObj?.fileUrl || '',
                            name: fObj?.originalName || file.name,
                          });
                        } catch (err) {
                          notify(err?.response?.data?.message || 'Failed to upload attachment.', 'error');
                        } finally {
                          setUploadingAttachment(false);
                        }
                      }}
                      className="form-control"
                      style={{ maxWidth: '340px' }}
                    />
                    {uploadingAttachment && <span style={{ fontSize: '12px', color: 'var(--c-brand)' }}>Uploading...</span>}
                    {attachmentMeta.name && !uploadingAttachment && (
                      <span style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: 600 }}>
                        Attached: {attachmentMeta.name}
                      </span>
                    )}
                  </div>
                </div>

                {/* Modality-Specific Builder: CBT Quiz or Interactive Video Checkpoints */}
                {(selectedModality === 'cbt_quiz' || selectedModality === 'interactive_video') && (
                  <div style={{
                    background: 'var(--bg-body)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '12px',
                    padding: '18px',
                    marginBottom: '20px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
                      <div>
                        <div style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--text-primary)' }}>
                          <i className={`fa-solid ${selectedModality === 'interactive_video' ? 'fa-video' : 'fa-list-check'}`} style={{ marginRight: '8px', color: 'var(--c-brand)' }}></i>
                          {selectedModality === 'interactive_video' ? 'Video Source & Pause-Point MCQ Checkpoints' : 'CBT Objective Quiz Configuration'}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                          {selectedModality === 'interactive_video'
                            ? 'Video automatically pauses at each timestamp below and prompts the student to answer the MCQ.'
                            : 'Students answer timed MCQs online and scores are auto-graded on submission.'}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => setQuizQuestions(prev => [
                          ...prev,
                          {
                            id: `q-${Date.now()}-${prev.length + 1}`,
                            question: '',
                            options: ['', '', '', ''],
                            correctIndex: 0,
                            marks: 1,
                            pauseMinutes: 0,
                            pauseSeconds: selectedModality === 'interactive_video' ? (prev.length + 1) * 30 : 0
                          }
                        ])}
                        style={{ fontWeight: '700', borderRadius: '8px' }}
                      >
                        <i className="fa-solid fa-plus me-1"></i>
                        {selectedModality === 'interactive_video' ? 'Add Video Checkpoint' : 'Add Question'}
                      </button>
                    </div>

                    {selectedModality === 'cbt_quiz' && (
                      <div style={{ marginBottom: '16px', maxWidth: '240px' }}>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>
                          Duration Limit (Minutes)
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="300"
                          placeholder="e.g. 20"
                          value={formData.time_limit_mins}
                          onChange={(e) => setFormData({ ...formData, time_limit_mins: e.target.value })}
                          className="form-control"
                          style={{ height: '38px', borderRadius: '8px', fontSize: '13px' }}
                        />
                      </div>
                    )}

                    {selectedModality === 'interactive_video' && (
                      <div style={{ marginBottom: '16px' }}>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>
                          YouTube or Vimeo Video URL *
                        </label>
                        <input
                          type="url"
                          placeholder="https://www.youtube.com/watch?v=... or https://vimeo.com/..."
                          value={formData.video_url}
                          onChange={(e) => setFormData({ ...formData, video_url: e.target.value })}
                          className="form-control"
                          style={{ width: '100%', height: '38px', borderRadius: '8px', fontSize: '13px' }}
                          required
                        />
                      </div>
                    )}

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      {quizQuestions.map((q, qIdx) => (
                        <div
                          key={q.id || qIdx}
                          style={{
                            background: 'var(--bg-card)',
                            border: '1px solid var(--border-color)',
                            borderRadius: '10px',
                            padding: '14px'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '10px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '12.5px', fontWeight: '700', color: 'var(--c-brand)' }}>
                              {selectedModality === 'interactive_video' ? `Checkpoint #${qIdx + 1}` : `Question #${qIdx + 1}`}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                              {selectedModality === 'interactive_video' && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                                  <span style={{ fontWeight: '700', color: '#0284C7' }}>Pause at:</span>
                                  <input
                                    type="number"
                                    min="0"
                                    max="300"
                                    value={q.pauseMinutes ?? 0}
                                    onChange={(e) => {
                                      const val = Math.max(0, Number(e.target.value || 0));
                                      setQuizQuestions(prev => prev.map((item, idx) => idx === qIdx ? { ...item, pauseMinutes: val } : item));
                                    }}
                                    className="form-control"
                                    style={{ width: '64px', height: '32px', fontSize: '12.5px', padding: '0 8px' }}
                                  />
                                  <span>m</span>
                                  <input
                                    type="number"
                                    min="0"
                                    max="59"
                                    value={q.pauseSeconds ?? 0}
                                    onChange={(e) => {
                                      const val = Math.min(59, Math.max(0, Number(e.target.value || 0)));
                                      setQuizQuestions(prev => prev.map((item, idx) => idx === qIdx ? { ...item, pauseSeconds: val } : item));
                                    }}
                                    className="form-control"
                                    style={{ width: '64px', height: '32px', fontSize: '12.5px', padding: '0 8px' }}
                                  />
                                  <span>s</span>
                                </div>
                              )}
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                                <span style={{ fontWeight: '700', color: 'var(--c-text)' }}>Marks:</span>
                                <input
                                  type="number"
                                  min="0.5"
                                  step="0.5"
                                  value={q.marks ?? 1}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setQuizQuestions(prev => prev.map((item, idx) => idx === qIdx ? { ...item, marks: val } : item));
                                  }}
                                  className="form-control"
                                  style={{ width: '70px', height: '32px', fontSize: '12.5px', padding: '0 8px' }}
                                />
                              </div>
                              {quizQuestions.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setQuizQuestions(prev => prev.filter((_, idx) => idx !== qIdx))}
                                  className="btn btn-sm btn-outline-danger"
                                  style={{ padding: '3px 9px', fontSize: '12px', borderRadius: '6px' }}
                                >
                                  <i className="fa-solid fa-trash-can"></i>
                                </button>
                              )}
                            </div>
                          </div>

                          <input
                            type="text"
                            placeholder="Enter MCQ question prompt..."
                            value={q.question || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setQuizQuestions(prev => prev.map((item, idx) => idx === qIdx ? { ...item, question: val } : item));
                            }}
                            className="form-control"
                            style={{ width: '100%', height: '38px', borderRadius: '8px', fontSize: '13px', marginBottom: '10px' }}
                          />

                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
                            {(q.options || []).map((opt, oIdx) => (
                              <div key={oIdx} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <input
                                  type="radio"
                                  name={`correct-${q.id || qIdx}`}
                                  checked={Number(q.correctIndex) === oIdx}
                                  onChange={() => setQuizQuestions(prev => prev.map((item, idx) => idx === qIdx ? { ...item, correctIndex: oIdx } : item))}
                                  title="Mark as correct option"
                                  style={{ cursor: 'pointer' }}
                                />
                                <input
                                  type="text"
                                  placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                                  value={opt}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setQuizQuestions(prev => prev.map((item, idx) => {
                                      if (idx !== qIdx) return item;
                                      const nextOpts = [...(item.options || [])];
                                      nextOpts[oIdx] = val;
                                      return { ...item, options: nextOpts };
                                    }));
                                  }}
                                  className="form-control"
                                  style={{
                                    height: '34px',
                                    borderRadius: '7px',
                                    fontSize: '13px',
                                    borderColor: Number(q.correctIndex) === oIdx ? '#10B981' : undefined
                                  }}
                                />
                              </div>
                            ))}
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
                            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                              Select the radio button next to the correct answer.
                            </span>
                            {(q.options || []).length < 6 && (
                              <button
                                type="button"
                                onClick={() => setQuizQuestions(prev => prev.map((item, idx) => idx === qIdx ? { ...item, options: [...(item.options || []), ''] } : item))}
                                style={{ background: 'none', border: 'none', color: 'var(--c-brand)', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                              >
                                + Add Option
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px dashed var(--border-color)' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '600', color: 'var(--c-text)', margin: 0 }}>
                        <input
                          type="checkbox"
                          checked={Boolean(formData.results_published)}
                          onChange={(e) => setFormData({ ...formData, results_published: e.target.checked })}
                          style={{ width: '16px', height: '16px', accentColor: '#7C3AED', cursor: 'pointer' }}
                        />
                        <span>
                          Release scores &amp; official answer key immediately after each student submits
                          <span style={{ display: 'block', fontSize: '12px', fontWeight: '400', color: 'var(--text-muted)' }}>
                            Recommended: Keep unchecked so answers stay hidden until you click &ldquo;Publish Results&rdquo; after the deadline.
                          </span>
                        </span>
                      </label>
                    </div>
                  </div>
                )}

                {/* Phase 2: kind of task, group work, peer rating, rubric */}
                <ActivityOptions
                  value={activity}
                  onChange={setActivity}
                  subjectId={editingAssessment ? editingAssessment.subject_id : (myAllocations.find((al) => al.id === formData.allocation_id)?.subjectId || myAllocations.find((al) => al.id === formData.allocation_id)?.subject?.id)}
                  sectionId={editingAssessment ? editingAssessment.section_id : myAllocations.find((al) => al.id === formData.allocation_id)?.sectionId}
                  isQuizMode={selectedModality === 'cbt_quiz' || selectedModality === 'interactive_video'}
                  groupLocked={Boolean(editingAssessment && editingAssessment.submission_count > 0)}
                />

                {/* Score, Weightage & Due Date */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '18px', marginBottom: '20px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '8px' }}>
                      Maximum Marks
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={(activity.rubric || []).length && selectedModality !== 'cbt_quiz' && selectedModality !== 'interactive_video' ? rubricTotal(activity.rubric) : formData.max_marks}
                      onChange={(e) => setFormData({ ...formData, max_marks: e.target.value })}
                      className="form-control"
                      style={{ width: '100%', height: '42px', borderRadius: '8px', fontSize: '13.5px' }}
                      disabled={(activity.rubric || []).length > 0 && selectedModality !== 'cbt_quiz' && selectedModality !== 'interactive_video'}
                      required={activity.activityType !== 'SELF_STUDY' && !(activity.rubric || []).length}
                    />
                    {activity.activityType === 'SELF_STUDY' && !(activity.rubric || []).length && (
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>Leave empty or 0 for no marks.</div>
                    )}
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '8px' }}>
                      CIE Weightage (%)
                    </label>
                    <input
                      type="number"
                      value={formData.weightage}
                      onChange={(e) => setFormData({ ...formData, weightage: e.target.value })}
                      className="form-control"
                      style={{ width: '100%', height: '42px', borderRadius: '8px', fontSize: '13.5px' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '8px' }}>
                      Submission Deadline
                    </label>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <IndianDateInput
                        value={(formData.due_date || '').split('T')[0] || ''}
                        onChange={(dateVal) => {
                          const timePart = (formData.due_date || '').split('T')[1] || '23:59';
                          setFormData({ ...formData, due_date: dateVal ? `${dateVal}T${timePart}` : '' });
                        }}
                        style={{ flex: 1, height: '42px', borderRadius: '8px', fontSize: '13.5px' }}
                        required
                      />
                      <input
                        type="time"
                        value={(formData.due_date || '').split('T')[1]?.slice(0, 5) || '23:59'}
                        onChange={(e) => {
                          const datePart = (formData.due_date || '').split('T')[0] || new Date().toISOString().split('T')[0];
                          setFormData({ ...formData, due_date: `${datePart}T${e.target.value || '23:59'}` });
                        }}
                        className="form-control"
                        style={{ width: '130px', height: '42px', borderRadius: '8px', fontSize: '13.5px' }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '8px' }}>
                      OBE Outcome Mapping (Optional)
                    </label>
                    {subjectCos.length > 0 ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', minHeight: '42px', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-color, var(--c-border))', background: 'var(--c-surface)', alignItems: 'center' }}>
                        {subjectCos.map((co) => {
                          const selectedCodes = String(formData.co_link || '')
                            .split(',')
                            .map((s) => s.trim().toUpperCase())
                            .filter(Boolean);
                          const code = String(co.code || '').toUpperCase();
                          const isSelected = selectedCodes.includes(code);
                          return (
                            <button
                              key={co.id || code}
                              type="button"
                              title={co.description || co.statement || code}
                              onClick={() => {
                                const next = isSelected
                                  ? selectedCodes.filter((c) => c !== code)
                                  : [...selectedCodes, code];
                                setFormData({ ...formData, co_link: next.join(', ') });
                              }}
                              style={{
                                padding: '4px 10px',
                                borderRadius: '6px',
                                fontSize: '12px',
                                fontWeight: '700',
                                cursor: 'pointer',
                                border: `1px solid ${isSelected ? '#7C3AED' : '#CBD5E1'}`,
                                background: isSelected ? '#7C3AED' : '#F8FAFC',
                                color: isSelected ? '#fff' : '#475569',
                              }}
                            >
                              {isSelected ? '✓ ' : ''}{code}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <select
                        value={formData.co_link}
                        onChange={(e) => setFormData({ ...formData, co_link: e.target.value })}
                        className="form-control"
                        style={{ width: '100%', height: '42px', borderRadius: '8px', fontSize: '13px' }}
                      >
                        <option value="">No COs defined for this subject (Optional)</option>
                      </select>
                    )}
                  </div>
                </div>

                <div style={{ marginTop: '16px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontWeight: '600', fontSize: '13.5px', color: 'var(--c-text)' }}>
                    <input
                      type="checkbox"
                      checked={formData.is_published}
                      onChange={(e) => setFormData({ ...formData, is_published: e.target.checked })}
                      style={{ width: '18px', height: '18px', accentColor: '#7C3AED', cursor: 'pointer' }}
                    />
                    Publish assignment and notify student batch immediately
                  </label>
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className="btn btn-outline"
                  style={{ padding: '10px 24px', borderRadius: '8px', fontWeight: '600', background: 'var(--c-surface)', border: '1px solid var(--c-border)', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: '10px 28px', borderRadius: '8px', background: 'var(--c-brand)', border: 'none', color: '#fff', fontWeight: '700', boxShadow: '0 4px 12px rgba(124, 58, 237, 0.25)', cursor: 'pointer' }}
                >
                  <i className="fa-solid fa-cloud-arrow-up me-2"></i>
                  {editingAssessment ? 'Update Assessment' : 'Save & Deploy Assessment'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Submissions & Marks Grading Drawer Modal */}
        {activeSubmissionsModal && (
          <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.5)', zIndex: 1050, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '20px' }}>
            <div style={{ width: '100%', maxWidth: '880px', maxHeight: '90vh', overflowY: 'auto', borderRadius: '16px', background: 'var(--card-bg, #fff)', padding: '18px', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', borderBottom: '1px solid var(--border-color)', paddingBottom: '14px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>
                    <i className="fa-solid fa-user-check" style={{ color: 'var(--c-success-fg)', marginRight: '8px' }}></i>
                    Student Submissions &amp; Grade Ledger
                  </h3>
                  <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
                    {activeSubmissionsModal.title} &bull; Max: <strong>{activeSubmissionsModal.max_marks} Marks</strong> &bull; Cohort: {activeSubmissionsModal.cohort_name}
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {(activeSubmissionsModal.type === 'cbt_quiz' || activeSubmissionsModal.type === 'interactive_video') && (
                    <button
                      type="button"
                      disabled={publishingResultsId === activeSubmissionsModal.id}
                      onClick={() => handleTogglePublishResults(activeSubmissionsModal, !activeSubmissionsModal.results_published)}
                      className="btn btn-sm"
                      style={{
                        background: activeSubmissionsModal.results_published ? '#FFFBEB' : '#4F46E5',
                        color: activeSubmissionsModal.results_published ? '#B45309' : '#fff',
                        border: activeSubmissionsModal.results_published ? '1px solid #FCD34D' : 'none',
                        padding: '7px 14px',
                        borderRadius: '8px',
                        fontWeight: '700',
                        fontSize: '12.5px',
                        cursor: 'pointer'
                      }}
                    >
                      <i className={`fa-solid ${activeSubmissionsModal.results_published ? 'fa-eye-slash' : 'fa-paper-plane'} me-1`}></i>
                      {activeSubmissionsModal.results_published ? 'Hide Results & Answers' : 'Publish Results & Answers'}
                    </button>
                  )}
                  <button
                    onClick={() => setActiveSubmissionsModal(null)}
                    style={{ background: 'none', border: 'none', fontSize: '18px', color: 'var(--text-muted)', cursor: 'pointer' }}
                  >
                    &times;
                  </button>
                </div>
              </div>

              {activeSubmissionsModal.isGroupAssignment && (
                <GroupGradingPanel
                  assessment={activeSubmissionsModal}
                  rows={submissionRows}
                  groups={submissionGroups}
                  onSaved={() => handleOpenSubmissions(activeSubmissionsModal)}
                />
              )}
              <div className="table-responsive" style={{ border: '1px solid var(--border-color)', borderRadius: '10px', overflowX: 'auto', marginBottom: '20px' }}>
                <table className="data-table" style={{ width: '100%', minWidth: '600px', margin: 0 }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-main, #f8fafc)' }}>
                      <th style={{ padding: '12px 16px', fontSize: '12px' }}>ROLL NO</th>
                      <th style={{ padding: '12px 16px', fontSize: '12px' }}>STUDENT NAME</th>
                      <th style={{ padding: '12px 16px', fontSize: '12px' }}>SUBMITTED ASSET</th>
                      <th style={{ padding: '12px 16px', fontSize: '12px', width: '140px' }}>MARKS OBTAINED</th>
                      <th style={{ padding: '12px 16px', fontSize: '12px' }}>FACULTY REMARKS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {submissionRows.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', padding: '22px', color: 'var(--text-muted)' }}>
                          {savingGrades ? 'Loading section submissions...' : 'No students enrolled in this assignment section.'}
                        </td>
                      </tr>
                    ) : (
                      submissionRows.map((r) => {
                        const grade = studentGrades[r.studentId] || { score: '', remarks: '' };
                        return (
                          <tr key={r.studentId} style={{ borderBottom: '1px solid var(--border-color)' }}>
                            <td style={{ padding: '12px 16px', fontWeight: '700', color: 'var(--c-brand)' }}>
                              {r.rollNumber || 'N/A'}
                            </td>
                            <td style={{ padding: '12px 16px', fontWeight: '600', color: 'var(--text-primary)' }}>
                              <div>{r.studentName}</div>
                              {r.groupName && <div style={{ fontSize: '12px', color: 'var(--c-brand)', fontWeight: 700 }}>{r.groupName}{r.submittedBy ? ` · submitted by ${r.submittedBy}` : ''}{r.peerRating ? ` · peer ${r.peerRating.average}/5` : ''}</div>}
                              <div style={{ fontSize: '12px', fontWeight: '700', color: r.displayStatus === 'Not submitted' ? '#64748B' : r.displayStatus === 'In progress' ? '#0284C7' : r.displayStatus === 'Late' ? '#D97706' : '#059669' }}>
                                {r.displayStatus}
                              </div>
                            </td>
                          <td style={{ padding: '12px 16px', fontSize: '12px', color: '#2563EB' }}>
                            {r.status === 'IN_PROGRESS' ? (
                              <span style={{ color: '#0284C7', fontWeight: '600' }}>
                                <i className="fa-regular fa-clock me-1"></i> Attempt in progress
                              </span>
                            ) : r.file ? (
                              <button
                                type="button"
                                onClick={() => filesService.downloadFile(r.file.id, r.file.originalName).catch(err => showToast(err.response?.data?.message || 'Unable to download submission file.'))}
                                style={{ background: 'none', border: 'none', color: '#2563EB', cursor: 'pointer', padding: 0, fontWeight: '700', textDecoration: 'underline' }}
                              >
                                <i className="fa-solid fa-download me-1"></i> {r.file.originalName}
                              </button>
                            ) : r.answersJson ? (
                              <span style={{ color: 'var(--c-success-fg)', fontWeight: '700' }}>
                                <i className="fa-solid fa-check-double me-1"></i>
                                {r.answersJson.totalCount
                                  ? `Auto-graded: ${r.answersJson.correctCount}/${r.answersJson.totalCount} correct`
                                  : 'MCQ Answers Submitted'}
                              </span>
                            ) : r.text ? (
                              <span style={{ color: 'var(--c-text)' }} title={r.text}>
                                {r.text.length > 60 ? `${r.text.slice(0, 60)}...` : r.text}
                              </span>
                            ) : (
                              <span style={{ color: 'var(--c-text-muted)' }}>Not submitted</span>
                            )}
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <input
                                type="number"
                                step="0.5"
                                max={activeSubmissionsModal.max_marks}
                                min="0"
                                disabled={!r.submissionId || r.status === 'IN_PROGRESS'}
                                value={grade.score ?? ''}
                                onChange={(e) => handleScoreChange(r.studentId, e.target.value)}
                                style={{ width: '70px', height: '34px', borderRadius: '6px', border: '1px solid var(--c-border)', padding: '0 8px', fontSize: '13px', fontWeight: '700' }}
                              />
                              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>/ {activeSubmissionsModal.max_marks}</span>
                            </div>
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            <input
                              type="text"
                              disabled={!r.submissionId || r.status === 'IN_PROGRESS'}
                              placeholder="Feedback / remarks..."
                              value={grade.remarks || ''}
                              onChange={(e) => handleRemarksChange(r.studentId, e.target.value)}
                              style={{ width: '100%', height: '34px', borderRadius: '6px', border: '1px solid var(--c-border)', padding: '0 10px', fontSize: '12.5px' }}
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                  </tbody>
                </table>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setActiveSubmissionsModal(null)}
                  className="btn btn-outline"
                  style={{ padding: '8px 20px', borderRadius: '8px', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveGradesLedger}
                  disabled={savingGrades}
                  className="btn btn-primary"
                  style={{ background: '#059669', borderColor: '#059669', color: '#fff', padding: '8px 24px', borderRadius: '8px', fontWeight: '700', cursor: 'pointer' }}
                >
                  <i className="fa-solid fa-check-double me-1"></i>
                  {savingGrades ? 'Saving Ledger...' : 'Submit & Save Grades Ledger'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default FacultyAssignments;
