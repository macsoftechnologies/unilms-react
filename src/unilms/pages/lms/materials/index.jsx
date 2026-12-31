import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../../../services/api';
import lmsService from '../../../services/lms.service';
import filesService from '../../../services/files.service';
import { useTenant } from '../../../context/TenantContext';

const mapMaterialsCourses = (raw) => {
  const list = Array.isArray(raw?.data) ? raw.data : (Array.isArray(raw) ? raw : []);
  if (list.length === 0) return [];
  return list.map((c, idx) => ({
    id: c.id || idx + 1,
    title: c.title,
    category: c.category || 'General',
    duration: c.modules?.reduce((acc, m) => acc + (m.lessons?.length || 0) * 15, 0) || 60,
    lessons: c.modules?.reduce((acc, m) => acc + (m.lessons?.length || 0), 0) || (c._count?.modules || 0),
    chapters: c.modules?.length || 1,
    description: c.description || 'Comprehensive interactive course.',
    watchUrl: `/unilms/lms/materials/watch_course?courseId=${c.id}`
  }));
};

const mapGroupedMaterials = (raw) => {
  const list = Array.isArray(raw?.data) ? raw.data : (Array.isArray(raw) ? raw : []);
  if (list.length === 0) return [];
  const grouped = {};
  list.forEach(m => {
    const sName = m.subject?.name || 'General Coursework';
    if (!grouped[sName]) grouped[sName] = [];
    const rawType = String(m.type || 'file').toLowerCase();
    const normType = (rawType === 'file' || rawType === 'pdf') ? 'pdf' : (rawType === 'youtube' || rawType === 'video') ? 'youtube' : 'link';
    grouped[sName].push({
      id: m.id,
      title: m.title,
      date: m.createdAt ? new Date(m.createdAt).toLocaleDateString('en-GB') : 'Recent',
      description: m.description || 'Official lecture notes and syllabus resources.',
      type: normType,
      typeLabel: normType === 'pdf' ? 'PDF / Document' : normType === 'youtube' ? 'YouTube Video' : 'Web Link',
      fileId: m.file?.id || m.fileId || null,
      fileName: m.file?.originalName || m.fileName || m.title,
      fileUrl: m.fileUrl && !String(m.fileUrl).startsWith('https://storage.unilms.edu/') ? m.fileUrl : null,
      size: m.file?.originalName || m.fileName || (normType === 'youtube' ? 'YouTube Lesson' : 'External Link')
    });
  });
  return Object.keys(grouped).map(subject => ({
    subject,
    materials: grouped[subject]
  }));
};

const getYouTubeEmbedUrl = (url) => {
  if (!url) return null;
  const m = String(url).match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? `https://www.youtube.com/embed/${m[1]}?autoplay=1&rel=0` : null;
};

const LmsMaterialsIndex = () => {
  const cachedCourses = lmsService.getCachedCourses();
  const [coursesList, setCoursesList] = useState(() => mapMaterialsCourses(cachedCourses));
  const [subjectMaterialsList, setSubjectMaterialsList] = useState([]);
  const [setupIssue, setSetupIssue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState(null);
  const [activeVideoModal, setActiveVideoModal] = useState(null);
  const [activePdfModal, setActivePdfModal] = useState(null);
  const [pdfLoadingId, setPdfLoadingId] = useState(null);
  const closePdfModal = () => {
    if (activePdfModal?.url) window.URL.revokeObjectURL(activePdfModal.url);
    setActivePdfModal(null);
  };
  const openPdfInPage = async (m) => {
    setPdfLoadingId(m.id);
    try {
      const { url, filename } = await filesService.getFileBlobUrl(m.fileId, m.fileName || `${m.title}.pdf`, 'application/pdf');
      setActivePdfModal({ title: m.title, url, filename, fileId: m.fileId });
    } catch (err) {
      showToast(err?.response?.data?.message || 'Unable to open PDF.');
    } finally {
      setPdfLoadingId(null);
    }
  };
  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  // F10-05: CMS-only colleges have no video courses; do not call the LMS course API (it answers 403).
  const { tenant } = useTenant();
  const isLmsEnabled = Boolean(tenant?.lmsEnabled);

  useEffect(() => {
    let isMounted = true;
    Promise.allSettled([
      isLmsEnabled ? lmsService.getCourses({ isPublished: true }) : Promise.resolve([]),
      apiClient.get('/students/me/materials')
    ]).then(([coursesRes, matsRes]) => {
      if (!isMounted) return;

      // 1. Live LMS Video Courses published from Content Creator Studio
      const rawCourses = coursesRes.status === 'fulfilled' ? (coursesRes.value?.data || coursesRes.value || []) : [];
      setCoursesList(mapMaterialsCourses(rawCourses));

      // 2. Live Subject Study Materials scoped to this student's current subjects & section
      const matsPayload = matsRes.status === 'fulfilled'
        ? (matsRes.value?.data?.data ?? matsRes.value?.data ?? matsRes.value ?? {})
        : {};
      const rawMats = Array.isArray(matsPayload?.materials) ? matsPayload.materials : (Array.isArray(matsPayload) ? matsPayload : []);
      setSubjectMaterialsList(mapGroupedMaterials(rawMats));
      setSetupIssue(matsPayload?.setupIssue || null);
    }).catch((e) => {
      console.warn('Materials fetch note:', e.message);
    }).finally(() => {
      if (isMounted) setLoading(false);
    });
    return () => { isMounted = false; };
  }, [isLmsEnabled]);
  return (
    <>
      <div className="lms-page-header">
        <h1><i className="fa-solid fa-play-circle me-2" style={{ color: "var(--primary)" }}></i> Learning & Content Library</h1>
        <p>Videos, lectures and study notes.</p>
      </div>
      {toastMsg && (
        <div style={{ marginBottom: '16px', padding: '12px 16px', borderRadius: '10px', background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', fontSize: '13px', fontWeight: '600', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span><i className="fa-solid fa-circle-exclamation me-2"></i>{toastMsg}</span>
          <button type="button" onClick={() => setToastMsg(null)} style={{ background: 'none', border: 'none', color: 'var(--c-danger-fg)', cursor: 'pointer', fontWeight: '700' }}>&times;</button>
        </div>
      )}
      {setupIssue && subjectMaterialsList.length === 0 && (
        <div style={{ marginBottom: '16px', padding: '12px 16px', borderRadius: '10px', background: 'var(--c-warning-bg)', border: '1px solid #FDE68A', color: 'var(--c-warning-fg)', fontSize: '13px', fontWeight: '600' }}>
          <i className="fa-solid fa-circle-info me-2"></i>{setupIssue}
        </div>
      )}

      <div style={{ marginBottom: "40px" }}>
        <h2 style={{ margin: "0 0 20px", fontSize: "18px", color: "var(--primary)", display: "flex", alignItems: "center", gap: "8px" }}>
          <i className="fa-solid fa-clapperboard"></i> Video Courses & Masterclasses
        </h2>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "24px" }}>
          {coursesList.length === 0 ? (
            <div style={{ gridColumn: '1 / -1', padding: '22px', textAlign: 'center', background: 'var(--c-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
              <i className="fa-solid fa-graduation-cap" style={{ fontSize: '32px', color: 'var(--c-text-muted)', marginBottom: '8px' }}></i>
              <p style={{ margin: 0, color: 'var(--text-muted)' }}>No courses published yet for this academic department.</p>
            </div>
          ) : (
            coursesList.map((c) => (
            <div key={c.id} className="card" style={{ display: "flex", flexDirection: "column", overflow: "hidden", padding: "0", border: "1px solid var(--border-color)", borderRadius: "16px" }}>
              <div style={{ width: "100%", height: "160px", background: "linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)", display: "flex", alignItems: "center", justifyContent: "center", color: "white", fontSize: "26px", position: "relative" }}>
                <i className="fa-solid fa-film"></i>
                <div style={{ position: "absolute", bottom: "10px", right: "12px", background: "rgba(0,0,0,0.6)", padding: "2px 8px", borderRadius: "6px", fontSize: "12px", fontWeight: "700" }}>
                  <i className="fa-regular fa-clock me-1"></i> {c.duration} mins
                </div>
              </div>

              <div style={{ padding: "20px", display: "flex", flexDirection: "column", flex: "1" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                  <span className="badge" style={{ background: "rgba(79, 70, 229, 0.1)", color: "var(--primary)", fontSize: "12px", fontWeight: "600", padding: "4px 10px", borderRadius: "20px" }}>
                    {c.category}
                  </span>
                  <small style={{ color: "var(--text-muted)", fontSize: "12px" }}>
                    <i className="fa-solid fa-video me-1"></i> {c.lessons} Lessons
                  </small>
                </div>

                <h3 style={{ margin: "0 0 8px", fontSize: "14px", lineHeight: "1.4", fontWeight: "700", color: "var(--text-primary)" }}>
                  {c.title}
                </h3>

                <p style={{ fontSize: "13px", color: "var(--text-muted)", margin: "0 0 16px", lineHeight: "1.5", flexGrow: "1" }}>
                  {c.description}
                </p>

                <div style={{ marginTop: "auto", paddingTop: "14px", borderTop: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <small style={{ color: "var(--text-muted)" }}>
                    <i className="fa-solid fa-layer-group me-1"></i> {c.chapters} Chapters
                  </small>
                </div>
              </div>
            </div>
          )))}
        </div>
      </div>

      <h2 style={{ margin: "0 0 20px", fontSize: "18px", color: "var(--primary)", display: "flex", alignItems: "center", gap: "8px" }}>
        <i className="fa-solid fa-book-open"></i> Subject Study Materials & Handouts
      </h2>

      {subjectMaterialsList.length === 0 ? (
        <div style={{ padding: '22px', textAlign: 'center', background: 'var(--c-surface)', borderRadius: '12px', border: '1px solid var(--border)' }}>
          <i className="fa-solid fa-book-open" style={{ fontSize: '32px', color: 'var(--c-text-muted)', marginBottom: '8px' }}></i>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>No study materials or handouts uploaded yet for this department.</p>
        </div>
      ) : (
        subjectMaterialsList.map((subj, idx) => (
        <div key={idx} style={{ marginBottom: "32px" }}>
          <h3 style={{ margin: "0 0 16px", fontSize: "14px", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "8px" }}>
            <i className="fa-solid fa-folder-closed" style={{ color: "var(--primary)" }}></i> {subj.subject}
          </h3>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "20px" }}>
            {subj.materials.map((m) => (
              <div key={m.id} className="card" style={{ display: "flex", flexDirection: "column", borderRadius: "14px", padding: "18px" }}>
                <div style={{ display: "flex", gap: "14px", marginBottom: "14px" }}>
                  <div style={{
                    width: "44px",
                    height: "44px",
                    borderRadius: "10px",
                    background: m.type === 'pdf' ? "rgba(239, 68, 68, 0.1)" : m.type === 'youtube' ? "rgba(220, 38, 38, 0.1)" : "rgba(16, 185, 129, 0.1)",
                    color: m.type === 'pdf' ? "#ef4444" : m.type === 'youtube' ? "#dc2626" : "#10b981",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "18px",
                    flexShrink: 0
                  }}>
                    <i className={m.type === 'pdf' ? 'fa-solid fa-file-pdf' : m.type === 'youtube' ? 'fa-brands fa-youtube' : 'fa-solid fa-link'}></i>
                  </div>

                  <div>
                    <h4 style={{ margin: "0 0 4px", fontSize: "13.5px", lineHeight: "1.3", fontWeight: "700" }}>{m.title}</h4>
                    <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                      {m.typeLabel} &bull; Uploaded {m.date}
                    </div>
                  </div>
                </div>

                <p style={{ fontSize: "12.5px", color: "var(--text-muted)", margin: "0 0 16px", lineHeight: "1.5", flexGrow: 1 }}>
                  {m.description}
                </p>

                <div style={{ marginTop: "auto", paddingTop: "12px", borderTop: "1px solid var(--border)" }}>
                  {m.fileId ? (
                    (m.type === 'pdf' || /\.pdf$/i.test(m.fileName || '')) ? (
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          onClick={() => openPdfInPage(m)}
                          disabled={pdfLoadingId === m.id}
                          className="btn btn-primary"
                          style={{ flex: 1, fontSize: "12.5px", borderRadius: "10px" }}
                        >
                          <i className={pdfLoadingId === m.id ? "fa-solid fa-spinner fa-spin me-1" : "fa-regular fa-file-pdf me-1"}></i>
                          {pdfLoadingId === m.id ? 'Opening...' : 'Open PDF'}
                        </button>
                        <button
                          type="button"
                          title="Download PDF"
                          onClick={() => filesService.downloadFile(m.fileId, m.fileName).catch(err => showToast(err.response?.data?.message || 'Unable to download file.'))}
                          className="btn btn-outline"
                          style={{ fontSize: "12.5px", borderRadius: "10px", padding: '0 12px' }}
                        >
                          <i className="fa-solid fa-download"></i>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => filesService.downloadFile(m.fileId, m.fileName).catch(err => showToast(err.response?.data?.message || 'Unable to download file.'))}
                        className="btn btn-outline"
                        style={{ width: "100%", fontSize: "12.5px", borderRadius: "10px" }}
                      >
                        <i className="fa-solid fa-download me-1"></i>
                        Download Resource
                      </button>
                    )
                  ) : m.fileUrl ? (
                    m.type === 'youtube' && getYouTubeEmbedUrl(m.fileUrl) ? (
                      <button
                        type="button"
                        onClick={() => setActiveVideoModal({ title: m.title, embedUrl: getYouTubeEmbedUrl(m.fileUrl), rawUrl: m.fileUrl })}
                        className="btn btn-outline"
                        style={{ width: "100%", fontSize: "12.5px", borderRadius: "10px", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                      >
                        <i className="fa-brands fa-youtube me-1" style={{ color: "var(--c-danger-fg)" }}></i>
                        Watch Video
                      </button>
                    ) : (
                      <a
                        href={m.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-outline"
                        style={{ width: "100%", fontSize: "12.5px", borderRadius: "10px", display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}
                      >
                        <i className={m.type === 'youtube' ? 'fa-brands fa-youtube me-1' : 'fa-solid fa-arrow-up-right-from-square me-1'}></i>
                        {m.type === 'youtube' ? 'Watch Video' : 'Open Resource'}
                      </a>
                    )
                  ) : (
                    <div style={{ fontSize: "12px", color: "var(--c-danger-fg)", fontWeight: "700", textAlign: "center", padding: "6px" }}>
                      File missing — re-upload
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )))}

      {activePdfModal && (
        <div
          onClick={closePdfModal}
          style={{ position: "fixed", inset: 0, zIndex: 1300, background: "rgba(15, 23, 42, 0.78)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: "1000px", height: "88vh", background: "#0F172A", borderRadius: "16px", overflow: "hidden", display: "flex", flexDirection: "column", boxShadow: "0 24px 60px rgba(0,0,0,0.45)", border: "1px solid rgba(255,255,255,0.12)" }}
          >
            <div style={{ padding: "12px 18px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", borderBottom: "1px solid rgba(255,255,255,0.1)", color: "#fff" }}>
              <div style={{ fontWeight: "700", fontSize: "13.5px", display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                <i className="fa-regular fa-file-pdf" style={{ color: "#f87171", fontSize: "18px", flexShrink: 0 }}></i>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{activePdfModal.title}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={() => filesService.downloadFile(activePdfModal.fileId, activePdfModal.filename).catch(err => showToast(err?.response?.data?.message || 'Unable to download file.'))}
                  style={{ background: "rgba(255,255,255,0.12)", border: "none", color: "#fff", height: "30px", padding: "0 12px", borderRadius: "8px", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                >
                  <i className="fa-solid fa-download me-1"></i>Download
                </button>
                <button
                  type="button"
                  onClick={closePdfModal}
                  style={{ background: "rgba(255,255,255,0.1)", border: "none", color: "#fff", width: "30px", height: "30px", borderRadius: "8px", fontSize: "16px", cursor: "pointer" }}
                >
                  &times;
                </button>
              </div>
            </div>
            <iframe
              src={activePdfModal.url}
              title={activePdfModal.title}
              style={{ width: "100%", flex: 1, border: "none", background: "#fff" }}
            />
          </div>
        </div>
      )}

      {activeVideoModal && (
        <div
          onClick={() => setActiveVideoModal(null)}
          style={{ position: "fixed", inset: 0, zIndex: 1300, background: "rgba(15, 23, 42, 0.78)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: "860px", background: "#0F172A", borderRadius: "16px", overflow: "hidden", boxShadow: "0 24px 60px rgba(0,0,0,0.45)", border: "1px solid rgba(255,255,255,0.12)" }}
          >
            <div style={{ padding: "12px 18px", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid rgba(255,255,255,0.1)", color: "#fff" }}>
              <div style={{ fontWeight: "700", fontSize: "13.5px", display: "flex", alignItems: "center", gap: "8px" }}>
                <i className="fa-brands fa-youtube" style={{ color: "var(--c-danger-fg)", fontSize: "18px" }}></i>
                <span>{activeVideoModal.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveVideoModal(null)}
                style={{ background: "rgba(255,255,255,0.1)", border: "none", color: "#fff", width: "30px", height: "30px", borderRadius: "8px", fontSize: "14px", cursor: "pointer" }}
              >
                &times;
              </button>
            </div>
            <div style={{ position: "relative", aspectRatio: "16 / 9", background: "#000" }}>
              <iframe
                src={activeVideoModal.embedUrl}
                title={activeVideoModal.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
                style={{ width: "100%", height: "100%", border: "none" }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default LmsMaterialsIndex;