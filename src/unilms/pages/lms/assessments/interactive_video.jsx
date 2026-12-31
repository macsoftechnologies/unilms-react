import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import apiClient from '../../../services/api';
import { videoProviderOf, youtubeIdFrom } from '../../../utils/useVideoWatchTime';
import { confirmText } from '../../../utils/notify';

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
  const [resultsPublished, setResultsPublished] = useState(false);
  const [answers, setAnswers] = useState({});
  const [activeCheckpoint, setActiveCheckpoint] = useState(null);
  const [pendingOption, setPendingOption] = useState(null);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [watchedSeconds, setWatchedSeconds] = useState(0);
  const [seekNotice, setSeekNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState(null);
  const [playerError, setPlayerError] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const playerContainerRef = useRef(null);
  const ytHostRef = useRef(null);
  const vimeoIframeRef = useRef(null);
  const playerInstanceRef = useRef(null);
  const triggeredIdsRef = useRef(new Set());
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const activeCheckpointRef = useRef(activeCheckpoint);
  activeCheckpointRef.current = activeCheckpoint;
  const isSubmittedLockedRef = useRef(false);
  const maxReachedSecRef = useRef(0);
  const pendingDeltaRef = useRef(0);
  const lastSampleTimeRef = useRef(null);

  const handleBack = (e) => {
    if (window.history.length > 1) {
      e.preventDefault();
      navigate(-1);
    }
  };

  const applyPayload = (payload) => {
    const assess = payload.assessment || null;
    const sub = payload.submission || null;
    setAssessment(assess);
    setSubmission(sub);
    setResultsPublished(Boolean(payload.resultsPublished ?? assess?.resultsPublished));

    const saved =
      sub?.answersJson?.myAnswers && typeof sub.answersJson.myAnswers === 'object'
        ? sub.answersJson.myAnswers
        : Array.isArray(sub?.answersJson?.answers)
          ? sub.answersJson.answers.reduce((acc, row) => {
              if (row?.questionId !== undefined && row?.selectedIndex !== null && row?.selectedIndex !== undefined) {
                acc[row.questionId] = row.selectedIndex;
              }
              return acc;
            }, {})
          : {};
    setAnswers(saved);
    Object.keys(saved).forEach((qId) => triggeredIdsRef.current.add(qId));

    const serverWatched = Number(sub?.videoWatchedSeconds ?? sub?.answersJson?.videoWatchedSeconds ?? 0);
    setWatchedSeconds(serverWatched);
    maxReachedSecRef.current = Math.max(maxReachedSecRef.current, serverWatched);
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
        applyPayload(res?.data?.data || res?.data || res || {});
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

  const isSubmittedLocked = Boolean(submission && submission.status !== 'IN_PROGRESS');
  isSubmittedLockedRef.current = isSubmittedLocked;
  const canSeeAnswers = resultsPublished && submission?.status === 'GRADED';

  const provider = videoProviderOf({ videoUrl: assessment?.videoUrl });
  const ytId = youtubeIdFrom({ videoUrl: assessment?.videoUrl });
  const vmId = vimeoIdFrom(assessment?.videoUrl);

  const flushWatchProgress = async (nextAnswers = answersRef.current) => {
    if (!assessmentId || isSubmittedLockedRef.current) return;
    const delta = Math.floor(pendingDeltaRef.current);
    if (delta <= 0 && Object.keys(nextAnswers || {}).length === 0) return;
    pendingDeltaRef.current -= delta;
    try {
      await apiClient.patch(`/academics/assessments/${assessmentId}/progress`, {
        deltaSeconds: delta,
        answers: nextAnswers,
      });
    } catch {
      pendingDeltaRef.current += delta;
    }
  };

  const handlePlaybackTick = (sec, pauseFn, seekBackFn) => {
    if (typeof sec !== 'number' || Number.isNaN(sec)) return;

    // Prevent skipping ahead past furthest verified watched point while attempt is open
    if (!isSubmittedLockedRef.current && sec > maxReachedSecRef.current + 3) {
      seekBackFn(maxReachedSecRef.current);
      setCurrentTimeSec(maxReachedSecRef.current);
      lastSampleTimeRef.current = maxReachedSecRef.current;
      setSeekNotice('Forward skipping is locked — watch sequentially through each checkpoint.');
      setTimeout(() => setSeekNotice(''), 4000);
      return;
    }

    const prevSample = lastSampleTimeRef.current;
    if (prevSample !== null && sec > prevSample && sec - prevSample <= 2.5) {
      pendingDeltaRef.current += sec - prevSample;
    }
    lastSampleTimeRef.current = sec;

    if (sec > maxReachedSecRef.current) {
      maxReachedSecRef.current = sec;
      setWatchedSeconds((prev) => Math.max(prev, Math.floor(sec)));
    }
    setCurrentTimeSec(sec);

    if (isSubmittedLockedRef.current || activeCheckpointRef.current) return;

    const hit = checkpoints.find(
      (cp) =>
        !triggeredIdsRef.current.has(cp.id) &&
        answersRef.current[cp.id] === undefined &&
        sec >= Number(cp.pauseAtSeconds || 0),
    );
    if (hit) {
      triggeredIdsRef.current.add(hit.id);
      pauseFn();
      lastSampleTimeRef.current = null;
      setPendingOption(null);
      setActiveCheckpoint(hit);
    }
  };

  useEffect(() => {
    if (!assessment?.videoUrl || !provider) return undefined;
    let disposed = false;
    let pollTimer = null;
    let heartbeatTimer = null;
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
            playerVars: { rel: 0, modestbranding: 1, fs: 0, start: Math.floor(maxReachedSecRef.current || 0) },
            events: {
              onStateChange: (e) => {
                if (e.data !== 1) lastSampleTimeRef.current = null;
              },
            },
          });
          playerInstanceRef.current = player;
          pollTimer = setInterval(() => {
            try {
              if (player?.getPlayerState?.() === 1) {
                handlePlaybackTick(
                  player.getCurrentTime(),
                  () => player.pauseVideo?.(),
                  (target) => player.seekTo?.(target, true),
                );
              } else {
                lastSampleTimeRef.current = null;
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
          if (maxReachedSecRef.current > 0) {
            player.setCurrentTime(Math.floor(maxReachedSecRef.current)).catch(() => {});
          }
          player.on('timeupdate', (d) => {
            handlePlaybackTick(
              d?.seconds,
              () => player.pause?.(),
              (target) => player.setCurrentTime?.(target),
            );
          });
          player.on('pause', () => {
            lastSampleTimeRef.current = null;
          });
        }

        heartbeatTimer = setInterval(() => {
          flushWatchProgress(answersRef.current);
        }, 10000);
      } catch (err) {
        if (!disposed) setPlayerError(err?.message || 'Unable to initialize embedded video player.');
      }
    })();

    return () => {
      disposed = true;
      if (pollTimer) clearInterval(pollTimer);
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      flushWatchProgress(answersRef.current);
      try {
        if (provider === 'youtube') player?.destroy?.();
        else if (provider === 'vimeo') player?.unload?.();
      } catch {
        /* ignore cleanup */
      }
      playerInstanceRef.current = null;
      lastSampleTimeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assessment?.videoUrl, provider, ytId, vmId, checkpoints.length]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    const el = playerContainerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch (err) {
      console.warn('Fullscreen toggle error:', err);
    }
  };

  const handleConfirmCheckpoint = async () => {
    if (!activeCheckpoint || pendingOption === null) return;
    const nextAnswers = { ...answers, [activeCheckpoint.id]: pendingOption };
    setAnswers(nextAnswers);
    setActiveCheckpoint(null);
    setPendingOption(null);

    await flushWatchProgress(nextAnswers);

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
      const ok = (await confirmText(`${unanswered.length} checkpoint question(s) have not been answered yet. Submit anyway?`,
      ));
      if (!ok) return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await flushWatchProgress(answers);
      const res = await apiClient.post(`/academics/assessments/${assessmentId}/submit`, {
        answers,
        videoWatchedSeconds: Math.max(watchedSeconds, Math.floor(maxReachedSecRef.current || 0)),
      });
      const data = res?.data?.data || res?.data || res || {};
      if (data.resultsPublished && data.autoGraded) {
        setSubmitBanner(
          `Video assessment submitted & graded! Score: ${data.autoGraded.score} / ${assessment?.maxMarks || 0} (${data.autoGraded.correctCount}/${data.autoGraded.totalCount} checkpoints correct)`,
        );
      } else {
        setSubmitBanner(
          'Video assessment submitted! Your score and checkpoint answer key will unlock once faculty publishes results.',
        );
      }
      const refreshed = await apiClient.get(`/academics/assessments/${assessmentId}/my-submission`);
      applyPayload(refreshed?.data?.data || refreshed?.data || {});
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to submit video assessment.');
    } finally {
      setSubmitting(false);
    }
  };

  const answeredCount = checkpoints.filter((cp) => answers[cp.id] !== undefined && answers[cp.id] !== null).length;
  const breakdownMap = new Map(
    (Array.isArray(submission?.answersJson?.answers) ? submission.answersJson.answers : []).map((b) => [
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
            fontSize: '13.5px',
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
            <h1 style={{ fontSize: '20px', fontWeight: '700', color: 'var(--text-main, #0F172A)', margin: '0 0 6px' }}>
              {assessment?.name || 'Interactive Video Assessment'}
            </h1>
            {assessment?.subject && (
              <p style={{ color: 'var(--text-muted, #64748B)', fontSize: '13px', margin: 0 }}>
                {assessment.subject.code}: {assessment.subject.name} &bull; Sequential playback enforced; pauses automatically at each checkpoint
              </p>
            )}
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ background: 'var(--c-surface)', padding: '10px 16px', borderRadius: '12px', border: '1px solid var(--c-border)', textAlign: 'center' }}>
              <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600' }}>Checkpoints</div>
              <div style={{ fontSize: '14px', fontWeight: '700', color: '#0284C7' }}>
                {answeredCount} / {checkpoints.length}
              </div>
            </div>
            <div style={{ background: 'var(--c-surface)', padding: '10px 16px', borderRadius: '12px', border: '1px solid var(--c-border)', textAlign: 'center' }}>
              <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '600' }}>Max Marks</div>
              <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-brand)' }}>{assessment?.maxMarks || 0} Pts</div>
            </div>
            {canSeeAnswers && (
              <div style={{ background: 'var(--c-success-bg)', padding: '10px 16px', borderRadius: '12px', border: '1px solid #A7F3D0', textAlign: 'center' }}>
                <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: '700' }}>Score</div>
                <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-success-fg)' }}>
                  {submission?.score ?? 0} / {assessment?.maxMarks || 0}
                </div>
              </div>
            )}
            {isSubmittedLocked && !canSeeAnswers && (
              <div style={{ background: 'var(--c-warning-bg)', padding: '10px 16px', borderRadius: '12px', border: '1px solid #FCD34D', textAlign: 'center' }}>
                <div style={{ fontSize: '12px', color: 'var(--c-warning-fg)', fontWeight: '700' }}>Status</div>
                <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-warning-fg)' }}>
                  Awaiting Publish
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {loading && (
        <div className="card" style={{ borderRadius: '16px', padding: '28px', textAlign: 'center', border: '1px solid var(--c-border)' }}>
          <i className="fa-solid fa-spinner fa-spin fa-2x" style={{ color: '#0284C7' }}></i>
          <div style={{ marginTop: '12px', color: 'var(--c-text-muted)', fontWeight: '600' }}>Loading interactive video...</div>
        </div>
      )}

      {!loading && errorMsg && (
        <div style={{ background: 'var(--c-danger-bg)', border: '1px solid #FCA5A5', color: 'var(--c-danger-fg)', padding: '14px 18px', borderRadius: '12px', marginBottom: '20px', fontWeight: '600' }}>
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

      {!loading && isSubmittedLocked && !canSeeAnswers && !submitBanner && (
        <div style={{ background: 'var(--c-warning-bg)', border: '1px solid #FCD34D', color: 'var(--c-warning-fg)', padding: '14px 18px', borderRadius: '12px', marginBottom: '20px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <i className="fa-solid fa-lock"></i>
          <span>Submission received. Scores and checkpoint answer keys will unlock once faculty publishes results.</span>
        </div>
      )}

      {seekNotice && (
        <div style={{ background: '#EFF6FF', border: '1px solid #93C5FD', color: '#1D4ED8', padding: '10px 14px', borderRadius: '10px', marginBottom: '16px', fontSize: '13px', fontWeight: '700' }}>
          <i className="fa-solid fa-shield-halved me-2"></i>
          {seekNotice}
        </div>
      )}

      {!loading && assessment && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(260px, 1fr)', gap: '20px', alignItems: 'start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div
              ref={playerContainerRef}
              style={{
                position: 'relative',
                background: '#0F172A',
                borderRadius: isFullscreen ? '0' : '16px',
                overflow: 'hidden',
                aspectRatio: isFullscreen ? undefined : '16 / 9',
                width: '100%',
                height: isFullscreen ? '100vh' : undefined,
                border: isFullscreen ? 'none' : '1px solid #1E293B',
              }}
            >
              <button
                type="button"
                onClick={toggleFullscreen}
                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen with Interactive Checkpoints'}
                style={{
                  position: 'absolute',
                  top: '12px',
                  right: '12px',
                  zIndex: 25,
                  background: 'rgba(15, 23, 42, 0.78)',
                  color: '#fff',
                  border: '1px solid rgba(255,255,255,0.22)',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  backdropFilter: 'blur(6px)',
                }}
              >
                <i className={`fa-solid ${isFullscreen ? 'fa-compress' : 'fa-expand'}`}></i>
                <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
              </button>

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
                <div style={{ color: 'var(--c-text-muted)', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '18px', textAlign: 'center' }}>
                  <i className="fa-solid fa-video-slash fa-2x mb-2"></i>
                  <div>{playerError || 'Video URL could not be embedded. Contact your faculty.'}</div>
                </div>
              )}

              {activeCheckpoint && !isSubmittedLocked && (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    zIndex: 30,
                    background: 'rgba(15, 23, 42, 0.82)',
                    backdropFilter: 'blur(6px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '16px',
                    overflowY: 'auto',
                  }}
                >
                  <div
                    className="card"
                    style={{
                      width: '100%',
                      maxWidth: '560px',
                      maxHeight: '100%',
                      overflowY: 'auto',
                      borderRadius: '16px',
                      border: '2px solid #0284C7',
                      padding: '20px',
                      background: 'var(--c-info-bg)',
                      boxShadow: '0 20px 50px rgba(0, 0, 0, 0.35)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <span style={{ background: '#0284C7', color: '#fff', fontSize: '12px', fontWeight: '700', padding: '4px 10px', borderRadius: '6px' }}>
                        <i className="fa-solid fa-pause me-1"></i> Video Paused @ {formatMMSS(activeCheckpoint.pauseAtSeconds)}
                      </span>
                      <span style={{ fontSize: '12px', fontWeight: '700', color: '#0369A1' }}>
                        {activeCheckpoint.marks || 1} {Number(activeCheckpoint.marks || 1) === 1 ? 'Mark' : 'Marks'}
                      </span>
                    </div>

                    <h3 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)', marginBottom: '12px' }}>
                      {activeCheckpoint.question}
                    </h3>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
                      {(activeCheckpoint.options || []).map((opt, oIdx) => {
                        const checked = pendingOption === oIdx;
                        return (
                          <label
                            key={oIdx}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              padding: '9px 12px',
                              borderRadius: '10px',
                              border: `1.5px solid ${checked ? '#0284C7' : '#CBD5E1'}`,
                              background: checked ? '#E0F2FE' : '#fff',
                              cursor: 'pointer',
                              margin: 0,
                              fontWeight: checked ? '700' : '500',
                              fontSize: '13px',
                            }}
                          >
                            <input
                              type="radio"
                              name={`cp-${activeCheckpoint.id}`}
                              checked={checked}
                              onChange={() => setPendingOption(oIdx)}
                            />
                            <span>
                              <strong style={{ marginRight: '8px', color: 'var(--c-text-muted)' }}>{String.fromCharCode(65 + oIdx)}.</strong>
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
                        width: '100%',
                        background: '#0284C7',
                        border: 'none',
                        borderRadius: '10px',
                        padding: '10px 20px',
                        fontWeight: '700',
                        color: '#fff',
                        cursor: pendingOption === null ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <i className="fa-solid fa-play me-2"></i> Save Answer &amp; Resume Video
                    </button>
                  </div>
                </div>
              )}
            </div>

            {playerError && (
              <div style={{ fontSize: '12.5px', color: 'var(--c-warning-fg)', background: 'var(--c-warning-bg)', border: '1px solid #FCD34D', padding: '10px 14px', borderRadius: '10px' }}>
                {playerError}
              </div>
            )}

            {assessment.description && (
              <div className="card" style={{ borderRadius: '14px', border: '1px solid var(--c-border)', padding: '16px 20px', background: 'var(--c-surface)' }}>
                <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', textTransform: 'uppercase', marginBottom: '6px' }}>
                  Assessment Overview
                </div>
                <div style={{ fontSize: '13px', color: 'var(--c-text)', lineHeight: '1.6' }}>{assessment.description}</div>
              </div>
            )}
          </div>

          <div className="card" style={{ borderRadius: '16px', border: '1px solid var(--c-border)', padding: '18px', background: 'var(--c-surface)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h2 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)', margin: 0 }}>
                Video Checkpoints
              </h2>
              <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700' }}>
                {formatMMSS(currentTimeSec)}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '18px' }}>
              {checkpoints.map((cp, idx) => {
                const isDone = answers[cp.id] !== undefined && answers[cp.id] !== null;
                const b = breakdownMap.get(cp.id);
                const isActive = activeCheckpoint?.id === cp.id;
                const isReached = watchedSeconds >= Number(cp.pauseAtSeconds || 0) || maxReachedSecRef.current >= Number(cp.pauseAtSeconds || 0);

                return (
                  <div
                    key={cp.id || idx}
                    onClick={() => {
                      if (!isSubmittedLocked && !isDone && isReached) {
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
                      cursor: !isSubmittedLocked && !isDone && isReached ? 'pointer' : 'default',
                      opacity: !isDone && !isReached && !isSubmittedLocked ? 0.78 : 1,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>
                      <span style={{ color: '#0284C7' }}>
                        <i className={`fa-solid ${isReached || isDone ? 'fa-clock' : 'fa-lock'} me-1`}></i>
                        {formatMMSS(cp.pauseAtSeconds)}
                      </span>
                      {canSeeAnswers && b ? (
                        <span style={{ color: b.isCorrect ? '#059669' : '#DC2626' }}>
                          {b.isCorrect ? `+${b.marksEarned} pts` : '0 pts'}
                        </span>
                      ) : isDone ? (
                        <span style={{ color: 'var(--c-success-fg)' }}>
                          <i className="fa-solid fa-check-circle me-1"></i> Answered
                        </span>
                      ) : (
                        <span style={{ color: 'var(--c-text-muted)' }}>{isReached ? 'Ready' : 'Watch to unlock'}</span>
                      )}
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--c-text-strong)', fontWeight: '600' }}>
                      {cp.question}
                    </div>
                  </div>
                );
              })}
            </div>

            {!isSubmittedLocked ? (
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinalSubmit}
                className="btn btn-primary"
                style={{
                  width: '100%',
                  background: 'var(--c-brand)',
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
            ) : canSeeAnswers ? (
              <div style={{ background: 'var(--c-success-bg)', border: '1px solid #A7F3D0', borderRadius: '10px', padding: '12px', textAlign: 'center', color: 'var(--c-success-fg)', fontWeight: '700', fontSize: '13px' }}>
                <i className="fa-solid fa-circle-check me-1"></i> Graded: {submission?.score ?? 0} / {assessment?.maxMarks || 0} Marks
              </div>
            ) : (
              <div style={{ background: 'var(--c-warning-bg)', border: '1px solid #FCD34D', borderRadius: '10px', padding: '12px', textAlign: 'center', color: 'var(--c-warning-fg)', fontWeight: '700', fontSize: '12.5px' }}>
                <i className="fa-solid fa-lock me-1"></i> Submitted &mdash; awaiting result publication
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default LmsAssessmentsInteractiveVideo;
