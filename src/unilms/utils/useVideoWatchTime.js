import { useEffect, useRef, useState } from 'react';

/**
 * Counts only seconds of video that actually play, using the YouTube IFrame API or the
 * Vimeo Player API. Seeking ahead, pausing, or leaving the tab open does not add time.
 *
 * Reports in small batches through `report(deltaSeconds, positionSeconds)`.
 * The server still caps every report to real elapsed time.
 */

const scriptPromises = {};
function loadScript(src) {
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

function waitFor(check, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      if (check()) return resolve();
      if (Date.now() - started > timeoutMs) return reject(new Error('Video player did not load.'));
      setTimeout(tick, 100);
    };
    tick();
  });
}

/** YouTube video id from the lesson (videoRef) or its embed URL. */
export function youtubeIdFrom(lesson) {
  if (lesson?.videoRef && /^[A-Za-z0-9_-]{11}$/.test(lesson.videoRef)) return lesson.videoRef;
  const m = String(lesson?.videoUrl || '').match(/(?:embed\/|v=|youtu\.be\/|shorts\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

export function videoProviderOf(lesson) {
  const p = String(lesson?.videoProvider || '').toLowerCase();
  if (p === 'youtube' || p === 'vimeo') return p;
  const url = String(lesson?.videoUrl || '');
  if (/youtube(-nocookie)?\.com|youtu\.be/.test(url)) return 'youtube';
  if (/vimeo\.com/.test(url)) return 'vimeo';
  return null;
}

const MAX_STEP_SECONDS = 2.5; // a bigger jump between samples is a seek, not playback
const REPORT_EVERY_MS = 15000;

export function useVideoWatchTime({ lesson, hostRef, iframeRef, report }) {
  const [trackerError, setTrackerError] = useState('');
  const watchedRef = useRef(0);
  const positionRef = useRef(0);
  const lastTimeRef = useRef(null);
  const reportRef = useRef(report);
  useEffect(() => {
    reportRef.current = report;
  }, [report]);

  const provider = videoProviderOf(lesson);

  useEffect(() => {
    if (!lesson?.id || !provider) return undefined;
    let disposed = false;
    let player = null;
    let pollTimer = null;

    const addSample = (seconds) => {
      if (typeof seconds !== 'number' || Number.isNaN(seconds)) return;
      const last = lastTimeRef.current;
      if (last !== null) {
        const step = seconds - last;
        if (step > 0 && step <= MAX_STEP_SECONDS) watchedRef.current += step;
      }
      lastTimeRef.current = seconds;
      positionRef.current = seconds;
    };

    const flush = () => {
      const whole = Math.floor(watchedRef.current);
      if (whole < 1) return;
      watchedRef.current -= whole;
      Promise.resolve(reportRef.current?.(whole, Math.floor(positionRef.current))).catch(() => {});
    };

    const reportTimer = setInterval(flush, REPORT_EVERY_MS);

    (async () => {
      try {
        if (provider === 'youtube') {
          const videoId = youtubeIdFrom(lesson);
          if (!videoId || !hostRef.current) return;
          await loadScript('https://www.youtube.com/iframe_api');
          await waitFor(() => window.YT && window.YT.Player);
          if (disposed) return;
          player = new window.YT.Player(hostRef.current, {
            videoId,
            host: 'https://www.youtube-nocookie.com',
            playerVars: { rel: 0, modestbranding: 1 },
            events: {
              onStateChange: (e) => {
                // 1 = playing; anything else: stop counting and send what we have.
                if (e.data !== 1) {
                  lastTimeRef.current = null;
                  flush();
                }
              },
            },
          });
          pollTimer = setInterval(() => {
            try {
              if (player?.getPlayerState?.() === 1) addSample(player.getCurrentTime());
              else lastTimeRef.current = null;
            } catch {
              /* player not ready yet */
            }
          }, 1000);
        } else if (provider === 'vimeo') {
          if (!iframeRef.current) return;
          await loadScript('https://player.vimeo.com/api/player.js');
          await waitFor(() => window.Vimeo && window.Vimeo.Player);
          if (disposed) return;
          player = new window.Vimeo.Player(iframeRef.current);
          player.on('timeupdate', (d) => addSample(d?.seconds));
          player.on('seeked', (d) => {
            lastTimeRef.current = d?.seconds ?? null;
          });
          player.on('pause', () => {
            lastTimeRef.current = null;
            flush();
          });
          player.on('ended', () => {
            lastTimeRef.current = null;
            flush();
          });
        }
      } catch (err) {
        if (!disposed) setTrackerError(err?.message || 'Watch time could not be tracked for this video.');
      }
    })();

    return () => {
      disposed = true;
      clearInterval(reportTimer);
      if (pollTimer) clearInterval(pollTimer);
      flush();
      try {
        if (provider === 'youtube') player?.destroy?.();
        else if (provider === 'vimeo') player?.unload?.();
      } catch {
        /* already gone */
      }
      lastTimeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson?.id, provider]);

  return { provider, trackerError };
}

export default useVideoWatchTime;
