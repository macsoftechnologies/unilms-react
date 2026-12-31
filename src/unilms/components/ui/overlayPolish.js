// UI-only helper (31/12/2026).
// Many pages draw their own pop-ups as a full-screen <div style="position:fixed; inset:0">.
// This watcher tags those overlays with CSS classes so they all share one look
// (backdrop, rounded panel, shadow, height limit) and stops the page behind from
// scrolling while one is open. It never changes what a pop-up does, never closes
// one, and never touches its content or buttons.

const OVERLAY = 'ui-overlay';
const PANEL = 'ui-overlay-panel';
const DRAWER = 'ui-overlay--drawer';

function looksLikeOverlay(el) {
  if (!(el instanceof HTMLElement) || el.tagName !== 'DIV') return false;
  const st = el.style;
  if (!st || st.position !== 'fixed') return false;
  if (el.closest('dialog')) return false; // shared Modal already styled
  const full =
    (st.inset === '0px' || st.inset === '0') ||
    ((st.top === '0px' || st.top === '0') && (st.left === '0px' || st.left === '0') &&
      (st.right === '0px' || st.bottom === '0px' || st.width === '100vw' || st.width === '100%'));
  if (!full) return false;
  const bg = st.background || st.backgroundColor || '';
  return /rgba?\(/.test(bg) || st.backdropFilter;
}

function tag(el) {
  if (el.classList.contains(OVERLAY)) return;
  el.classList.add(OVERLAY);
  if (el.style.justifyContent === 'flex-end') el.classList.add(DRAWER);
  const panel = Array.from(el.children).find((c) => c instanceof HTMLElement && c.tagName !== 'STYLE');
  if (panel) panel.classList.add(PANEL);
}

function scan(root) {
  if (!(root instanceof HTMLElement)) return;
  if (looksLikeOverlay(root)) tag(root);
  root.querySelectorAll('div[style*="fixed"]').forEach((el) => { if (looksLikeOverlay(el)) tag(el); });
}

function syncScrollLock() {
  const open = Array.from(document.querySelectorAll(`.${OVERLAY}`))
    .some((el) => el.isConnected && getComputedStyle(el).display !== 'none');
  document.body.classList.toggle('ui-overlay-open', open);
}

export function startOverlayPolish() {
  if (typeof window === 'undefined' || !window.MutationObserver) return;
  let queued = false;
  const run = (records) => {
    records.forEach((r) => r.addedNodes.forEach((n) => scan(n)));
    if (!queued) {
      queued = true;
      requestAnimationFrame(() => { queued = false; syncScrollLock(); });
    }
  };
  new MutationObserver(run).observe(document.body, { childList: true, subtree: true });
  scan(document.body);
  syncScrollLock();
}
