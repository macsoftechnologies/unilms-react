// UI-only helper (31/12/2026).
// Long information notices (a block that starts with an ⓘ icon) take a lot of
// room on many pages. This watcher shows each long notice as one line with the
// ⓘ, plus a small "More" button to read the rest. The text stays in the page;
// nothing is removed. Notices that hold buttons, links, fields or tables are left
// as they are, and so are short notices, pop-ups, sign-in pages and print views.

const DONE = 'data-ui-notice';
const MIN_CHARS = 150;
const MAX_CHARS = 1600;
const ICON_SEL = 'i.fa-circle-info, i.fa-info-circle, i.fa-lightbulb, i.fa-circle-question';

function hasTint(el) {
  const cs = getComputedStyle(el);
  const bg = cs.backgroundColor;
  const tinted = bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent';
  const edge = parseFloat(cs.borderLeftWidth) >= 3;
  return tinted || edge;
}

function findNotice(icon) {
  let el = icon.parentElement;
  for (let i = 0; el && i < 4; i += 1, el = el.parentElement) {
    if (el.tagName !== 'DIV' && el.tagName !== 'P') continue;
    if (el.classList.contains('card') || el.classList.contains('view-section')) return null;
    if (hasTint(el)) return el;
  }
  return null;
}

function eligible(box) {
  if (!box || box.hasAttribute(DONE)) return false;
  if (box.closest('.ui-overlay, dialog, .modal, .auth-page, .gw, table, form, [data-no-collapse], .print-area, .ah-finder')) return false;
  if (box.querySelector('button, a[href], input, select, textarea, table, img, canvas')) return false;
  const text = (box.textContent || '').replace(/\s+/g, ' ').trim();
  if (text.length < MIN_CHARS || text.length > MAX_CHARS) return false;
  // Don't touch status/error messages.
  if (box.getAttribute('role') === 'alert' || /alert-(danger|success|warning)/.test(box.className)) return false;
  return true;
}

function collapse(box) {
  box.setAttribute(DONE, '1');
  box.classList.add('ui-notice', 'ui-notice--closed');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ui-notice-toggle';
  btn.setAttribute('aria-expanded', 'false');
  btn.textContent = 'More';
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const open = box.classList.toggle('ui-notice--closed') === false;
    btn.textContent = open ? 'Less' : 'More';
    btn.setAttribute('aria-expanded', String(open));
  });
  box.appendChild(btn);
}

function scan(root) {
  if (/\/login|print|receipt|hall[-_]ticket/i.test(window.location.pathname)) return;
  const scope = root && root.querySelectorAll ? root : document;
  scope.querySelectorAll(ICON_SEL).forEach((icon) => {
    const box = findNotice(icon);
    if (eligible(box)) collapse(box);
  });
}

let started = false;
export function startNoticePolish() {
  if (started || typeof window === 'undefined' || typeof MutationObserver === 'undefined') return;
  started = true;
  let timer = null;
  const run = () => { timer = null; try { scan(document.querySelector('main') || document.body); } catch { /* never break a page */ } };
  const obs = new MutationObserver(() => { if (!timer) timer = setTimeout(run, 250); });
  const begin = () => { run(); obs.observe(document.body, { childList: true, subtree: true }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
  else begin();
}
