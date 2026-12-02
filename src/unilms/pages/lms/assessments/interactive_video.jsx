import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import apiClient from '../../../services/api';
import { videoProviderOf, youtubeIdFrom } from '../../../utils/useVideoWatchTime';

const scriptPromises = {};
function loadExternalScript(src) {
  if (!scriptPromises[src]) {
    scriptPromises[src] = new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        resolve();
        return;
      }
      const el = document.createElement('script');
      el.src = src;
      el.async = true;
      el.onload = () => resolve();
      el.onerror = () => {
        delete scriptPromises[src];
        reject(new Error(`Could not load ${src}`));
      };
      document.head.appendChild(el);
    });
  }
  return scriptPromises[src];
}

function waitForGlobal(check, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      if (check()) return resolve();
      if (Date.now() - started > timeoutMs) return reject(new Error('Video player did not initialize in time.'));
      setTimeout(tick, 100);
    };
    tick();
  });
}

function vimeoIdFrom(videoUrl) {
  const m = String(videoUrl || '').match(/vimeo\.com\/(?:video\/)?(\d+)/);
  return m ? m[1] : null;
}

function formatMMSS(sec) {
  const total = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const LmsAssessmentsInteractiveVideo = () => {
  const navigate = useNavigate();
  const { id: paramId } = useParams();
  const [searchParams] = useSearchParams();
  const assessmentId = paramId || searchParams.get('id');

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [assessment, setAssessment] = useState(null);
  const [submission, setSubmission] = useState(null);
  const [answers, setAnswers] = useState({});
  const [activeCheckpoint, setActiveCheckpoint] = useState(null);
  const [pendingOption, setPendingOption] = useState(null);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [watchedSeconds, setWatchedSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState(null);
  const [playerError, setPlayerError] = useState('');

  const ytHostRef = useRef(null);
  const vimeoIframeRef = useRef(null);
  const playerInstanceRef = useRef(null);
  const triggeredIdsRef = useRef(new Set());
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const activeCheckpointRef = useRef(activeCheckpoint);
  activeCheckpointRef.current = activeCheckpoint;
  const isGradedRef = useRef(false);

  const handleBack = (e) => {
    if (window.history.length > 1) {
      e.preventDefault();
      navigate(-1);
    }
  };

  useEffect(() => {
    if (!assessmentId) {
      setErrorMsg('No interactive video assessment selected.');
      setLoading(false);
      return;
    }
    let mounted = true;
    setLoading(true);
    setErrorMsg(null);
    triggeredIdsRef.current = new Set();

    apiClient
      .get(`/academics/assessments/${assessmentId}/my-submission`)
      .then((res) => {
        if (!mounted) return;
        const payload = res?.data?.data || res?.data || res || {};
        const assess = payload.assessment || null;
        const sub = payload.submission || null;
        setAssessment(assess);
        setSubmission(sub);
        const savedAnswers = sub?.answersJson?.answers;
        if (savedAnswers && typeof savedAnswers === 'object') {
          setAnswers(savedAnswers);
          Object.keys(savedAnswers).forEach((qId) => triggeredIdsRef.current.add(qId));
        }
      })
      .catch((err) => {
        if (mounted) {
          setErrorMsg(err.response?.data?.message || 'Unable to load interactive video assessment.');
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [assessmentId]);

  const checkpoints = useMemo(() => {
    const raw = Array.isArray(assessment?.quizConfigJson) ? assessment.quizConfigJson : [];
    return [...raw].sort((a, b) => Number(a.pauseAtSeconds || 0) - Number(b.pauseAtSeconds || 0));
  }, [assessment?.quizConfigJson]);

  const isGraded = submission?.status === 'GRADED';
  isGradedRef.current = isGraded;

  const provider = videoProviderOf({ videoUrl: assessment?.videoUrl });
  const ytId = youtubeIdFrom({ videoUrl: assessment?.videoUrl });
  const vmId = vimeoIdFrom(assessment?.videoUrl);

  const checkForPauseCheckpoint = (sec, pausePlayerFn) => {
    if (typeof sec !== 'number' || Number.isNaN(sec)) return;
    setCurrentTimeSec(sec);
    setWatchedSeconds((prev) => Math.max(prev, Math.floor(sec)));
    if (isGradedRef.current || activeCheckpointRef.current) return;

    const hit = checkpoints.find(
      (cp) =>
        !triggeredIdsRef.current.has(cp.id) &&
        answersRef.current[cp.id] === undefined &&
        sec >= Number(cp.pauseAtSeconds || 0),
    );
    if (hit) {
      triggeredIdsRef.current.add(hit.id);
      pausePlayerFn();
      setPendingOption(null);
      setActiveCheckpoint(hit);
    }
  };

  useEffect(() => {
    if (!assessment?.videoUrl || !provider) return undefined;
    let disposed = false;
    let pollTimer = null;
    let player = null;

    (async () => {
      try {
        setPlayerError('');
        if (provider === 'youtube' && ytId) {
          await loadExternalScript('https://www.youtube.com/iframe_api');
          await waitForGlobal(() => window.YT && window.YT.Player);
          if (disposed || !ytHostRef.current) return;
          player = new window.YT.Player(ytHostRef.current, {
            videoId: ytId,
            playerVars: { rel: 0, modestbranding: 1 },
          });
          playerInstanceRef.current = player;
          pollTimer = setInterval(() => {
            try {
              if (player?.getPlayerState?.() === 1) {
                checkForPauseCheckpoint(player.getCurrentTime(), () => player.pauseVideo?.());
              }
            } catch {
              /* player not ready yet */
            }
          }, 400);
        } else if (provider === 'vimeo' && vmId) {
          await loadExternalScript('https://player.vimeo.com/api/player.js');
          await waitForGlobal(() => window.Vimeo && window.Vimeo.Player);
          if (disposed || !vimeoIframeRef.current) return;
          player = new window.Vimeo.Player(vimeoIframeRef.current);
          playerInstanceRef.current = player;
          player.on('timeupdate', (d) => {
            checkForPauseCheckpoint(d?.seconds, () => player.pause?.());
          });
        }
      } catch (err) {
        if (!disposed) setPlayerError(err?.message || 'Unable to initialize embedded video player.');
      }
    })();

    return () => {
      disposed = true;
      if (pollTimer) clearInterval(pollTimer);
      try {
        if (provider === 'youtube') player?.destroy?.();
        else if (provider === 'vimeo') player?.unload?.();
      } catch {
        /* ignore cleanup */
      }
      playerInstanceRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assessment?.videoUrl, provider, ytId, vmId, checkpoints.length]);

  const handleConfirmCheckpoint = () => {
    if (!activeCheckpoint || pendingOption === null) return;
    setAnswers((prev) => ({ ...prev, [activeCheckpoint.id]: pendingOption }));
    setActiveCheckpoint(null);
    setPendingOption(null);

    try {
      const p = playerInstanceRef.current;
      if (provider === 'youtube') p?.playVideo?.();
      else if (provider === 'vimeo') p?.play?.();
    } catch {
      /* ignore */
    }
  };

  const handleFinalSubmit = async () => {
    if (!assessmentId || submitting) return;
    const unanswered = checkpoints.filter((cp) => answers[cp.id] === undefined || answers[cp.id] === null);
    if (unanswered.length > 0) {
      const ok = window.confirm(
        `${unanswered.length} checkpoint question(s) have not been answered yet. Submit anyway?`,
      );
      if (!ok) return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.post(`/academics/assessments/${assessmentId}/submit`, {
        answers,
        videoWatchedSeconds: watchedSeconds,
      });
      const data = res?.data?.data || res?.data || res || {};
      if (data.submission) setSubmission(data.submission);
      if (data.autoGraded) {
        setSubmitBanner(
          `Video assessment submitted! Auto-graded Score: ${data.autoGraded.score} / ${assessment?.maxMarks || 0} (${data.autoGraded.correctCount}/${data.autoGraded.totalCount} checkpoints correct)`,
        );
      }
      const refreshed = await apiClient.get(`/academics/assessments/${assessmentId}/my-submission`);
      const refreshedPayload = refreshed?.data?.data || refreshed?.data || {};
      if (refreshedPayload.assessment) setAssessment(refreshedPayload.assessment);
      if (refreshedPayload.submission) setSubmission(refreshedPayload.submission);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to submit video assessment.');
    } finally {
      setSubmitting(false);
    }
  };

  const answeredCount = checkpoints.filter((cp) => answers[cp.id] !== undefined && answers[cp.id] !== null).length;
  const breakdownMap = new Map(
    (Array.isArray(submission?.answersJson?.breakdown) ? submission.answersJson.breakdown : []).map((b) => [
      b.questionId,
      b,
    ]),
  );

  return (
    <div style={{ maxWidth: '1080px', margin: '0 auto', padding: '24px 16px' }}>
      <div style={{ marginBottom: '20px' }}>
        <Link
          to="/unilms/lms/assessments"
          onClick={handleBack}
          style={{
            color: 'var(--primary, #6366F1)',
            textDecoration: 'none',
            fontSize: '14px',
            marginBottom: '12px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontWeight: '700',
          }}
        >
          <i className="fa-solid fa-arrow-left"></i> Back to Assessments
        </Link>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap' }}>
          <div>
            <span
              style={{
                background: 'rgba(14, 165, 233, 0.12)',
                color: '#0284C7',
                fontSize: '12px',
                fontWeight: '700',
                padding: '4px 10px',
                borderRadius: '6px',
                display: 'inline-block',
                marginBottom: '8px',
              }}
            >
              <i className="fa-solid fa-video me-1"></i> Interactive Video Pause Checkpoints
            </span>
            <h1 style={{ fontSize: '24px', fontWeight: '800', color: 'var(--text-main, #0F172A)', margin: '0 0 6px' }}>
              {assessment?.name || 'Interactive Video Assessment'}
            </h1>
            {assessment?.subject && (
              <p style={{ color: 'var(--text-muted, #64748B)', fontSize: '13.5px', margin: 0 }}>
                {assessment.subject.code}: {assessment.subject.name} &bull; Playback pauses automatically at each checkpoint
              </p>
            )}
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ background: '#fff', padding: '10px 16px', borderRadius: '12px', border: '1px solid #E2E8F0', textAlign: 'center' }}>
              <div style={{ fontSize: '11px', color: '#64748B', fontWeight: '600' }}>Checkpoints</div>
              <div style={{ fontSize: '16px', fontWeight: '800', color: '#0284C7' }}>
                {answeredCount} / {checkpoints.length}
              </div>
            </div>
            <div style={{ background: '#fff', padding: '10px 16px', borderRadius: '12px', border: '1px solid #E2E8F0', textAlign: 'center' }}>
              <div style={{ fontSize: '11px', color: '#64748B', fontWeight: '600' }}>Max Marks</div>
              <div style={{ fontSize: '16px', fontWeight: '800', color: '#4F46E5' }}>{assessment?.maxMarks || 0} Pts</div>
            </div>
            {isGraded && (
              <div style={{ background: '#ECFDF5', padding: '10px 16px', borderRadius: '12px', border: '1px solid #A7F3D0', textAlign: 'center' }}>
                <div style={{ fontSize: '11px', color: '#059669', fontWeight: '700' }}>Score</div>
                <div style={{ fontSize: '16px', fontWeight: '800', color: '#047857' }}>
                  {submission?.score ?? 0} / {assessment?.maxMarks || 0}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {loading && (
        <div className="card" style={{ borderRadius: '16px', padding: '40px', textAlign: 'center', border: '1px solid #E2E8F0' }}>
          <i className="fa-solid fa-spinner fa-spin fa-2x" style={{ color: '#0284C7' }}></i>
          <div style={{ marginTop: '12px', color: '#64748B', fontWeight: '600' }}>Loading interactive video...</div>
        </div>
      )}

      {!loading && errorMsg && (
        <div style={{ background: '#FEF2F2', border: '1px solid #FCA5A5', color: '#B91C1C', padding: '14px 18px', borderRadius: '12px', marginBottom: '20px', fontWeight: '600' }}>
          <i className="fa-solid fa-triangle-exclamation me-2"></i>
          {errorMsg}
        </div>
      )}

      {submitBanner && (
        <div style={{ background: '#10B981', color: '#fff', padding: '14px 18px', borderRadius: '12px', marginBottom: '20px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <i className="fa-solid fa-circle-check"></i>
          <span>{submitBanner}</span>
        </div>
      )}

      {!loading && assessment && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(260px, 1fr)', gap: '20px', alignItems: 'start' }}>
          {/* Video + Checkpoint Popup */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ position: 'relative', background: '#0F172A', borderRadius: '16px', overflow: 'hidden', aspectRatio: '16 / 9', border: '1px solid #1E293B' }}>
              {provider === 'youtube' && ytId ? (
                <div ref={ytHostRef} style={{ width: '100%', height: '100%' }} />
              ) : provider === 'vimeo' && vmId ? (
                <iframe
                  ref={vimeoIframeRef}
                  src={`https://player.vimeo.com/video/${vmId}?dnt=1`}
                  title={assessment.name}
                  allow="autoplay; fullscreen; picture-in-picture"
                  style={{ width: '100%', height: '100%', border: 'none' }}
                />
              ) : (
                <div style={{ color: '#94A3B8', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px', textAlign: 'center' }}>
                  <i className="fa-solid fa-video-slash fa-2x mb-2"></i>
                  <div>{playerError || 'Video URL could not be embedded. Contact your faculty.'}</div>
                </div>
              )}
            </div>

            {playerError && (
              <div style={{ fontSize: '12.5px', color: '#B45309', background: '#FFFBEB', border: '1px solid #FCD34D', padding: '10px 14px', borderRadius: '10px' }}>
                {playerError}
              </div>
            )}

            {/* Active Pause Checkpoint Card */}
            {activeCheckpoint && (
              <div
                className="card"
                style={{
                  borderRadius: '16px',
                  border: '2px solid #0284C7',
                  padding: '22px',
                  background: '#F0F9FF',
                  boxShadow: '0 10px 25px rgba(2, 132, 199, 0.12)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <span style={{ background: '#0284C7', color: '#fff', fontSize: '11.5px', fontWeight: '800', padding: '4px 10px', borderRadius: '6px' }}>
                    <i className="fa-solid fa-pause me-1"></i> Video Paused @ {formatMMSS(activeCheckpoint.pauseAtSeconds)}
                  </span>
                  <span style={{ fontSize: '12px', fontWeight: '700', color: '#0369A1' }}>
                    {activeCheckpoint.marks || 1} {Number(activeCheckpoint.marks || 1) === 1 ? 'Mark' : 'Marks'}
                  </span>
                </div>

                <h3 style={{ fontSize: '16px', fontWeight: '800', color: '#0F172A', marginBottom: '14px' }}>
                  {activeCheckpoint.question}
                </h3>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                  {(activeCheckpoint.options || []).map((opt, oIdx) => {
                    const checked = pendingOption === oIdx;
                    return (
                      <label
                        key={oIdx}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '10px 14px',
                          borderRadius: '10px',
                          border: `1.5px solid ${checked ? '#0284C7' : '#CBD5E1'}`,
                          background: checked ? '#E0F2FE' : '#fff',
                          cursor: 'pointer',
                          margin: 0,
                          fontWeight: checked ? '700' : '500',
                          fontSize: '14px',
                        }}
                      >
                        <input
                          type="radio"
                          name={`cp-${activeCheckpoint.id}`}
                          checked={checked}
                          onChange={() => setPendingOption(oIdx)}
                        />
                        <span>
                          <strong style={{ marginRight: '8px', color: '#64748B' }}>{String.fromCharCode(65 + oIdx)}.</strong>
                          {opt}
                        </span>
                      </label>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={pendingOption === null}
                  onClick={handleConfirmCheckpoint}
                  className="btn btn-primary"
                  style={{
                    background: '#0284C7',
                    border: 'none',
                    borderRadius: '10px',
                    padding: '10px 20px',
                    fontWeight: '700',
                    color: '#fff',
                  }}
                >
                  <i className="fa-solid fa-play me-2"></i> Save Answer & Resume Video
                </button>
              </div>
            )}

            {assessment.description && (
              <div className="card" style={{ borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px 20px', background: '#fff' }}>
                <div style={{ fontSize: '12px', fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: '6px' }}>
                  Assessment Overview
                </div>
                <div style={{ fontSize: '13.5px', color: '#334155', lineHeight: '1.6' }}>{assessment.description}</div>
              </div>
            )}
          </div>

          {/* Right Rail: Checkpoint Timeline & Submit */}
          <div className="card" style={{ borderRadius: '16px', border: '1px solid #E2E8F0', padding: '18px', background: '#fff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h2 style={{ fontSize: '15px', fontWeight: '800', color: '#0F172A', margin: 0 }}>
                Video Checkpoints
              </h2>
              <span style={{ fontSize: '12px', color: '#64748B', fontWeight: '700' }}>
                {formatMMSS(currentTimeSec)}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '18px' }}>
              {checkpoints.map((cp, idx) => {
                const isDone = answers[cp.id] !== undefined && answers[cp.id] !== null;
                const b = breakdownMap.get(cp.id);
                const isActive = activeCheckpoint?.id === cp.id;

                return (
                  <div
                    key={cp.id || idx}
                    onClick={() => {
                      if (!isGraded && !isDone) {
                        try {
                          const p = playerInstanceRef.current;
                          if (provider === 'youtube') p?.pauseVideo?.();
                          else if (provider === 'vimeo') p?.pause?.();
                        } catch {
                          /* ignore */
                        }
                        setPendingOption(answers[cp.id] ?? null);
                        setActiveCheckpoint(cp);
                      }
                    }}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: `1px solid ${isActive ? '#0284C7' : isDone ? '#A7F3D0' : '#E2E8F0'}`,
                      background: isActive ? '#F0F9FF' : isDone ? '#ECFDF5' : '#F8FAFC',
                      cursor: !isGraded && !isDone ? 'pointer' : 'default',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>
                      <span style={{ color: '#0284C7' }}>
                        <i className="fa-regular fa-clock me-1"></i>
                        {formatMMSS(cp.pauseAtSeconds)}
                      </span>
                      {isGraded && b ? (
                        <span style={{ color: b.isCorrect ? '#059669' : '#DC2626' }}>
                          {b.isCorrect ? `+${b.marksAwarded}` : '0'} pts
                        </span>
                      ) : isDone ? (
                        <span style={{ color: '#059669' }}>
                          <i className="fa-solid fa-check-circle me-1"></i> Answered
                        </span>
                      ) : (
                        <span style={{ color: '#64748B' }}>Pending</span>
                      )}
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#1E293B', fontWeight: '600' }}>
                      {cp.question}
                    </div>
                  </div>
                );
              })}
            </div>

            {!isGraded ? (
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinalSubmit}
                className="btn btn-primary"
                style={{
                  width: '100%',
                  background: '#4F46E5',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '11px 16px',
                  fontWeight: '700',
                  color: '#fff',
                }}
              >
                {submitting ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin me-2"></i> Submitting...
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-paper-plane me-2"></i> Submit Video Assessment
                  </>
                )}
              </button>
            ) : (
              <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: '10px', padding: '12px', textAlign: 'center', color: '#047857', fontWeight: '700', fontSize: '13px' }}>
                <i className="fa-solid fa-circle-check me-1"></i> Graded: {submission?.score ?? 0} / {assessment?.maxMarks || 0} Marks
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default LmsAssessmentsInteractiveVideo;
