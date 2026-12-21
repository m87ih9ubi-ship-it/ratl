/* رَتِّل — quran: data, list, search, reader */
import { $, $$, el, frag, t, num, ar, esc, toast, state, saveState, settings, saveSettings, bus, openSheet, closeSheet, todayKey } from './core.js';
import { ico } from './icons.js';

let DATA = null, LOADING = null;
const TAFSIR = new Map();

export function quranData() { return DATA; }
export function loadQuran() {
  if (DATA) return Promise.resolve(DATA);
  if (LOADING) return LOADING;
  LOADING = fetch('/data/quran.json', { cache: 'force-cache' })
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(j => { DATA = j; return j; })
    .catch(e => { LOADING = null; throw e; });
  return LOADING;
}

/* ---------- normalisation for search (display text is never modified) ---------- */
const HARAKAT = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
/* display text is never touched; this is only the search key */
export function norm(s) {
  return String(s)
    /* rasm conventions: وٰ is the long-a form of ا (الصلوٰة = الصلاة) */
    .replace(/\u0648\u0670/g, '\u0627')
    .replace(HARAKAT, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه')
    .replace(/ء/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
/* looser key: long vowels dropped, so ابرٰهيم / إبراهيم and الرحمن / الرحمان meet */
export function normLoose(s) {
  return norm(s).replace(/[اوىي]/g, '').replace(/\s+/g, ' ').trim();
}

export function surahList() { return DATA ? DATA.surahs : []; }
export function surah(n) { return DATA ? DATA.surahs[n - 1] : null; }
export function surahName(n) { const s = surah(n); return s ? s.name : ''; }
export function pageOf(s, a) { const su = surah(s); return su && su.pages[a - 1] ? su.pages[a - 1] : 1; }

/* ---------- search ---------- */
let INDEX = null;
function buildIndex() {
  if (INDEX) return INDEX;
  INDEX = [];
  for (const s of DATA.surahs) {
    for (let i = 0; i < s.ayahs.length; i++) {
      const n = norm(s.ayahs[i]);
      INDEX.push({ s: s.n, a: i + 1, n, l: n.length > 2 ? normLoose(s.ayahs[i]) : n });
    }
  }
  return INDEX;
}
export function searchVerses(q, limit = 60) {
  const nq = norm(q);
  if (!nq || nq.length < 2) return [];
  const idx = buildIndex();
  const exact = [], near = [];
  const loose = nq.length >= 3 ? normLoose(q) : '';
  for (const item of idx) {
    if (item.n.includes(nq)) { exact.push(item); if (exact.length >= limit) break; }
    else if (loose && item.l.includes(loose) && near.length < limit) near.push(item);
  }
  /* exact spellings win; the looser key is only a fallback (e.g. إبراهيم / ابرٰهيم) */
  return exact.length ? exact : near;
}
export function searchSurahs(q) {
  const k = String(q || '').trim().toLowerCase();
  if (!k) return surahList();
  const nk = norm(k);
  return surahList().filter(s =>
    s.name.includes(k) || norm(s.name).includes(nk) || s.en.toLowerCase().includes(k) ||
    String(s.n) === k || ar(s.n) === k || s.enTr.toLowerCase().includes(k)
  );
}

/* ---------- bookmarks ---------- */
export function isBookmarked(s, a) { return state.bookmarks.some(b => b.s === s && b.a === a); }
export function toggleBookmark(s, a) {
  const i = state.bookmarks.findIndex(b => b.s === s && b.a === a);
  if (i >= 0) { state.bookmarks.splice(i, 1); saveState(); return false; }
  state.bookmarks.push({ s, a, ts: Date.now() }); saveState(); return true;
}
export function setLastRead(s, a) {
  const page = pageOf(s, a);
  if (state.lastRead && state.lastRead.s === s && state.lastRead.a === a) return;
  state.lastRead = { s, a, page, ts: Date.now() };
  if (!state.khatma.startedAt) state.khatma = { page, startedAt: Date.now() };
  saveState();
}

/* ---------- tafsir (Muyassar) ---------- */
export async function fetchTafsir(s) {
  if (TAFSIR.has(s)) return TAFSIR.get(s);
  const r = await fetch(`https://api.alquran.cloud/v1/surah/${s}/ar.muyassar`, { cache: 'force-cache' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  const arr = j.data.ayahs.map(a => a.text);
  TAFSIR.set(s, arr);
  return arr;
}

/* ---------- views ---------- */
function ayahActions(s, a) {
  return el('div', { class: 'aacts' },
    el('button', { type: 'button', 'data-act': 'play', 'data-s': s, 'data-a': a, title: t('quran.playAyah') }, ico('play', 13), t('quran.playAyah')),
    el('button', { type: 'button', 'data-act': 'bookmark', 'data-s': s, 'data-a': a, 'aria-label': t('quran.bookmark') }, ico(isBookmarked(s, a) ? 'star' : 'starOutline', 14)),
    el('button', { type: 'button', 'data-act': 'tafsir', 'data-s': s, 'data-a': a }, t('quran.tafsir')),
    el('button', { type: 'button', 'data-act': 'copy', 'data-s': s, 'data-a': a }, t('quran.copy'))
  );
}

export function renderSurahList(main, opts = {}) {
  const wrap = el('section', { class: 'stack' });
  const head = el('div', { class: 'row between' },
    el('h1', {}, t('quran.title')),
    el('span', { class: 'pill' }, '١١٤ سورة')
  );
  const search = el('div', { class: 'searchbar' },
    el('input', { class: 'input', id: 'qSearch', type: 'search', placeholder: t('quran.searchSurah'), 'aria-label': t('quran.searchSurah'), autocomplete: 'off' })
  );
  const list = el('div', { class: 'surah-list', id: 'surahList' });
  wrap.append(head, search, list);
  main.append(wrap);

  function paint(items) {
    if (!items.length) { list.replaceChildren(el('div', { class: 'empty' }, el('span', { class: 'em' }, ico('search', 30)), el('p', {}, t('quran.noResults')))); return; }
    const f = frag(...items.map(s => el('a', { class: 'surah', href: `#/quran/${s.n}` },
      el('span', { class: 'num' }, el('b', {}, num(s.n))),
      el('span', { class: 'sname' },
        el('b', {}, s.name),
        el('small', {}, `${s.type === 'مكية' ? t('quran.meccan') : t('quran.medinan')} · ${num(s.ayahs.length)} ${t('quran.ayahs')}`)
      ),
      el('span', { class: 'en' }, s.en)
    )));
    list.replaceChildren(f);
  }
  paint(surahList());
  $('#qSearch', wrap).addEventListener('input', e => paint(searchSurahs(e.target.value)));
  if (opts.focusSearch) setTimeout(() => $('#qSearch', wrap)?.focus(), 60);
}

export function renderReader(main, s, a) {
  const su = surah(s);
  if (!su) { main.append(el('div', { class: 'empty' }, el('p', {}, t('quran.loadError')))); return; }
  a = Math.max(1, Math.min(su.ayahs.length, a || 1));

  const top = el('div', { class: 'reader-top' },
    el('a', { class: 'iconbtn', href: '#/quran', 'aria-label': t('quran.title') }, '›'),
    el('div', { class: 'rt-title' }, el('b', {}, su.name), el('small', {}, `${su.type} · ${num(su.ayahs.length)} ${t('quran.ayahs')} · ${t('quran.juz')} ${num(su.juz[a - 1] || 1)}`)),
    el('div', { class: 'fontctl' },
      el('button', { type: 'button', id: 'fDown', title: t('quran.fontDown'), 'aria-label': t('quran.fontDown') }, 'A−'),
      el('button', { type: 'button', id: 'fUp', title: t('quran.fontUp'), 'aria-label': t('quran.fontUp') }, 'A+')
    )
  );

  const body = el('div', { id: 'ayahBox' });
  if (s !== 1 && s !== 9) body.append(el('div', { class: 'basmala' }, 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ'));

  const nodes = [];
  su.ayahs.forEach((text, i) => {
    const n = i + 1;
    const node = el('div', { class: 'ayah' + (isBookmarked(s, n) ? ' bookmarked' : ''), id: `ay-${n}`, 'data-s': s, 'data-a': n },
      el('div', { class: 'atext' }, text + ' ', el('span', { class: 'anum', 'aria-label': String(n) }, ar(n))),
      ayahActions(s, n)
    );
    nodes.push(node);
    body.append(node);
  });

  const nav = el('div', { class: 'row between', style: { marginTop: '18px' } },
    s > 1 ? el('a', { class: 'btn sm', href: `#/quran/${s - 1}` }, '‹ ' + t('quran.prev')) : el('span'),
    el('a', { class: 'btn sm', href: '#/quran' }, t('quran.title')),
    s < 114 ? el('a', { class: 'btn sm', href: `#/quran/${s + 1}` }, t('quran.next') + ' ›') : el('span')
  );

  const fab = el('div', { class: 'reader-fab' },
    el('button', {
      type: 'button', id: 'readMode', title: t('quran.readingMode'), 'aria-label': t('quran.readingMode'), 'aria-pressed': 'false'
    }, ico('book', 18)),
    el('button', { type: 'button', id: 'toTop', title: t('quran.jump'), 'aria-label': t('quran.jump') }, ico('refresh', 18))
  );
  main.append(frag(top, body, nav, fab));
  $('#readMode', main).onclick = e => {
    const on = document.body.classList.toggle('reading-mode');
    e.currentTarget.setAttribute('aria-pressed', on ? 'true' : 'false');
    e.currentTarget.replaceChildren(ico(on ? 'close' : 'book', 18));
  };
  $('#toTop', main).onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });

  const applyFont = () => { body.style.setProperty('--qfs', settings.quranFont + 'px'); };
  applyFont();
  $('#fUp', main).onclick = () => { settings.quranFont = Math.min(52, settings.quranFont + 2); saveSettings(); applyFont(); };
  $('#fDown', main).onclick = () => { settings.quranFont = Math.max(18, settings.quranFont - 2); saveSettings(); applyFont(); };

  /* ayah actions */
  body.addEventListener('click', async e => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const act = btn.dataset.act, as = +btn.dataset.s, aa = +btn.dataset.a;
    if (act === 'play') { bus.emit('play-ayah', { s: as, a: aa }); }
    else if (act === 'bookmark') {
      const on = toggleBookmark(as, aa);
      btn.replaceChildren(ico(on ? 'star' : 'starOutline', 14));
      btn.closest('.ayah').classList.toggle('bookmarked', on);
      toast(on ? t('quran.bookmarked') : t('quran.bookmark'), 'ok');
    } else if (act === 'tafsir') {
      const box = btn.closest('.ayah');
      const existing = box.querySelector('.tafsir');
      if (existing) { existing.remove(); return; }
      const loading = el('div', { class: 'tafsir' }, t('quran.searching'));
      box.append(loading);
      try {
        const arr = await fetchTafsir(as);
        loading.textContent = arr[aa - 1] || t('quran.tafsirError');
      } catch { loading.textContent = t('quran.tafsirError'); toast(t('quran.tafsirError'), 'err'); }
    } else if (act === 'copy') {
      const su2 = surah(as);
      const txt = `${su2.ayahs[aa - 1]}\n[${su2.name}: ${ar(aa)}]`;
      try { await navigator.clipboard.writeText(txt); toast(t('quran.copied'), 'ok'); }
      catch { toast(t('common.error'), 'err'); }
    }
  });

  /* save position while scrolling */
  let saveT = 0;
  const onScroll = () => {
    const now = Date.now();
    if (now - saveT < 1200) return;
    saveT = now;
    const marker = window.scrollY + 140;
    let cur = 1;
    for (const n of nodes) {
      if (n.offsetTop <= marker) cur = +n.dataset.a; else break;
    }
    setLastRead(s, cur);
    bus.emit('reader-position', { s, a: cur });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  const cleanup = () => { window.removeEventListener('scroll', onScroll); bus.off('route', cleanup); };
  bus.on('route', cleanup);

  setLastRead(s, a);
  requestAnimationFrame(() => {
    const target = document.getElementById('ay-' + a);
    if (a > 1 && target) target.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
  });
}

/* highlight the ayah being played */
export function markPlaying(s, a) {
  $$('.ayah.playing').forEach(n => n.classList.remove('playing'));
  if (!s) return;
  const node = document.getElementById(`ay-${a}`);
  if (node && node.dataset.s == String(s)) {
    node.classList.add('playing');
    const r = node.getBoundingClientRect();
    if (r.top < 90 || r.bottom > window.innerHeight - 80) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

/* bookmarks sheet */
export function showBookmarks() {
  const body = el('div', { class: 'stack' });
  if (!state.bookmarks.length) body.append(el('div', { class: 'empty' }, el('span', { class: 'em' }, ico('starOutline', 30)), el('p', {}, t('quran.noResults'))));
  state.bookmarks.slice().reverse().forEach(b => {
    const su = surah(b.s);
    body.append(el('a', { class: 'res-item', href: `#/quran/${b.s}/${b.a}`, onclick: closeSheet },
      el('div', { class: 'rmeta' }, `${su ? su.name : ''} · ${t('quran.ayahs')} ${num(b.a)}`),
      el('div', { class: 'rtext' }, su ? su.ayahs[b.a - 1].slice(0, 90) + '…' : '')
    ));
  });
  openSheet(t('quran.bookmarked'), body);
}
