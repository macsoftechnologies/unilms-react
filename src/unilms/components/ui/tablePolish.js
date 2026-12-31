// UI-only helper (31/12/2026): list-page tools for every data table.
//  • "Columns" button: hide/show columns (remembered per page and table).
//  • Quick filter box: only when the page has no search box of its own.
//  • Row "⋯" button on phones: opens that row's own action buttons.
// It never moves, removes or re-creates the page's own rows or buttons; it only
// adds a small toolbar, CSS rules and classes, so every button keeps working.

const SEEN = 'data-ui-tbl';
let seq = 0;

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};

function headers(table) {
  const row = table.tHead && table.tHead.rows[table.tHead.rows.length - 1];
  return row ? Array.from(row.cells) : [];
}

function eligible(table) {
  if (table.hasAttribute(SEEN)) return false;
  if (table.closest('.ui-overlay, dialog, .modal, .auth-page, .gw, .print-area, [data-no-table-tools], form')) return false;
  if (/print|receipt|hall[-_]ticket|pdf/i.test(window.location.pathname)) return false;
  const hs = headers(table);
  if (hs.length < 4) return false;
  if (hs.some((h) => h.colSpan > 1)) return false; // grouped headers: leave alone
  if (!table.tBodies[0] || table.tBodies[0].rows.length === 0) return false;
  return true;
}

function pageHasSearch(table) {
  const scope = table.closest('.card, section, .view-section') || document;
  return !!scope.querySelector('input[type="search"], input[placeholder*="earch" i], input[placeholder*="ilter" i]');
}

function applyCols(table, id, hidden) {
  let style = document.getElementById(`ui-tbl-style-${id}`);
  if (!style) { style = document.createElement('style'); style.id = `ui-tbl-style-${id}`; document.head.appendChild(style); }
  style.textContent = hidden.map((i) => `table[${SEEN}="${id}"] tr > *:nth-child(${i + 1}) { display: none !important; }`).join('\n');
}

function applyFilter(table, q) {
  const needle = q.trim().toLowerCase();
  let shown = 0;
  Array.from(table.tBodies).forEach((tb) => Array.from(tb.rows).forEach((tr) => {
    const hit = !needle || (tr.textContent || '').toLowerCase().includes(needle);
    tr.classList.toggle('ui-row-hidden', !hit);
    if (hit) shown += 1;
  }));
  return shown;
}

function closeMenus(except) {
  document.querySelectorAll('.ui-cols-menu.open').forEach((m) => { if (m !== except) m.classList.remove('open'); });
  document.querySelectorAll('td.ui-row-actions.open').forEach((td) => { if (!except || !td.contains(except)) td.classList.remove('open'); });
}

function enhance(table) {
  seq += 1;
  const id = String(seq);
  table.setAttribute(SEEN, id);
  const hs = headers(table);
  const labels = hs.map((h, i) => (h.textContent || '').replace(/\s+/g, ' ').trim() || `Column ${i + 1}`);
  const key = `ui-cols:${window.location.pathname}:${labels.join('|').slice(0, 120)}`;
  let hidden = (store.get(key) || []).filter((i) => i < hs.length);
  if (hidden.length) applyCols(table, id, hidden);

  const bar = document.createElement('div');
  bar.className = 'ui-tbl-tools';
  bar.setAttribute('data-no-guard', '');

  let filterInput = null;
  let countEl = null;
  if (!pageHasSearch(table) && table.tBodies[0].rows.length >= 6) {
    const wrap = document.createElement('label');
    wrap.className = 'ui-tbl-filter';
    wrap.innerHTML = '<i class="fa-solid fa-filter" aria-hidden="true"></i>';
    filterInput = document.createElement('input');
    filterInput.type = 'search';
    filterInput.placeholder = 'Filter rows…';
    filterInput.setAttribute('aria-label', 'Filter rows in this table');
    wrap.appendChild(filterInput);
    bar.appendChild(wrap);
    countEl = document.createElement('span');
    countEl.className = 'ui-tbl-count';
    bar.appendChild(countEl);
    filterInput.addEventListener('input', () => {
      const n = applyFilter(table, filterInput.value);
      countEl.textContent = filterInput.value ? `${n} shown` : '';
    });
  }

  const colsWrap = document.createElement('div');
  colsWrap.className = 'ui-cols';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ui-cols-btn';
  btn.setAttribute('aria-haspopup', 'true');
  btn.innerHTML = '<i class="fa-solid fa-table-columns" aria-hidden="true"></i> Columns';
  const menu = document.createElement('div');
  menu.className = 'ui-cols-menu';
  menu.setAttribute('role', 'menu');
  labels.forEach((label, i) => {
    const isActions = /^actions?$|^$/i.test(label) && i === labels.length - 1;
    if (isActions) return;
    const row = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !hidden.includes(i);
    cb.addEventListener('change', () => {
      hidden = cb.checked ? hidden.filter((x) => x !== i) : [...hidden, i];
      if (hidden.length >= labels.length - 1) { hidden = hidden.filter((x) => x !== i); cb.checked = true; return; }
      applyCols(table, id, hidden);
      store.set(key, hidden);
      btn.classList.toggle('has-hidden', hidden.length > 0);
    });
    row.appendChild(cb);
    row.appendChild(document.createTextNode(label));
    menu.appendChild(row);
  });
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'ui-cols-reset';
  reset.textContent = 'Show all columns';
  reset.addEventListener('click', () => {
    hidden = []; applyCols(table, id, hidden); store.set(key, hidden);
    menu.querySelectorAll('input[type=checkbox]').forEach((c) => { c.checked = true; });
    btn.classList.remove('has-hidden');
  });
  menu.appendChild(reset);
  btn.classList.toggle('has-hidden', hidden.length > 0);
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = !menu.classList.contains('open');
    closeMenus();
    if (open) {
      const rect = btn.getBoundingClientRect();
      menu.classList.toggle('ui-cols-menu--up', window.innerHeight - rect.bottom < 260 && rect.top > 260);
    }
    menu.classList.toggle('open', open);
  });
  colsWrap.appendChild(btn);
  colsWrap.appendChild(menu);
  bar.appendChild(colsWrap);

  // Put the toolbar just above the table's own scroll box (or the table).
  const anchor = table.parentElement && /responsive|table-container|overflow/i.test(`${table.parentElement.className} ${table.parentElement.getAttribute('style') || ''}`)
    ? table.parentElement : table;
  if (anchor.parentElement) anchor.parentElement.insertBefore(bar, anchor);
  bar.uiTable = table;
  table.uiFilter = filterInput;

  markActions(table);
}

// Row actions: on phones, collapse a cell with 2+ buttons behind a "⋯" button.
function markActions(table) {
  Array.from(table.tBodies).forEach((tb) => Array.from(tb.rows).forEach((tr) => {
    const td = tr.cells[tr.cells.length - 1];
    if (!td || td.classList.contains('ui-row-actions')) return;
    const btns = td.querySelectorAll('button, a.btn, a[role="button"]');
    if (btns.length < 2) return;
    td.classList.add('ui-row-actions');
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'ui-row-more';
    more.setAttribute('aria-label', 'Row actions');
    more.textContent = '⋯';
    more.addEventListener('click', (e) => { e.stopPropagation(); const open = !td.classList.contains('open'); closeMenus(); td.classList.toggle('open', open); });
    td.appendChild(more);
  }));
}

function scan() {
  // Drop toolbars whose table has gone (page re-drew it).
  document.querySelectorAll('.ui-tbl-tools').forEach((b) => { if (!b.uiTable || !document.contains(b.uiTable)) b.remove(); });
  const root = document.querySelector('main') || document.body;
  root.querySelectorAll('table').forEach((t) => {
    if (t.hasAttribute(SEEN)) { markActions(t); if (t.uiFilter && t.uiFilter.value) applyFilter(t, t.uiFilter.value); return; }
    if (eligible(t)) { try { enhance(t); } catch { /* never break a page */ } }
  });
}

let started = false;
export function startTablePolish() {
  if (started || typeof window === 'undefined' || typeof MutationObserver === 'undefined') return;
  started = true;
  let timer = null;
  const run = () => { timer = null; try { scan(); } catch { /* ignore */ } };
  const obs = new MutationObserver(() => { if (!timer) timer = setTimeout(run, 300); });
  const begin = () => { run(); obs.observe(document.body, { childList: true, subtree: true }); };
  document.addEventListener('click', (e) => { if (!e.target.closest || !e.target.closest('.ui-cols, .ui-row-actions')) closeMenus(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
  else begin();
}
