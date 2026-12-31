import { notify } from '../../utils/notify';
import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../components';
import { facultyService } from '../../services/faculty.service';
import { studentsService } from '../../services/students.service';
import obeService from '../../services/obe.service';
import { useConfirmDialog } from '../../components/ConfirmModal';

const FacultyMarks = () => {
  const [searchParams] = useSearchParams();
  const [allocations, setAllocations] = useState([]);
  // One entry per subject + section the user may see (faculty: own; HOD: department).
  const [selectedAllocId, setSelectedAllocId] = useState('');
  const [assessments, setAssessments] = useState([]);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState(searchParams.get('assessment_id') || '');
  const [students, setStudents] = useState([]);
  const [studentScores, setStudentScores] = useState({});
  const [studentQuestionScores, setStudentQuestionScores] = useState({});
  const [savedScoresSnapshot, setSavedScoresSnapshot] = useState({});
  const [isEditing, setIsEditing] = useState(true);
  const [rules, setRules] = useState(null);
  const [subjectCos, setSubjectCos] = useState([]);

  const [isLocked, setIsLocked] = useState(false);
  const [viewScope, setViewScope] = useState('faculty');
  const { confirm, promptDialog, ConfirmDialog } = useConfirmDialog();
  const [toastMsg, setToastMsg] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newAssessForm, setNewAssessForm] = useState({
    name: '',
    examType: 'Internal Assessment',
    maxMarks: '',
    weightage: '',
    coCodes: [],
    questionParts: [],
  });

  const selectedAlloc = allocations.find((a) => a.id === selectedAllocId) || null;
  // D2: weightage only counts when the subject's regulation uses the Weighted internal method; otherwise hide it.
  const weightageCounts = String(selectedAlloc?.subject?.regulation?.internalMethod || '').toUpperCase() === 'WEIGHTED';
  const allocLabel = (a) => {
    const sec = a.cohort?.name && a.section?.name ? `${a.cohort.name} • ${a.section.name}` : a.section?.name || a.cohortName || '';
    return `${a.subject?.code || ''} - ${a.subject?.name || ''}${sec ? ` (${sec})` : ''}`;
  };

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const activePersona = localStorage.getItem('faculty_persona') || 'faculty';
      const scope = searchParams.get('scope') === 'hod' || activePersona === 'hod'
        ? 'hod'
        : (activePersona === 'class_teacher' || searchParams.get('scope') === 'class_teacher')
        ? 'class_teacher'
        : 'faculty';
      setViewScope(scope);
      const wantedStudentId = searchParams.get('student_id');
      const [allocRes, rulesRes, stuRes] = await Promise.allSettled([
        facultyService.getAllocations({ scope }),
        facultyService.getAcademicRules(),
        wantedStudentId && !searchParams.get('section_id') ? studentsService.getStudentById(wantedStudentId) : Promise.resolve(null),
      ]);
      const allocList = (allocRes.status === 'fulfilled' ? (Array.isArray(allocRes.value) ? allocRes.value : allocRes.value?.data || []) : [])
        .filter((a) => a.sectionId || a.electiveClassId);
      setAllocations(allocList);
      if (rulesRes.status === 'fulfilled' && rulesRes.value) setRules(rulesRes.value.data || rulesRes.value);

      const targetStu = stuRes.status === 'fulfilled' ? (stuRes.value?.data || stuRes.value) : null;
      const wantedSubject = searchParams.get('subject_id');
      const wantedSection = searchParams.get('section_id');
      const initial =
        (wantedSubject && allocList.find((a) => a.subjectId === wantedSubject)) ||
        (wantedSection && allocList.find((a) => a.sectionId === wantedSection)) ||
        (targetStu?.sectionId && allocList.find((a) => a.sectionId === targetStu.sectionId)) ||
        allocList[0];
      if (initial && !selectedAllocId) setSelectedAllocId(initial.id);
    } catch (err) {
      console.error('Error loading marks metadata:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitialData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadAssessments = async (alloc) => {
    if (!alloc) return;
    try {
      const [data, roster, cosRes] = await Promise.all([
        facultyService.getAssessments({
          subjectId: alloc.subjectId,
          sectionId: alloc.sectionId,
          ...(viewScope === 'hod' || searchParams.get('scope') === 'hod' ? { scope: 'hod' } : {}),
        }),
        studentsService.getStudents({ sectionId: alloc.sectionId }),
        obeService.getCos(alloc.subjectId).catch(() => []),
      ]);
      const list = Array.isArray(data) ? data : data?.data || [];
      const rosterList = Array.isArray(roster) ? roster : roster?.data || [];
      setSubjectCos(Array.isArray(cosRes) ? cosRes : []);
      setStudents(
        rosterList.map((st) => ({
          id: st.id,
          roll_number: st.rollNumber,
          name: `${st.firstName} ${st.lastName || ''}`.trim(),
        }))
      );
      setAssessments(list);
      setStudentScores({});
      setStudentQuestionScores({});
      const wanted = searchParams.get('assessment_id');
      if (list.length > 0) {
        setSelectedAssessmentId(list.some((a) => a.id === wanted) ? wanted : list[0].id);
      } else {
        setSelectedAssessmentId('');
      }
    } catch (err) {
      console.error('Error loading assessments:', err);
      showToast(err?.response?.data?.message || 'Could not load assessments.');
    }
  };

  useEffect(() => {
    if (selectedAlloc) loadAssessments(selectedAlloc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAllocId]);

  const loadAssessmentMarks = async (assessId) => {
    if (!assessId) return;
    setLoading(true);
    try {
      const details = await facultyService.getAssessmentMarks(assessId);
      if (details && details.marks) {
        const scoresMap = {};
        const qScoresMap = {};
        details.marks.forEach((m) => {
          scoresMap[m.studentId] = Number(m.score);
          if (m.questionScoresJson && typeof m.questionScoresJson === 'object') {
            qScoresMap[m.studentId] = m.questionScoresJson;
          }
        });
        setStudentScores(scoresMap);
        setStudentQuestionScores(qScoresMap);
        setSavedScoresSnapshot(scoresMap);
        setIsEditing(details.marks.length === 0);
      } else {
        setStudentQuestionScores({});
        setSavedScoresSnapshot({});
        setIsEditing(true);
      }
    } catch (err) {
      console.error('Error loading marks roster:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedAssessmentId) {
      loadAssessmentMarks(selectedAssessmentId);
    }
  }, [selectedAssessmentId]);

  const activeAssessment = assessments.find((a) => a.id === selectedAssessmentId);
  const isOrgAdmin = (() => {
    try {
      const u = JSON.parse(localStorage.getItem('unilms_user') || '{}');
      const r = String(u.role || '').toUpperCase();
      return r === 'CAMPUS_ADMIN' || r === 'SUPER_ADMIN' || Boolean(u.is_org_admin || u.isOrgAdmin);
    } catch {
      return false;
    }
  })();
  // HOD review (scope=hod) and admins can approve & lock; the server checks this again.
  const canLock = viewScope === 'hod' || searchParams.get('scope') === 'hod' || isOrgAdmin;

  useEffect(() => {
    setIsLocked(String(activeAssessment?.status || '').toUpperCase() === 'LOCKED');
  }, [activeAssessment?.id, activeAssessment?.status]);

  const handleLockToggle = async (lock) => {
    if (!activeAssessment) return;
    let reason = '';
    if (lock) {
      const ok = await confirm({
        title: 'Approve & Lock Marks',
        message: `Lock ${activeAssessment.name}? Faculty will not be able to change these marks until they are unlocked with a reason.`,
        confirmText: 'Approve & Lock',
      });
      if (!ok) return;
    } else {
      reason = await promptDialog({
        title: 'Unlock Marks',
        message: `Why are the ${activeAssessment.name} marks being unlocked? This is recorded in the audit trail.`,
        placeholder: 'Reason for unlocking...',
        confirmText: 'Unlock',
        required: true,
      });
      if (!reason) return;
    }
    try {
      const updated = await facultyService.lockAssessment(activeAssessment.id, { locked: lock, reason });
      const nextStatus = updated?.status || (lock ? 'LOCKED' : 'ACTIVE');
      setAssessments((prev) => prev.map((a) => (a.id === activeAssessment.id ? { ...a, status: nextStatus } : a)));
      if (lock) setIsEditing(false);
      showToast(lock ? 'Marks approved and locked.' : 'Marks unlocked.');
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not change the lock.');
    }
  };
  const maxMarks = activeAssessment ? Number(activeAssessment.maxMarks) : 0;
  const activeQuestionParts = Array.isArray(activeAssessment?.questionCoMapJson)
    ? activeAssessment.questionCoMapJson
    : [];

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedStudents,
    totalItems,
  } = useTablePagination(students, 10);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleScoreChange = (id, val) => {
    if (isLocked) return;
    const num = parseFloat(val);
    if (val !== '' && num > maxMarks) {
      notify(`Score cannot exceed maximum marks (${maxMarks}).`);
      return;
    }
    setStudentScores((prev) => ({
      ...prev,
      [id]: val === '' ? '' : num,
    }));
  };

  const handleQuestionScoreChange = (studentId, partLabel, partMax, val) => {
    if (isLocked) return;
    const num = parseFloat(val);
    if (val !== '' && Number(partMax) > 0 && num > Number(partMax)) {
      notify(`${partLabel} score cannot exceed ${partMax}.`);
      return;
    }
    setStudentQuestionScores((prev) => {
      const nextStudentParts = {
        ...(prev[studentId] || {}),
        [partLabel]: val === '' ? '' : num,
      };
      const summed = activeQuestionParts.reduce((acc, p) => {
        const v = nextStudentParts[p.label];
        return acc + (v !== '' && v !== undefined && !Number.isNaN(Number(v)) ? Number(v) : 0);
      }, 0);
      setStudentScores((sPrev) => ({ ...sPrev, [studentId]: summed }));
      return { ...prev, [studentId]: nextStudentParts };
    });
  };

  const handleSaveDraft = async (e) => {
    e.preventDefault();
    if (!selectedAssessmentId) {
      notify('Please select or create an assessment first.');
      return;
    }

    try {
      const marksPayload = Object.entries(studentScores)
        .filter(([stId, score]) => {
          const hasScore = score !== '' && score !== null && score !== undefined && !Number.isNaN(Number(score));
          const wasSaved = savedScoresSnapshot[stId] !== undefined && savedScoresSnapshot[stId] !== '';
          return hasScore || (score === '' && wasSaved);
        })
        .map(([stId, score]) => ({
          studentId: stId,
          score: score === '' ? null : Number(score),
          ...(score !== '' && studentQuestionScores[stId] ? { questionScores: studentQuestionScores[stId] } : {}),
        }));
      if (marksPayload.length === 0) {
        notify('Enter at least one score before saving.');
        return;
      }

      await facultyService.saveAssessmentMarks(selectedAssessmentId, marksPayload);
      setSavedScoresSnapshot(studentScores);
      setIsEditing(false);
      showToast(`Marks saved for ${marksPayload.length} student(s).`);
    } catch (err) {
      notify(err?.response?.data?.message || err.message || 'Failed to save marks.');
    }
  };

  const handleCreateAssessment = async (e) => {
    e.preventDefault();
    if (!selectedAlloc) {
      notify('Please select a subject and section first.');
      return;
    }
    if (!newAssessForm.name.trim()) {
      notify('Enter the assessment name.');
      return;
    }

    try {
      const cleanedParts = (newAssessForm.questionParts || [])
        .filter((p) => p.label?.trim() && p.coCode)
        .map((p) => ({
          label: p.label.trim(),
          coCode: String(p.coCode).toUpperCase(),
          maxMarks: Number(p.maxMarks || 0) || 10,
        }));
      const created = await facultyService.createAssessment({
        allocationId: selectedAlloc.id,
        kind: 'INTERNAL',
        name: newAssessForm.name.trim(),
        examType: newAssessForm.examType,
        // Blank → the college's academic rule defaults are applied by the server.
        maxMarks: newAssessForm.maxMarks === '' ? undefined : Number(newAssessForm.maxMarks),
        weightage: !weightageCounts || newAssessForm.weightage === '' ? undefined : Number(newAssessForm.weightage),
        coCodes: newAssessForm.coCodes || [],
        questionCoMap: cleanedParts,
      });

      setIsCreateModalOpen(false);
      setNewAssessForm({ name: '', examType: 'Internal Assessment', maxMarks: '', weightage: '', coCodes: [], questionParts: [] });
      showToast(`Created assessment "${(created?.data || created)?.name || ''}".`);
      loadAssessments(selectedAlloc);
    } catch (err) {
      notify(err.response?.data?.message || err.message || 'Failed to create assessment.');
    }
  };

  return (
    <section className="view-section active">
      {toastMsg && (
        <div
          style={{
            background: '#10B981',
            color: '#fff',
            padding: '12px 18px',
            borderRadius: '10px',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '600', fontSize: '13px' }}>
            <i className="fa-solid fa-circle-check"></i>
            {toastMsg}
          </div>
          <button
            onClick={() => setToastMsg(null)}
            style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '13.5px' }}
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>
      )}

      {/* Top Header Card */}
      <div
        style={{
          background: 'var(--card-bg, #fff)',
          border: '1px solid var(--border-color)',
          borderRadius: '16px',
          padding: '22px 26px',
          marginBottom: '22px',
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
              boxShadow: '0 4px 14px rgba(124, 58, 237, 0.3)',
            }}
          >
            <i className="fa-solid fa-award"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
              Enter marks
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
              Enter internal and lab marks.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className="btn btn-primary"
            style={{
              background: 'var(--c-brand)',
              color: '#fff',
              border: 'none',
              padding: '10px 18px',
              borderRadius: '10px',
              fontWeight: '700',
              fontSize: '13px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <i className="fa-solid fa-circle-plus"></i>
            <span>New Assessment</span>
          </button>
          <Link
            to="/unilms/faculty/dashboard"
            className="btn btn-outline"
            style={{
              background: 'var(--c-surface)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 18px',
              borderRadius: '10px',
              fontWeight: '700',
              fontSize: '13px',
              textDecoration: 'none',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-color)',
            }}
          >
            <i className="fa-solid fa-arrow-left"></i>
            <span>Workbench</span>
          </Link>
        </div>
      </div>

      {/* Selection Filter Bar */}
      <div className="card" style={{ padding: '20px', borderRadius: '14px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', marginBottom: '22px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
          <div>
            <label style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--c-text-muted)', display: 'block', marginBottom: '6px' }}>
              Subject &amp; Section *
            </label>
            <select
              value={selectedAllocId}
              onChange={(e) => setSelectedAllocId(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
            >
              {allocations.length === 0 && <option value="">No subject allocated</option>}
              {allocations.map((a) => (
                <option key={a.id} value={a.id}>
                  {allocLabel(a)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--c-text-muted)', display: 'block', marginBottom: '6px' }}>
              Continuous Assessment Test *
            </label>
            <select
              value={selectedAssessmentId}
              onChange={(e) => setSelectedAssessmentId(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
            >
              {assessments.length > 0 ? (
                assessments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} (Max: {a.maxMarks})
                  </option>
                ))
              ) : (
                <option value="">No assessments created for this course</option>
              )}
            </select>
          </div>
        </div>
      </div>

      {/* Marks Entry Table */}
      <div className="card" style={{ padding: '20px', borderRadius: '14px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700' }}>
              Student Marks Roster {activeAssessment ? `— ${activeAssessment.name}` : ''}
            </h3>
            <span style={{ fontSize: '12.5px', color: 'var(--c-text-muted)' }}>
              Maximum Marks: <strong>{maxMarks}</strong>
            </span>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            {activeAssessment && isLocked && (
              <span style={{ background: 'var(--c-warning-bg)', color: 'var(--c-warning-fg)', padding: '6px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: 700 }}>
                <i className="fa-solid fa-lock me-1"></i> Locked
              </span>
            )}
            {activeAssessment && canLock && (
              isLocked ? (
                <button type="button" onClick={() => handleLockToggle(false)} className="btn btn-outline" style={{ padding: '9px 16px', borderRadius: '8px', fontWeight: '700', fontSize: '13px' }}>
                  <i className="fa-solid fa-lock-open me-1"></i> Unlock
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleLockToggle(true)}
                  disabled={Object.keys(savedScoresSnapshot).length === 0}
                  title={Object.keys(savedScoresSnapshot).length === 0 ? 'No saved marks to approve yet' : 'Approve & Lock'}
                  className="btn btn-primary"
                  style={{ background: '#059669', color: '#fff', border: 'none', padding: '9px 16px', borderRadius: '8px', fontWeight: '700', fontSize: '13px' }}
                >
                  <i className="fa-solid fa-check-double me-1"></i> Approve &amp; Lock
                </button>
              )
            )}
            {isLocked ? null : !isEditing ? (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="btn btn-primary"
                style={{
                  background: 'var(--c-brand)',
                  color: '#fff',
                  border: 'none',
                  padding: '9px 18px',
                  borderRadius: '8px',
                  fontWeight: '700',
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                <i className="fa-solid fa-pen-to-square me-1"></i> Edit Marks
              </button>
            ) : (
              <>
                {Object.keys(savedScoresSnapshot).length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setStudentScores(savedScoresSnapshot);
                      setIsEditing(false);
                    }}
                    className="btn btn-outline"
                    style={{ padding: '9px 16px', borderRadius: '8px', fontWeight: '700', fontSize: '13px' }}
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="btn btn-primary"
                  style={{
                    background: 'var(--c-brand)',
                    color: '#fff',
                    border: 'none',
                    padding: '9px 18px',
                    borderRadius: '8px',
                    fontWeight: '700',
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  <i className="fa-solid fa-floppy-disk me-1"></i> Save Marks
                </button>
              </>
            )}
          </div>
        </div>

        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '550px' }}>
            <thead>
              <tr style={{ background: 'var(--bg-main, #f8fafc)', borderBottom: '2px solid var(--c-border)' }}>
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700' }}>Roll Number</th>
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700' }}>Student Name</th>
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', width: '160px' }}>Score (Max: {maxMarks})</th>
                <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={4} rows={pageSize || 5} />
              ) : paginatedStudents.length === 0 ? (
                <tr>
                  <td colSpan="4" style={{ textAlign: 'center', padding: '30px', color: 'var(--c-text-muted)' }}>
                    No students in this section.
                  </td>
                </tr>
              ) : (
                paginatedStudents.map((st) => {
                  const score = studentScores[st.id] !== undefined ? studentScores[st.id] : '';
                  const pct = score !== '' ? ((Number(score) / maxMarks) * 100).toFixed(0) : null;

                  return (
                    <tr key={st.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px 16px', fontWeight: '700', color: 'var(--c-text-strong)' }}>{st.roll_number}</td>
                      <td style={{ padding: '12px 16px', fontWeight: '600' }}>{st.name}</td>
                      <td style={{ padding: '12px 16px' }}>
                        {isEditing ? (
                          activeQuestionParts.length > 0 ? (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                              {activeQuestionParts.map((part) => (
                                <label key={part.label} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)' }}>
                                  <span>{part.label} ({part.coCode}, /{part.maxMarks}):</span>
                                  <input
                                    type="number"
                                    step="0.5"
                                    min="0"
                                    max={part.maxMarks || maxMarks}
                                    value={studentQuestionScores[st.id]?.[part.label] ?? ''}
                                    onChange={(e) => handleQuestionScoreChange(st.id, part.label, part.maxMarks, e.target.value)}
                                    style={{ width: '64px', padding: '4px 6px', borderRadius: '6px', border: '1px solid var(--c-border)', fontSize: '12px', fontWeight: '700' }}
                                  />
                                </label>
                              ))}
                              <span style={{ fontSize: '12.5px', fontWeight: '700', color: 'var(--c-brand)' }}>
                                = {score !== '' ? score : 0} / {maxMarks}
                              </span>
                            </div>
                          ) : (
                            <input
                              type="number"
                              step="0.5"
                              min="0"
                              max={maxMarks}
                              value={score}
                              onChange={(e) => handleScoreChange(st.id, e.target.value)}
                              placeholder="0.0"
                              style={{
                                width: '100px',
                                padding: '6px 10px',
                                borderRadius: '6px',
                                border: '1px solid var(--c-border)',
                                fontSize: '13px',
                                fontWeight: '700',
                              }}
                            />
                          )
                        ) : (
                          <span style={{ fontWeight: '700', fontSize: '13px', color: 'var(--c-text-strong)' }}>
                            {score !== '' ? `${score} / ${maxMarks}` : '—'}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        {pct !== null ? (
                          <span
                            style={{
                              background: Number(pct) >= 40 ? '#dcfce7' : '#fee2e2',
                              color: Number(pct) >= 40 ? '#166534' : '#dc2626',
                              padding: '3px 8px',
                              borderRadius: '4px',
                              fontWeight: '700',
                              fontSize: '12px',
                            }}
                          >
                            {pct}% ({Number(pct) >= 40 ? 'Pass' : 'Remedial'})
                          </span>
                        ) : (
                          <span style={{ color: 'var(--c-text-muted)', fontSize: '12px' }}>Pending</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          <TablePagination
            currentPage={currentPage}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemName="students"
          />
        </div>
      </div>

      {/* Create Assessment Modal */}
      {isCreateModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: 'var(--c-surface)', borderRadius: '16px', maxWidth: '480px', width: '100%', padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700' }}>Create Continuous Assessment</h3>
              <button onClick={() => setIsCreateModalOpen(false)} style={{ background: 'none', border: 'none', fontSize: '15px', cursor: 'pointer' }}>
                &times;
              </button>
            </div>
            <form onSubmit={handleCreateAssessment} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', marginBottom: '6px' }}>Assessment Name *</label>
                <input
                  type="text"
                  required
                  value={newAssessForm.name}
                  onChange={(e) => setNewAssessForm({ ...newAssessForm, name: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--c-border)' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', marginBottom: '6px' }}>Assessment Type</label>
                <select
                  value={newAssessForm.examType}
                  onChange={(e) => setNewAssessForm({ ...newAssessForm, examType: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--c-border)' }}
                >
                  <option value="Internal Assessment">Internal Assessment (CIA)</option>
                  <option value="Mid-Term Exam">Mid-Term Exam</option>
                  <option value="Lab Practical">Lab Practical Exam</option>
                  <option value="Assignment / Quiz">Assignment / Quiz</option>
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: weightageCounts ? '1fr 1fr' : '1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', marginBottom: '6px' }}>Max Marks</label>
                  <input
                    type="number"
                    value={newAssessForm.maxMarks}
                    min="1"
                    placeholder={rules?.internalAssessment?.maxMarks ? `College default: ${rules.internalAssessment.maxMarks}` : ''}
                    onChange={(e) => setNewAssessForm({ ...newAssessForm, maxMarks: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--c-border)' }}
                  />
                </div>
                {weightageCounts && (
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', marginBottom: '6px' }} title="Splits this subject's internal marks between its assessments">Weightage % (share of internal marks)</label>
                  <input
                    type="number"
                    value={newAssessForm.weightage}
                    min="0"
                    max="100"
                    placeholder={rules?.internalAssessment?.weightage !== undefined ? `College default: ${rules.internalAssessment.weightage}` : ''}
                    onChange={(e) => setNewAssessForm({ ...newAssessForm, weightage: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--c-border)' }}
                  />
                </div>
                )}
              </div>

              {subjectCos.length > 0 && (
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', marginBottom: '6px' }}>
                    Map to Course Outcomes (COs)
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {subjectCos.map((co) => {
                      const code = String(co.code || '').toUpperCase();
                      const selected = (newAssessForm.coCodes || []).includes(code);
                      return (
                        <button
                          key={co.id || code}
                          type="button"
                          onClick={() => {
                            const next = selected
                              ? newAssessForm.coCodes.filter((c) => c !== code)
                              : [...(newAssessForm.coCodes || []), code];
                            setNewAssessForm({ ...newAssessForm, coCodes: next });
                          }}
                          style={{
                            padding: '4px 10px',
                            borderRadius: '6px',
                            fontSize: '12px',
                            fontWeight: '700',
                            cursor: 'pointer',
                            border: `1px solid ${selected ? '#7C3AED' : '#CBD5E1'}`,
                            background: selected ? '#7C3AED' : '#F8FAFC',
                            color: selected ? '#fff' : '#475569',
                          }}
                        >
                          {selected ? '✓ ' : ''}{code}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {subjectCos.length > 0 && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ fontSize: '12.5px', fontWeight: '700', margin: 0 }}>
                      Per-Question CO Split (Optional, e.g. Q1→CO2, Q2→CO3)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const idx = (newAssessForm.questionParts || []).length + 1;
                        setNewAssessForm({
                          ...newAssessForm,
                          questionParts: [
                            ...(newAssessForm.questionParts || []),
                            { label: `Q${idx}`, coCode: subjectCos[0]?.code || 'CO1', maxMarks: 10 },
                          ],
                        });
                      }}
                      style={{ fontSize: '12px', fontWeight: '700', padding: '3px 8px', borderRadius: '6px', border: '1px solid var(--c-border)', background: 'var(--c-surface-subtle)', cursor: 'pointer' }}
                    >
                      + Add Question Part
                    </button>
                  </div>
                  {(newAssessForm.questionParts || []).map((part, pIdx) => (
                    <div key={pIdx} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 80px 30px', gap: '6px', marginBottom: '6px', alignItems: 'center' }}>
                      <input
                        type="text"
                        value={part.label}
                        placeholder="Q1"
                        onChange={(e) => {
                          const next = [...newAssessForm.questionParts];
                          next[pIdx] = { ...next[pIdx], label: e.target.value };
                          setNewAssessForm({ ...newAssessForm, questionParts: next });
                        }}
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--c-border)', fontSize: '12px' }}
                      />
                      <select
                        value={part.coCode}
                        onChange={(e) => {
                          const next = [...newAssessForm.questionParts];
                          next[pIdx] = { ...next[pIdx], coCode: e.target.value };
                          setNewAssessForm({ ...newAssessForm, questionParts: next });
                        }}
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--c-border)', fontSize: '12px' }}
                      >
                        {subjectCos.map((co) => (
                          <option key={co.id || co.code} value={co.code}>{co.code}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min="1"
                        value={part.maxMarks}
                        onChange={(e) => {
                          const next = [...newAssessForm.questionParts];
                          next[pIdx] = { ...next[pIdx], maxMarks: e.target.value };
                          setNewAssessForm({ ...newAssessForm, questionParts: next });
                        }}
                        style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--c-border)', fontSize: '12px' }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = newAssessForm.questionParts.filter((_, idx) => idx !== pIdx);
                          setNewAssessForm({ ...newAssessForm, questionParts: next });
                        }}
                        style={{ background: 'none', border: 'none', color: 'var(--c-danger-fg)', fontWeight: '700', cursor: 'pointer' }}
                      >
                        &times;
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button type="button" onClick={() => setIsCreateModalOpen(false)} className="btn btn-outline" style={{ padding: '8px 14px', borderRadius: '8px' }}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" style={{ padding: '8px 16px', borderRadius: '8px', background: 'var(--c-brand)', color: '#fff', border: 'none', fontWeight: '700' }}>
                  Save Assessment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmDialog />
    </section>
  );
};

export default FacultyMarks;
