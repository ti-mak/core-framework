// Frameworks library: lists the frameworks saved in Supabase and opens each one in the
// Core Framework editor (iframe, the editor's own "embed" mode). The editor's Save sends the
// project here ("cf-push"); we store it and answer "cf-push-response".

const API = '/rest/v1/frameworks';
const EDITOR_URL = '/editor/';
const $ = (s, el = document) => el.querySelector(s);

const state = { items: [], loaded: false, q: '', sort: localStorage.getItem('cf-library-sort') || 'updated', current: null };

// ---------- API (Supabase / PostgREST) ----------
async function api(path = '', { method = 'GET', body, prefer } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;
  let r;
  try {
    r = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new Error('Can’t reach the database. Check that the Docker containers are running.');
  }
  if (!r.ok) {
    let msg = `The database answered ${r.status}.`;
    try {
      const e = await r.json();
      if (e?.message) msg = e.message;
    } catch {}
    throw new Error(msg);
  }
  return r.status === 204 ? null : r.json();
}
const LIST_FIELDS = 'id,name,colors,created_at,updated_at';
const listFrameworks = () => api(`?select=${LIST_FIELDS}&order=updated_at.desc`);
const getFramework = (id) => api(`?id=eq.${encodeURIComponent(id)}&select=*`).then((rows) => rows[0] ?? null);
const createFramework = (row) => api(`?select=${LIST_FIELDS}`, { method: 'POST', body: row, prefer: 'return=representation' }).then((r) => r[0]);
const updateFramework = (id, patch) =>
  api(`?id=eq.${encodeURIComponent(id)}&select=${LIST_FIELDS}`, { method: 'PATCH', body: patch, prefer: 'return=representation' }).then((r) => r[0]);
const deleteFramework = (id) => api(`?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });

// A few colours from the project, shown as a small swatch in the list.
function pickColors(preset) {
  const out = [];
  const isColor = (v) => typeof v === 'string' && /^(#[0-9a-f]{3,8}|(rgb|hsl|oklch|oklab)a?\([^)]*\))$/i.test(v.trim());
  const walk = (v) => {
    if (out.length >= 4 || v == null) return;
    if (isColor(v)) {
      const c = v.trim().toLowerCase();
      if (!out.includes(c)) out.push(c);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (typeof v === 'object') Object.values(v).forEach(walk);
  };
  // The base colour of each named colour first (Brand: primary, secondary…), not its shades.
  for (const g of preset?.modulesData?.COLOR_SYSTEM?.groups ?? []) for (const c of g?.colors ?? []) walk(c?.value);
  walk(preset?.modulesData?.COLOR_SYSTEM);
  return out;
}

// ---------- helpers ----------
const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
function ago(iso) {
  const s = (new Date(iso).getTime() - Date.now()) / 1000;
  const steps = [[60, 'second'], [60, 'minute'], [24, 'hour'], [7, 'day'], [4.35, 'week'], [12, 'month'], [Infinity, 'year']];
  let v = s;
  for (const [n, unit] of steps) {
    if (Math.abs(v) < n) return Math.abs(v) < 45 && unit === 'second' ? 'just now' : rtf.format(Math.round(v), unit);
    v /= n;
  }
  return '';
}
const fullDate = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const icon = {
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>',
  open: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  rename: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3"/></svg>',
  sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
};

function toast(message, { error = false, action, onAction } = {}) {
  const el = document.createElement('div');
  el.className = 'toast' + (error ? ' error' : '');
  const text = document.createElement('span');
  text.textContent = message;
  el.append(text);
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = action;
    b.addEventListener('click', () => {
      el.remove();
      onAction();
    });
    el.append(b);
  }
  $('#toasts').append(el);
  setTimeout(() => el.remove(), action ? 7000 : 3500);
}

// ---------- theme (shared with the editor) ----------
function currentTheme() {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}
function paintThemeButton() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  const b = $('#theme-toggle');
  b.innerHTML = next === 'light' ? icon.sun : icon.moon;
  b.setAttribute('aria-label', `Switch to ${next} mode`);
  b.title = `Switch to ${next} mode`;
  $('meta[name="theme-color"]').content = currentTheme() === 'dark' ? '#1b1e26' : '#ffffff';
}
$('#theme-toggle').addEventListener('click', () => {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('themeMode', JSON.stringify(next));
  paintThemeButton();
});
window.addEventListener('storage', (e) => {
  // The editor's Preferences can change the theme too.
  if (e.key !== 'themeMode') return;
  try {
    document.documentElement.dataset.theme = JSON.parse(e.newValue) === 'light' ? 'light' : 'dark';
  } catch {}
  paintThemeButton();
});

// ---------- library ----------
function sorted(items) {
  const list = [...items];
  if (state.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }));
  else if (state.sort === 'created') list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  else list.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return list;
}

function renderLibrary() {
  const list = $('#list');
  const n = state.items.length;
  $('#tools').hidden = n === 0;
  $('#empty').hidden = !state.loaded || n > 0;
  $('#summary').textContent = !state.loaded ? 'Loading…' : n === 0 ? 'Saved in your Supabase database' : `${n} ${n === 1 ? 'framework' : 'frameworks'} · saved in your Supabase database`;

  const q = state.q.trim().toLowerCase();
  const shown = sorted(state.items).filter((f) => !q || f.name.toLowerCase().includes(q));
  const noRes = $('#no-results');
  noRes.hidden = !(n > 0 && shown.length === 0);
  $('span', noRes).textContent = state.q.trim();

  list.replaceChildren(
    ...shown.map((f) => {
      const li = document.createElement('li');
      li.className = 'item';
      li.dataset.id = f.id;
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 4; i++) {
        const c = document.createElement('i');
        if (f.colors?.[i]) c.style.background = f.colors[i];
        sw.append(c);
      }
      const name = document.createElement('div');
      name.className = 'item-name';
      const a = document.createElement('a');
      a.href = `#/f/${f.id}`;
      a.textContent = f.name;
      name.append(a);
      if (!f.colors?.length) {
        const meta = document.createElement('div');
        meta.className = 'item-meta';
        meta.textContent = 'Not set up yet';
        name.append(meta);
      }
      const when = document.createElement('time');
      when.className = 'item-when';
      when.dateTime = f.updated_at;
      when.title = `Last edited ${fullDate(f.updated_at)}`;
      when.textContent = `Edited ${ago(f.updated_at)}`;
      const actions = document.createElement('div');
      actions.className = 'item-actions';
      const menuId = `menu-${f.id}`;
      actions.innerHTML = `
        <button type="button" class="icon-btn" popovertarget="${menuId}" aria-label="More actions for ${escapeAttr(f.name)}" title="More actions">${icon.more}</button>
        <div class="menu" id="${menuId}" popover role="menu">
          <button type="button" role="menuitem" data-action="open">${icon.open}Open</button>
          <button type="button" role="menuitem" data-action="rename">${icon.rename}Rename</button>
          <button type="button" role="menuitem" data-action="duplicate">${icon.copy}Duplicate</button>
          <button type="button" role="menuitem" class="danger" data-action="delete">${icon.trash}Delete</button>
        </div>`;
      li.append(sw, name, when, actions);
      return li;
    }),
  );
}
const escapeAttr = (s) => s.replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[c]);

function showSkeleton() {
  $('#list').innerHTML = '<li class="item skeleton" aria-hidden="true"></li>'.repeat(3);
}

async function loadLibrary() {
  $('#error').hidden = true;
  if (!state.loaded) showSkeleton();
  try {
    state.items = await listFrameworks();
    state.loaded = true;
    renderLibrary();
  } catch (e) {
    $('#list').replaceChildren();
    const err = $('#error');
    err.innerHTML = '';
    err.append(e.message);
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn btn-ghost';
    retry.textContent = 'Try again';
    retry.addEventListener('click', loadLibrary);
    err.append(retry);
    err.hidden = false;
    $('#summary').textContent = '';
  }
}

// Place each popover menu under its button (no anchor positioning needed).
document.addEventListener(
  'toggle',
  (e) => {
    const menu = e.target;
    if (!menu.classList?.contains('menu') || e.newState !== 'open') return;
    const btn = document.querySelector(`[popovertarget="${menu.id}"]`);
    const r = btn.getBoundingClientRect();
    const w = menu.offsetWidth;
    const h = menu.offsetHeight;
    const top = r.bottom + 4 + h > innerHeight ? r.top - h - 4 : r.bottom + 4;
    menu.style.top = `${Math.max(8, top)}px`;
    menu.style.left = `${Math.max(8, Math.min(r.right - w, innerWidth - w - 8))}px`;
    menu.querySelector('button')?.focus();
  },
  true,
);
document.addEventListener('keydown', (e) => {
  const menu = e.target.closest?.('.menu');
  if (!menu || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault();
  const items = [...menu.querySelectorAll('button')];
  const i = items.indexOf(document.activeElement);
  items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
});

$('#search').addEventListener('input', (e) => {
  state.q = e.target.value;
  renderLibrary();
});
$('#sort').value = state.sort;
$('#sort').addEventListener('change', (e) => {
  state.sort = e.target.value;
  localStorage.setItem('cf-library-sort', state.sort);
  renderLibrary();
});

// ---------- dialogs ----------
function askName({ title, submit, value = '' }) {
  const dlg = $('#name-dialog');
  const input = $('#name-input');
  $('#name-title').textContent = title;
  $('#name-submit').textContent = submit;
  $('#name-error').hidden = true;
  input.value = value;
  dlg.showModal();
  input.select();
  return new Promise((resolve) => {
    const form = $('#name-form');
    const onSubmit = (e) => {
      const name = input.value.trim();
      if (!name) {
        e.preventDefault();
        $('#name-error').textContent = 'Give it a name.';
        $('#name-error').hidden = false;
        input.focus();
        return;
      }
      done(name);
    };
    const onClose = () => done(null);
    function done(v) {
      form.removeEventListener('submit', onSubmit);
      dlg.removeEventListener('close', onClose);
      if (dlg.open) dlg.close();
      resolve(v);
    }
    form.addEventListener('submit', onSubmit);
    dlg.addEventListener('close', onClose);
  });
}
function confirmDelete(name) {
  const dlg = $('#delete-dialog');
  $('#delete-name').textContent = name;
  dlg.returnValue = '';
  dlg.showModal();
  $('[data-close]', dlg).focus();
  return new Promise((resolve) => {
    dlg.addEventListener('close', () => resolve(dlg.returnValue === 'confirm'), { once: true });
    $('#delete-form').onsubmit = () => (dlg.returnValue = 'confirm');
  });
}
for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => b.closest('dialog').close());
for (const d of document.querySelectorAll('dialog'))
  d.addEventListener('click', (e) => {
    if (e.target === d) d.close(); // backdrop click
  });

// ---------- actions ----------
function uniqueName(base) {
  const names = new Set(state.items.map((f) => f.name.toLowerCase()));
  if (!names.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) if (!names.has(`${base} ${i}`.toLowerCase())) return `${base} ${i}`;
}

async function newFramework() {
  const name = await askName({ title: 'New framework', submit: 'Create', value: uniqueName('Untitled framework') });
  if (!name) return;
  try {
    const row = await createFramework({ name });
    state.items.push(row);
    location.hash = `#/f/${row.id}`;
  } catch (e) {
    toast(`Couldn’t create it: ${e.message}`, { error: true });
  }
}

async function renameFramework(id) {
  const f = state.items.find((x) => x.id === id) ?? (state.current?.id === id ? state.current : null);
  if (!f) return;
  const name = await askName({ title: 'Rename framework', submit: 'Rename', value: f.name });
  if (!name || name === f.name) return;
  try {
    const row = await updateFramework(id, { name });
    Object.assign(f, row);
    if (state.current?.id === id) {
      state.current.name = row.name;
      $('#editor-name').textContent = row.name;
      document.title = `${row.name} · Core Framework`;
    }
    const inList = state.items.find((x) => x.id === id);
    if (inList) Object.assign(inList, row);
    renderLibrary();
    toast('Renamed');
  } catch (e) {
    toast(`Couldn’t rename it: ${e.message}`, { error: true });
  }
}

async function duplicateFramework(id) {
  const f = state.items.find((x) => x.id === id);
  if (!f) return;
  const name = await askName({ title: 'Duplicate framework', submit: 'Duplicate', value: uniqueName(`${f.name} copy`) });
  if (!name) return;
  try {
    const full = await getFramework(id);
    const preset = full?.preset ? { ...full.preset, name } : null;
    const row = await createFramework({ name, preset, colors: full?.colors ?? [] });
    state.items.push(row);
    renderLibrary();
    toast(`Created “${row.name}”`, { action: 'Open', onAction: () => (location.hash = `#/f/${row.id}`) });
  } catch (e) {
    toast(`Couldn’t duplicate it: ${e.message}`, { error: true });
  }
}

async function removeFramework(id) {
  const f = state.items.find((x) => x.id === id);
  if (!f || !(await confirmDelete(f.name))) return;
  try {
    await deleteFramework(id);
    state.items = state.items.filter((x) => x.id !== id);
    renderLibrary();
    toast(`Deleted “${f.name}”`);
  } catch (e) {
    toast(`Couldn’t delete it: ${e.message}`, { error: true });
  }
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;
  const id = el.closest('.item')?.dataset.id;
  el.closest('.menu')?.hidePopover();
  if (action === 'new') newFramework();
  else if (action === 'open') location.hash = `#/f/${id}`;
  else if (action === 'rename') renameFramework(id);
  else if (action === 'duplicate') duplicateFramework(id);
  else if (action === 'delete') removeFramework(id);
  else if (action === 'rename-current') renameFramework(state.current?.id);
});

// ---------- editor ----------
const frame = $('#editor-frame');
let saveTicker;
// The editor leaves its page background to the host (its onboarding card floats on it), so give it ours.
frame.addEventListener('load', () => {
  try {
    const doc = frame.contentDocument;
    if (doc?.documentElement) doc.documentElement.style.background = getComputedStyle(document.body).backgroundColor;
    if (doc?.body) doc.body.style.background = 'transparent';
  } catch {}
});

function setSaveState(text, error = false) {
  const el = $('#save-state');
  el.textContent = text;
  el.classList.toggle('error', error);
}
function showSaved(iso) {
  clearInterval(saveTicker);
  const paint = () => setSaveState(`Saved ${ago(iso)}`);
  paint();
  saveTicker = setInterval(paint, 30000);
}

async function openEditor(id) {
  $('#library-view').hidden = true;
  $('#editor-view').hidden = false;
  $('#editor-name').textContent = '';
  setSaveState('Opening…');
  let row;
  try {
    row = await getFramework(id);
  } catch (e) {
    setSaveState(e.message, true);
    return;
  }
  if (!row) {
    toast('That framework no longer exists.', { error: true });
    location.hash = '#/';
    return;
  }
  state.current = row;
  $('#editor-name').textContent = row.name;
  document.title = `${row.name} · Core Framework`;
  if (row.preset) showSaved(row.updated_at);
  else setSaveState('Not saved yet');
  frame.src = `${EDITOR_URL}?f=${encodeURIComponent(id)}`;
  frame.focus();
}

function closeEditor() {
  clearInterval(saveTicker);
  state.current = null;
  frame.src = 'about:blank';
  $('#editor-view').hidden = true;
  $('#library-view').hidden = false;
  document.title = 'Frameworks · Core Framework';
}

function reply(msg) {
  frame.contentWindow?.postMessage(msg, location.origin);
}

window.addEventListener('message', async (e) => {
  if (e.origin !== location.origin || e.source !== frame.contentWindow || !state.current) return;
  const { type } = e.data ?? {};
  const current = state.current;

  if (type === 'cf-ready') {
    if (current.preset) reply({ type: 'cf-embed-load-preset', preset: JSON.stringify({ ...current.preset, name: current.name }) });
    else reply({ type: 'cf-embed-load-preset-default', name: current.name });
  } else if (type === 'cf-push') {
    const { cssObjects, ...preset } = e.data.payload ?? {};
    setSaveState('Saving…');
    try {
      const row = await updateFramework(current.id, { preset, colors: pickColors(preset) });
      if (state.current?.id === current.id) {
        state.current.preset = preset;
        showSaved(row.updated_at);
      }
      const inList = state.items.find((x) => x.id === current.id);
      if (inList) Object.assign(inList, row);
      reply({ type: 'cf-push-response', success: true });
    } catch (err) {
      setSaveState('Not saved', true);
      toast(`Couldn’t save: ${err.message}`, { error: true });
      reply({ type: 'cf-push-response', success: false });
    }
  } else if (type === 'cf-copy-to-clipboard') {
    navigator.clipboard?.writeText(String(e.data.text ?? '')).catch(() => toast('Couldn’t copy to the clipboard.', { error: true }));
  } else if (type === 'cf-read-clipboard') {
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {}
    reply({ type: 'cf-read-clipboard', text });
  }
});

// ---------- routing ----------
function route() {
  const m = /^#\/f\/([0-9a-f-]{36})$/i.exec(location.hash);
  if (m) {
    if (state.current?.id !== m[1]) openEditor(m[1]);
    return;
  }
  if (!$('#editor-view').hidden) closeEditor();
  loadLibrary();
}
window.addEventListener('hashchange', route);
paintThemeButton();
route();
