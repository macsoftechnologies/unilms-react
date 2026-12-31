import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import lmsService from '../../../services/lms.service';
import academicsService from '../../../services/academics.service';
import studentsService from '../../../services/students.service';
import filesService from '../../../services/files.service';

const mapLearnCourses = (raw, progressMap = {}) => {
  const list = Array.isArray(raw?.data) ? raw.data : (Array.isArray(raw) ? raw : []);
  if (list.length === 0) return [];
  return list.map((c) => {
    const lessons = (c.modules || []).flatMap((m) => m.lessons || []);
    const totalSec = lessons.reduce((acc, l) => acc + (Number(l.durationSec) || Number(l.durationMinutes || 0) * 60), 0);
    const enrolled = Object.prototype.hasOwnProperty.call(progressMap, c.id);
    const pct = enrolled ? progressMap[c.id] : 0;
    return {
      id: c.id,
      uuid: c.id,
      title: c.title,
      category: c.category || 'General',
      duration: Math.round(totalSec / 60),
      chapter_count: c.modules?.length || 0,
      lesson_count: lessons.length,
      description: c.description || '',
      badge: c.level || 'Course',
      progressPct: Math.min(100, Math.max(0, Math.round(Number(pct) || 0))),
      enrolled,
    };
  })
    // Courses the student is taking come first ("Continue Learning"), most progress first.
    .sort((a, b) => Number(b.enrolled) - Number(a.enrolled) || b.progressPct - a.progressPct);
};

const mapLearnNotes = (raw) => {
  const list = Array.isArray(raw?.materials)
    ? raw.materials
    : Array.isArray(raw?.data)
      ? raw.data
      : Array.isArray(raw)
        ? raw
        : [];
  if (list.length === 0) return [];
  const grouped = {};
  list.forEach(m => {
    const sName = m.subject?.name || 'General Coursework';
    if (!grouped[sName]) grouped[sName] = [];
    grouped[sName].push({
      id: m.id,
      title: m.title,
      type: (m.type || 'pdf').toLowerCase(),
      fileId: m.file?.id || m.fileId || null,
      fileName: m.file?.originalName || m.file?.name || m.title || 'resource',
      fileUrl: m.fileUrl && !String(m.fileUrl).startsWith('https://storage.unilms.edu/') ? m.fileUrl : null,
      date: m.createdAt ? new Date(m.createdAt).toLocaleDateString('en-IN') : 'Recent'
    });
  });
  return Object.keys(grouped).map(subject => ({
    subject,
    items: grouped[subject]
  }));
};

const LmsLearnIndex = () => {
  const navigate = useNavigate();
  const cachedCourses = lmsService.getCachedCourses();
  const cachedMats = academicsService.getCachedStudyMaterials();
  const [courses, setCourses] = useState(() => mapLearnCourses(cachedCourses));
  const [notes, setNotes] = useState(() => mapLearnNotes(cachedMats));
  const [cbtCount, setCbtCount] = useState(0);
  const [assignmentsCount, setAssignmentsCount] = useState(0);
  const [loading, setLoading] = useState(() => !cachedCourses && !cachedMats);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const user = (() => { try { return JSON.parse(localStorage.getItem('unilms_user') || '{}'); } catch { return {}; } })();
  const studentName = user.name || `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Student';

  useEffect(() => {
    let isMounted = true;
    Promise.allSettled([
      lmsService.getCourses({ isPublished: true }),
      lmsService.getMyCourses(),
      studentsService.getMyMaterials(),
      studentsService.getMyAssignments(),
    ]).then(([coursesRes, myCoursesRes, matsRes, assignRes]) => {
      if (!isMounted) return;

      const myCoursesRaw = myCoursesRes.status === 'fulfilled'
        ? (Array.isArray(myCoursesRes.value?.data) ? myCoursesRes.value.data : (Array.isArray(myCoursesRes.value) ? myCoursesRes.value : []))
        : [];
      const progressMap = {};
      myCoursesRaw.forEach((mc) => {
        const cid = mc.courseId || mc.course?.id || mc.id;
        if (cid) progressMap[cid] = mc.progressPct ?? mc.progress ?? 0;
      });

      // 1. Live LMS Masterclasses created in Content Creator Studio
      const rawCourses = coursesRes.status === 'fulfilled' ? (coursesRes.value?.data || coursesRes.value || []) : [];
      setCourses(mapLearnCourses(rawCourses, progressMap));

      // 2. Live Subject Study Notes uploaded in Academics / Faculty desk
      const rawMats = matsRes.status === 'fulfilled' ? (matsRes.value?.materials || matsRes.value?.data || matsRes.value || []) : [];
      setNotes(mapLearnNotes(rawMats));

      // 3. Live CBT Tests & Assignments counts
      const rawAssign = assignRes.status === 'fulfilled'
        ? (Array.isArray(assignRes.value?.assignments)
            ? assignRes.value.assignments
            : Array.isArray(assignRes.value?.data)
              ? assignRes.value.data
              : Array.isArray(assignRes.value)
                ? assignRes.value
                : [])
        : [];
      setCbtCount(rawAssign.filter((a) => String(a.type || a.assessmentType || '').toUpperCase().includes('CBT') || String(a.type || '').toUpperCase().includes('QUIZ')).length);
      setAssignmentsCount(rawAssign.length);
    }).catch((e) => {
      console.warn('Learn fetch note:', e.message);
    }).finally(() => {
      if (isMounted) setLoading(false);
    });
    return () => { isMounted = false; };
  }, []);

  const topCourse = courses.length > 0 ? courses[0] : null;
  const categories = ['All', ...Array.from(new Set(courses.map((c) => c.category).filter(Boolean)))];
  const filteredCourses = courses.filter((c) => {
    const matchCat = selectedCategory === 'All' || c.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchQ = !q || c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q) || c.category.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  return (
    <>
      <style>{`
        .learn-hero-card {
          background: linear-gradient(135deg, #2563eb 0%, #4f46e5 52%, #7c3aed 100%);
          border: 1px solid rgba(255, 255, 255, 0.18);
          border-radius: 22px;
          padding: 32px 36px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 32px;
          margin-bottom: 24px;
          box-shadow: 0 16px 36px -8px rgba(79, 70, 229, 0.42);
          position: relative;
          overflow: hidden;
          width: 100%;
          box-sizing: border-box;
          color: #ffffff;
        }
        .learn-hero-card .hero-title {
          color: #ffffff !important;
          font-size: 28px;
          font-weight: 800;
          letter-spacing: -0.02em;
          margin: 0 0 8px 0;
        }
        .learn-hero-card .hero-sub {
          color: rgba(255, 255, 255, 0.85) !important;
          font-size: 14px;
          margin: 0 0 18px 0;
          max-width: 540px;
          line-height: 1.5;
        }
        .learn-search-wrap {
          display: flex;
          align-items: center;
          gap: 10px;
          background: rgba(255, 255, 255, 0.96);
          border-radius: 12px;
          padding: 10px 14px;
          max-width: 440px;
          margin-bottom: 18px;
          box-shadow: 0 4px 14px rgba(15, 23, 42, 0.15);
        }
        .learn-search-wrap input {
          border: none;
          outline: none;
          background: transparent;
          font-size: 13.5px;
          color: var(--c-text-strong);
          width: 100%;
        }
        .learn-hero-pills {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
        }
        .learn-hero-pill {
          background: rgba(255, 255, 255, 0.14);
          border: 1px solid rgba(255, 255, 255, 0.22);
          color: #ffffff;
          font-size: 12px;
          font-weight: 700;
          padding: 5px 12px;
          border-radius: 999px;
        }
        .learn-filter-bar {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          margin-bottom: 24px;
        }
        .learn-cat-pill {
          padding: 7px 16px;
          border-radius: 999px;
          font-size: 13px;
          font-weight: 600;
          border: 1px solid var(--c-border);
          background: var(--c-surface);
          color: var(--c-text);
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .learn-cat-pill:hover {
          border-color: #533afd;
          color: var(--c-brand);
        }
        .learn-cat-pill.active {
          background: var(--c-brand);
          border-color: #533afd;
          color: #ffffff;
        }
        .course-progress-wrap {
          margin-bottom: 16px;
        }
        .course-progress-head {
          display: flex;
          justify-content: space-between;
          font-size: 12px;
          font-weight: 700;
          color: var(--c-text);
          margin-bottom: 6px;
        }
        .course-progress-track {
          height: 6px;
          border-radius: 999px;
          background: #e2e8f0;
          overflow: hidden;
        }
        .course-progress-fill {
          height: 100%;
          border-radius: 999px;
          background: linear-gradient(90deg, #533afd, #3b82f6);
          transition: width 0.3s ease;
        }
        @media (max-width: 900px) {
          .learn-hero-card {
            flex-direction: column;
            padding: 20px 16px !important;
            gap: 20px !important;
            border-radius: 18px !important;
          }
          .hero-right-action {
            width: 100% !important;
            box-sizing: border-box !important;
          }
          .hero-title {
            font-size: 24px !important;
          }
          .hero-stats-row {
            display: grid !important;
            grid-template-columns: repeat(2, 1fr) !important;
            gap: 14px !important;
            width: 100% !important;
          }
        }
        @media (max-width: 480px) {
          .learn-hero-card {
            padding: 16px 14px !important;
            border-radius: 16px !important;
          }
          .hero-title {
            font-size: 20px !important;
          }
          .hero-stat-val {
            font-size: 20px !important;
          }
        }
        .hero-left {
          max-width: 700px;
        }
        .hero-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 6px 16px;
          border-radius: 20px;
          background: linear-gradient(135deg, rgba(99, 102, 241, 0.12), rgba(168, 85, 247, 0.16));
          border: 1px solid rgba(99, 102, 241, 0.35);
          color: var(--c-brand);
          font-size: 12px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.6px;
          margin-bottom: 14px;
        }
        .hero-title {
          font-family: var(--font-sans)!important;
          font-size: 32px !important;
          font-weight: 800 !important;
          line-height: 1.25 !important;
          color: var(--c-text-strong) !important;
          margin-bottom: 10px !important;
        }
        body.dark-mode .hero-title {
          color: #f8fafc !important;
        }
        .hero-title .highlight {
          background: linear-gradient(135deg, #a78bfa, #c084fc, #f472b6);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }
        .hero-desc {
          font-size: 14px;
          line-height: 1.6;
          color: var(--c-text-muted);
          margin-bottom: 24px;
        }
        .hero-stats-row {
          display: flex;
          align-items: center;
          gap: 28px;
          flex-wrap: wrap;
        }
        .hero-stat-item {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .hero-stat-val {
          font-family: var(--font-sans);
          font-size: 26px;
          font-weight: 800;
          line-height: 1;
        }
        .hero-stat-val.val-masterclasses { color: var(--c-brand); }
        .hero-stat-val.val-notes { color: #0284c7; }
        .hero-stat-val.val-tests { color: #f59e0b; }
        .hero-stat-val.val-assignments { color: var(--c-success-fg); }
        .hero-stat-lbl {
          font-size: 12px;
          font-weight: 700;
          color: var(--c-text-muted);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .hero-right-action {
          background: var(--c-surface);
          border: 1px solid rgba(226, 232, 240, 0.9);
          border-radius: 20px;
          padding: 24px;
          width: 330px;
          flex-shrink: 0;
          box-shadow: 0 12px 30px -8px rgba(0, 0, 0, 0.08);
          position: relative;
        }
        .c-watch-tag {
          font-size: 12px;
          font-weight: 800;
          color: #f43f5e;
          text-transform: uppercase;
          letter-spacing: 0.6px;
          margin-bottom: 10px;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .c-watch-title {
          font-family: var(--font-sans);
          font-size: 15px;
          font-weight: 700;
          color: var(--c-text-strong);
          margin-bottom: 10px;
          line-height: 1.35;
        }
        .c-watch-meta {
          font-size: 12px;
          color: var(--c-text-muted);
          margin-bottom: 16px;
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .c-watch-meta span {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .btn-resume-play {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          width: 100%;
          padding: 11px;
          border-radius: 12px;
          background: linear-gradient(135deg, #4f46e5, #7c3aed);
          color: #ffffff;
          font-size: 13px;
          font-weight: 700;
          text-decoration: none;
          box-shadow: 0 4px 14px rgba(99, 102, 241, 0.35);
          transition: all 0.2s;
        }
        .btn-resume-play:hover {
          transform: translateY(-2px);
          box-shadow: 0 6px 20px rgba(99, 102, 241, 0.5);
          color: #ffffff;
        }
        .section-header-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 22px;
        }
        .section-heading-title {
          font-family: var(--font-sans);
          font-size: 20px;
          font-weight: 800;
          color: var(--c-text-strong) !important;
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .section-heading-title span {
          color: var(--c-text-strong) !important;
        }
        body.dark-mode .section-heading-title,
        body.dark-mode .section-heading-title span {
          color: #f8fafc !important;
        }
        .section-heading-sub {
          font-size: 13px;
          color: var(--c-text) !important;
          margin-top: 2px;
        }
        body.dark-mode .section-heading-sub {
          color: var(--c-text-muted) !important;
        }
        .courses-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
          gap: 26px;
          margin-bottom: 40px;
        }
        @media (max-width: 600px) {
          .courses-grid {
            grid-template-columns: 1fr;
            gap: 16px;
          }
        }
        .course-card {
          background: var(--surface, #ffffff);
          border: 1px solid var(--border, var(--c-border));
          border-radius: 20px;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          box-shadow: 0 4px 20px -2px rgba(0, 0, 0, 0.05);
          transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .course-card:hover {
          transform: translateY(-6px);
          box-shadow: 0 16px 32px -4px rgba(99, 102, 241, 0.2);
          border-color: rgba(99, 102, 241, 0.4);
        }
        .course-cover {
          height: 180px;
          position: relative;
          background: linear-gradient(135deg, #1e1b4b, #312e81);
          display: flex;
          align-items: center;
          justify-content: center;
          color: #ffffff;
          font-size: 42px;
        }
        .course-cat-tag {
          position: absolute;
          top: 14px;
          left: 14px;
          background: rgba(15, 23, 42, 0.85);
          backdrop-filter: blur(8px);
          color: #ffffff;
          font-size: 12px;
          font-weight: 800;
          padding: 4px 10px;
          border-radius: 8px;
          border: 1px solid rgba(255, 255, 255, 0.15);
        }
        .course-duration-tag {
          position: absolute;
          bottom: 14px;
          right: 14px;
          background: rgba(15, 23, 42, 0.85);
          backdrop-filter: blur(8px);
          color: #ffffff;
          font-size: 12px;
          font-weight: 700;
          padding: 4px 10px;
          border-radius: 8px;
          display: flex;
          align-items: center;
          gap: 5px;
        }
        .course-body {
          padding: 22px;
          display: flex;
          flex-direction: column;
          flex: 1;
        }
        .course-title {
          font-family: var(--font-sans);
          font-size: 17px;
          font-weight: 800;
          color: var(--text-main, #0f172a);
          margin-bottom: 8px;
          line-height: 1.35;
        }
        .course-desc {
          font-size: 13px;
          color: var(--text-muted, #64748b);
          line-height: 1.5;
          margin-bottom: 16px;
        }
        .course-meta-row {
          display: flex;
          align-items: center;
          gap: 16px;
          margin-bottom: 20px;
          padding-bottom: 16px;
          border-bottom: 1px solid var(--border, var(--c-border));
        }
        .course-meta-item {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 12px;
          color: var(--text-muted, #64748b);
          font-weight: 600;
        }
        .btn-watch-course {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          width: 100%;
          padding: 10px;
          border-radius: 12px;
          background: linear-gradient(135deg, #4f46e5, #7c3aed);
          color: #ffffff;
          font-size: 13px;
          font-weight: 700;
          text-decoration: none;
          transition: all 0.2s;
        }
        .btn-watch-course:hover {
          transform: translateY(-2px);
          box-shadow: 0 4px 14px rgba(99, 102, 241, 0.4);
          color: #ffffff;
        }
        .materials-subject-box {
          background: var(--surface, #ffffff);
          border: 1px solid var(--border, var(--c-border));
          border-radius: 16px;
          padding: 20px;
          margin-bottom: 24px;
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.03);
        }
        .mat-subj-title {
          display: flex;
          align-items: center;
          gap: 10px;
          font-family: var(--font-sans);
          font-size: 15px;
          font-weight: 700;
          color: var(--c-text-strong) !important;
          margin-bottom: 16px;
        }
        .mat-subj-title span {
          color: var(--c-text-strong) !important;
        }
        body.dark-mode .mat-subj-title,
        body.dark-mode .mat-subj-title span {
          color: #f8fafc !important;
        }
        .mat-items-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
          gap: 14px;
        }
        .mat-item-card {
          display: flex;
          align-items: center;
          gap: 14px;
          padding: 12px 16px;
          border-radius: 12px;
          background: var(--bg-canvas, #f8fafc);
          border: 1px solid var(--border, var(--c-border));
          text-decoration: none;
          color: inherit;
          transition: all 0.2s;
        }
        .mat-item-card:hover {
          background: var(--surface-elevated, #ffffff);
          border-color: rgba(99, 102, 241, 0.3);
          transform: translateY(-2px);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
        }
        .mat-icon-wrap {
          width: 38px;
          height: 38px;
          border-radius: 10px;
          background: rgba(99, 102, 241, 0.1);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 18px;
          flex-shrink: 0;
        }
        .mat-info-title {
          font-size: 13px;
          font-weight: 700;
          color: var(--c-text-strong) !important;
          margin-bottom: 3px;
        }
        body.dark-mode .mat-info-title {
          color: #f8fafc !important;
        }
        .mat-info-type {
          font-size: 12px;
          color: var(--c-text-muted) !important;
        }
        body.dark-mode .mat-info-type {
          color: var(--c-text-muted) !important;
        }
        .suite-quick-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
          gap: 20px;
          margin-top: 20px;
        }
        .suite-quick-card {
          background: var(--surface, #ffffff);
          border: 1px solid var(--border, var(--c-border));
          border-radius: 18px;
          padding: 22px;
          text-decoration: none;
          color: var(--c-text-strong) !important;
          display: flex;
          align-items: flex-start;
          gap: 16px;
          transition: all 0.25s;
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.03);
        }
        .suite-quick-card:hover {
          transform: translateY(-4px);
          border-color: #6366f1;
          box-shadow: 0 8px 25px rgba(99, 102, 241, 0.15);
          color: var(--c-text-strong) !important;
        }
        body.dark-mode .suite-quick-card,
        body.dark-mode .suite-quick-card:hover {
          color: #f8fafc !important;
        }
        .sqc-title {
          font-family: var(--font-sans);
          font-size: 16px;
          font-weight: 800;
          color: var(--c-text-strong) !important;
          margin-bottom: 4px;
        }
        body.dark-mode .sqc-title {
          color: #f8fafc !important;
        }
        .sqc-desc {
          font-size: 12.5px;
          color: var(--c-text) !important;
          line-height: 1.5;
        }
        body.dark-mode .sqc-desc {
          color: var(--c-text-muted) !important;
        }
        }
        .sqc-icon {
          width: 44px;
          height: 44px;
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #ffffff;
          font-size: 18px;
          flex-shrink: 0;
        }
        .sqc-title {
          font-size: 15px;
          font-weight: 800;
          color: var(--text-main, #0f172a);
          margin-bottom: 4px;
        }
        .sqc-desc {
          font-size: 12px;
          color: var(--text-muted, #64748b);
          line-height: 1.4;
        }
      `}</style>

      {/* =========================================================================
           WELCOME HERO BANNER (Matches Image 2)
      ========================================================================= */}
      <section className="learn-hero-card">
        <div className="hero-left" style={{ flex: 1 }}>
          <div style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#c7d2fe', marginBottom: '6px' }}>
            WELCOME BACK, {studentName.toUpperCase()}
          </div>
          <h1 className="hero-title">Master <span style={{ color: '#fcd34d' }}>New Skills</span> for a Brighter Future</h1>
          <p className="hero-sub">
            Video courses and study notes.
          </p>
          <div className="learn-search-wrap">
            <i className="fa-solid fa-magnifying-glass" style={{ color: 'var(--c-text-muted)', fontSize: '14px' }}></i>
            <input
              type="text"
              placeholder="Search masterclasses, topics, or categories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="learn-hero-pills">
            <span className="learn-hero-pill">{courses.length} Masterclasses</span>
            <span className="learn-hero-pill">{notes.length} Subject Packs</span>
            <span className="learn-hero-pill">{cbtCount} CBT Quizzes</span>
            <span className="learn-hero-pill">{assignmentsCount} Assignments</span>
          </div>
        </div>

        {/* Hero Illustration (always visible, matching Showcase) */}
        <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <img
            src="/images/lms/career-hero-student.jpg"
            alt="Master New Skills"
            style={{ width: '260px', height: '190px', objectFit: 'cover', borderRadius: '18px', border: '2px solid rgba(255,255,255,0.28)', boxShadow: '0 14px 28px rgba(15, 23, 42, 0.28)' }}
          />
        </div>
      </section>

      <div className="learn-filter-bar">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`learn-cat-pill ${selectedCategory === cat ? 'active' : ''}`}
            onClick={() => setSelectedCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* =========================================================================
           CURRICULUM VIDEO MASTERCLASSES
      ========================================================================= */}
      <div className="section-header-row">
        <div>
          <h2 className="section-heading-title">
            <i className="fa-solid fa-clapperboard" style={{ color: "var(--c-brand)" }}></i>
            <span>Continue Learning & Masterclasses</span>
          </h2>
          <p className="section-heading-sub">Chapter-wise video lessons.</p>
        </div>
      </div>

      <div className="courses-grid">
        {filteredCourses.length > 0 ? (
          filteredCourses.map((course, idx) => (
            <div key={course.id} className="course-card">
              <div className="course-cover" style={{ background: idx % 3 === 0 ? 'linear-gradient(135deg, #0f172a 0%, #1d4ed8 55%, #38bdf8 100%)' : idx % 3 === 1 ? 'linear-gradient(135deg, #312e81 0%, #7c3aed 55%, #ec4899 100%)' : 'linear-gradient(135deg, #064e3b 0%, #0d9488 55%, #38bdf8 100%)' }}>
                <i className="fa-solid fa-film" style={{ opacity: 0.9, filter: 'drop-shadow(0 4px 12px rgba(255,255,255,0.35))' }}></i>
                <span
                  className="course-cat-tag"
                  style={{
                    background: course.progressPct > 0 ? '#10b981' : course.enrolled ? '#f59e0b' : '#6366f1',
                    color: '#ffffff',
                    border: 'none',
                  }}
                >
                  {course.progressPct > 0 ? 'In Progress' : course.enrolled ? 'Enrolled' : 'New'}
                </span>
                <span className="course-duration-tag">
                  <i className="fa-regular fa-clock"></i>
                  <span>{course.duration} mins</span>
                </span>
              </div>

              <div className="course-body">
                <h3 className="course-title">{course.title}</h3>
                <p className="course-desc">{course.description}</p>

                <div className="course-meta-row">
                  <div className="course-meta-item">
                    <i className="fa-solid fa-folder-tree" style={{ color: "#818cf8" }}></i>
                    <span>{course.chapter_count} Chapters</span>
                  </div>
                  <div className="course-meta-item">
                    <i className="fa-solid fa-circle-play" style={{ color: "#f472b6" }}></i>
                    <span>{course.lesson_count} Lessons</span>
                  </div>
                  <div className="course-meta-item">
                    <i className="fa-solid fa-certificate" style={{ color: "#34d399" }}></i>
                    <span>{course.badge}</span>
                  </div>
                </div>

                <div className="course-progress-wrap">
                  <div className="course-progress-head">
                    <span>Completion</span>
                    <span>{course.progressPct}%</span>
                  </div>
                  <div className="course-progress-track">
                    <div className="course-progress-fill" style={{ width: `${course.progressPct}%` }} />
                  </div>
                </div>

                <div style={{ marginTop: "auto" }}>
                  <Link to={`/unilms/lms/learn/course?courseId=${course.uuid}`} className="btn-watch-course">
                    <span>{course.progressPct > 0 ? 'Continue →' : 'Start Masterclass →'}</span>
                  </Link>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)', background: 'var(--surface)', border: '1px dashed var(--border)', borderRadius: '16px', gridColumn: '1 / -1' }}>
            <i className="fa-solid fa-clapperboard" style={{ fontSize: '32px', marginBottom: '12px', display: 'block', opacity: 0.5 }}></i>
            <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-main, #0F172A)' }}>No published courses in active curriculum</div>
            <div style={{ fontSize: '12.5px', marginTop: '4px' }}>Course modules published by your department faculty will appear here</div>
          </div>
        )}
      </div>

      {/* =========================================================================
           SUBJECT NOTES & STUDY MATERIALS
      ========================================================================= */}
      <div className="section-header-row" style={{ marginTop: "36px" }}>
        <div>
          <h2 className="section-heading-title">
            <i className="fa-solid fa-book-bookmark" style={{ color: "#38bdf8" }}></i>
            <span>Subject Notes & Lecture Slides</span>
          </h2>
          <p className="section-heading-sub">Download verified PDFs, handouts, and presentation slides</p>
        </div>
      </div>

      {notes.length > 0 ? (
        notes.map((sn, sIdx) => (
          <div key={sIdx} className="materials-subject-box">
            <div className="mat-subj-title">
              <i className="fa-solid fa-graduation-cap" style={{ color: "#818cf8" }}></i>
              <span>{sn.subject}</span>
              <span style={{ fontSize: "12px", fontWeight: "700", color: "var(--text-muted, #64748b)", marginLeft: "auto" }}>{sn.items.length} Resources</span>
            </div>

            <div className="mat-items-grid">
              {sn.items.map((item) => {
                const handleOpenMaterial = () => {
                  if (item.fileId) {
                    filesService.downloadFile(item.fileId, item.fileName).catch(() => navigate('/unilms/lms/materials'));
                  } else if (item.fileUrl) {
                    window.open(item.fileUrl, '_blank', 'noopener,noreferrer');
                  } else {
                    navigate('/unilms/lms/materials');
                  }
                };
                return (
                <div
                  key={item.id}
                  className="mat-item-card"
                  role="button"
                  tabIndex={0}
                  onClick={handleOpenMaterial}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleOpenMaterial(); } }}
                  style={{ cursor: 'pointer' }}
                  title={`Open ${item.title}`}
                >
                  <div className="mat-icon-wrap">
                    {item.type === 'youtube' ? (
                      <i className="fa-brands fa-youtube" style={{ color: "var(--c-danger-fg)" }}></i>
                    ) : item.type === 'video' ? (
                      <i className="fa-solid fa-circle-play" style={{ color: "var(--c-brand, #6366f1)" }}></i>
                    ) : item.type === 'link' ? (
                      <i className="fa-solid fa-link" style={{ color: "#38bdf8" }}></i>
                    ) : (
                      <i className="fa-regular fa-file-pdf" style={{ color: "#f87171" }}></i>
                    )}
                  </div>
                  <div>
                    <div className="mat-info-title">{item.title}</div>
                    <div className="mat-info-type">{item.type.toUpperCase()} • {item.date}</div>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        ))
      ) : (
        <div style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)', background: 'var(--surface)', border: '1px dashed var(--border)', borderRadius: '16px' }}>
          <i className="fa-solid fa-book-bookmark" style={{ fontSize: '32px', marginBottom: '12px', display: 'block', opacity: 0.5 }}></i>
          <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-main, #0F172A)' }}>No course notes or handouts uploaded</div>
          <div style={{ fontSize: '12.5px', marginTop: '4px' }}>Subject lecture notes and slide decks will be available once uploaded by faculty</div>
        </div>
      )}

      {/* =========================================================================
           CAREER SUITE QUICK LAUNCHPAD
      ========================================================================= */}
      <div className="section-header-row" style={{ marginTop: "36px" }}>
        <div>
          <h2 className="section-heading-title">
            <i className="fa-solid fa-rocket" style={{ color: "#f472b6" }}></i>
            <span>Career Suite & Professional Sandboxes</span>
          </h2>
          <p className="section-heading-sub">Resume, portfolio and placement drives.</p>
        </div>
      </div>

      <div className="suite-quick-grid">
        <Link to="/unilms/lms/career/resume" className="suite-quick-card">
          <div className="sqc-icon" style={{ background: "var(--c-brand)" }}>
            <i className="fa-solid fa-file-invoice"></i>
          </div>
          <div>
            <div className="sqc-title">Resume Builder</div>
            <div className="sqc-desc">Structured resume templates, project highlights, and PDF export.</div>
          </div>
        </Link>

        <Link to="/unilms/lms/career/portfolio" className="suite-quick-card">
          <div className="sqc-icon" style={{ background: "linear-gradient(135deg, #0891b2, #06b6d4)" }}>
            <i className="fa-solid fa-globe"></i>
          </div>
          <div>
            <div className="sqc-title">Digital Portfolio</div>
            <div className="sqc-desc">Personal portfolio website with live showcase, QR, and analytics.</div>
          </div>
        </Link>
      </div>
    </>
  );
};

export default LmsLearnIndex;