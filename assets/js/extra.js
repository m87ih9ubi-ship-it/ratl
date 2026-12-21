/* رَتِّل — extra sections: names of Allah, hijri calendar, ramadan, good deeds */
import { $, el, frag, t, num, toast, openSheet, closeSheet, state, saveState, settings, store, todayKey, ar } from './core.js';
import { ico } from './icons.js';
import { getCoords } from './prayer.js';

const HOST = 'https://api.aladhan.com/v1';
let NAMES = null;

export async function loadNames() {
  if (NAMES) return NAMES;
  const r = await fetch('/data/names.json', { cache: 'force-cache' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  NAMES = await r.json();
  return NAMES;
}

export async function renderNames(main) {
  const wrap = el('section', { class: 'stack' });
  wrap.append(el('div', { class: 'row between' }, el('h1', {}, t('names.title'))));
  main.append(wrap);
  let data;
  try { data = await loadNames(); }
  catch { wrap.append(el('div', { class: 'empty' }, el('p', {}, t('common.offline')))); return; }

  const search = el('input', { class: 'input', type: 'search', placeholder: t('names.search'), 'aria-label': t('names.search') });
  const grid = el('div', { class: 'names-grid' });
  wrap.append(search, grid, el('p', { class: 'muted small center' }, t('names.source')));

  const paint = q => {
    const k = String(q || '').trim();
    const items = data.items.filter(x => !k || x.n.includes(k) || x.m.includes(k));
    grid.replaceChildren(...items.map((x, i) => el('button', {
      class: 'name-card', type: 'button', onclick: () => openName(x)
    }, el('b', {}, x.n), el('small', {}, x.m.slice(0, 42) + (x.m.length > 42 ? '…' : '')))));
  };
  search.addEventListener('input', e => paint(e.target.value));
  paint('');
}

function openName(x) {
  openSheet(x.n, frag(
    el('p', { class: 'hadith-text', style: { fontSize: '22px' } }, x.m),
    el('p', { class: 'muted small' }, t('names.source')),
    el('button', { class: 'opt', type: 'button', onclick: closeSheet }, t('common.close'))
  ));
}

/* ---------- hijri calendar & occasions ---------- */
const OCCASIONS = [
  { d: 1, m: 1, key: 'hijri.newyear' },
  { d: 10, m: 1, key: 'hijri.ashura' },
  { d: 12, m: 3, key: 'hijri.mawlid' },
  { d: 27, m: 7, key: 'hijri.isra' },
  { d: 15, m: 8, key: 'hijri.shaban' },
  { d: 1, m: 9, key: 'hijri.ramadan' },
  { d: 27, m: 9, key: 'hijri.qadr' },
  { d: 1, m: 10, key: 'hijri.fitr' },
  { d: 9, m: 12, key: 'hijri.arafah' },
  { d: 10, m: 12, key: 'hijri.adha' }
];

async function hToG(d, m, y) {
  const key = `h2g:${d}-${m}-${y}`;
  const hit = store.get(key, null);
  if (hit) return hit;
  const r = await fetch(`${HOST}/hToG/${String(d).padStart(2, '0')}-${String(m).padStart(2, '0')}-${y}`);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  const g = j.data.gregorian;
  const out = { iso: `${g.year}-${String(g.month.number).padStart(2, '0')}-${String(g.day).padStart(2, '0')}`, day: +g.day, month: +g.month.number, year: +g.year };
  store.set(key, out);
  return out;
}
async function currentHijriYear() {
  const d = new Date();
  const r = await fetch(`${HOST}/gToH/${d.getDate()}-${d.getMonth() + 1}-${d.getFullYear()}`);
  const j = await r.json();
  return +j.data.hijri.year;
}

export async function renderCalendar(main) {
  const wrap = el('section', { class: 'stack' });
  wrap.append(el('div', { class: 'row between' }, el('h1', {}, t('calendar.title'))));
  const todayCard = el('div', { class: 'card' }, el('p', { class: 'muted small' }, t('home.loading')));
  wrap.append(todayCard);
  const listCard = el('div', { class: 'card stack' }, el('p', { class: 'muted small' }, t('home.loading')));
  wrap.append(el('div', { class: 'section-head' }, el('h2', {}, t('calendar.occasions'))), listCard);
  main.append(wrap);

  try {
    const now = new Date();
    const g2h = await fetch(`${HOST}/gToH/${now.getDate()}-${now.getMonth() + 1}-${now.getFullYear()}`).then(r => r.json());
    const h = g2h.data.hijri;
    const greg = now.toLocaleDateString(settings.lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    todayCard.replaceChildren(
      el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('clock', 18)), t('home.hijri')),
      el('p', { class: 'big-date' }, `${num(h.day)} ${h.month.ar} ${num(h.year)} هـ`),
      el('p', { class: 'muted small' }, greg)
    );

    const hyear = +h.year;
    const rows = [];
    for (const o of OCCASIONS) {
      let g = await hToG(o.d, o.m, hyear);
      if (new Date(g.iso + 'T00:00:00') < new Date(todayKey() + 'T00:00:00')) g = await hToG(o.d, o.m, hyear + 1);
      rows.push({ ...o, g });
    }
    rows.sort((a, b) => a.g.iso.localeCompare(b.g.iso));
    listCard.replaceChildren(...rows.map(o => el('div', { class: 'occ-row' },
      el('span', { class: 'occ-name' }, t(o.key)),
      el('span', { class: 'occ-date' }, new Date(o.g.iso + 'T00:00:00').toLocaleDateString(settings.lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }))
    )), el('p', { class: 'muted small' }, t('calendar.note')));
  } catch (e) {
    listCard.replaceChildren(el('p', { class: 'muted small' }, t('common.offline')));
  }
}

/* ---------- ramadan timetable ---------- */
export async function renderRamadan(main) {
  const wrap = el('section', { class: 'stack' });
  wrap.append(el('div', { class: 'row between' }, el('h1', {}, t('ramadan.title'))));
  const card = el('div', { class: 'card' }, el('p', { class: 'muted small' }, t('home.loading')));
  wrap.append(card);
  main.append(wrap);

  try {
    const loc = state.loc || await getCoords();
    const hy = await currentHijriYear();
    let hyear = hy;
    let start = await hToG(1, 9, hy);
    if (new Date(start.iso + 'T00:00:00') < new Date(todayKey() + 'T00:00:00')) { hyear = hy + 1; start = await hToG(1, 9, hyear); }
    const months = new Set([start.month]);
    const r = await fetch(`${HOST}/calendar/${start.year}/${start.month}?latitude=${loc.lat}&longitude=${loc.lng}&method=${settings.method}`);
    const j = await r.json();
    let days = j.data.filter(d => d.date.hijri.month.number === 9);
    if (days.length < 29) {
      const r2 = await fetch(`${HOST}/calendar/${start.month === 12 ? start.year + 1 : start.year}/${start.month === 12 ? 1 : start.month + 1}?latitude=${loc.lat}&longitude=${loc.lng}&method=${settings.method}`);
      const j2 = await r2.json();
      days = days.concat(j2.data.filter(d => d.date.hijri.month.number === 9));
    }
    const head = el('div', { class: 'ims-row ims-head' },
      el('span', {}, 'يوم'), el('span', {}, 'الإمساك'), el('span', {}, 'الفجر'),
      el('span', {}, 'الشروق'), el('span', {}, 'الظهر'), el('span', {}, 'العصر'), el('span', {}, 'المغرب'), el('span', {}, 'العشاء'));
    const rows = days.map(d => {
      const tm = d.timings;
      const short = v => String(tm[v]).split(' ')[0];
      return el('div', { class: 'ims-row', title: `${num(d.date.gregorian.day)}/${num(d.date.gregorian.month.number)}` },
        el('span', {}, num(d.date.hijri.day)),
        ...['Imsak', 'Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map(k => el('span', {}, short(k)))
      );
    });
    card.replaceChildren(
      el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('moon', 18)), `رمضان ${num(hyear)} هـ`),
      el('p', { class: 'muted small' }, t('ramadan.note')),
      days.length ? el('p', { class: 'muted small' }, `من ${num(days[0].date.hijri.day)} رمضان (${num(days[0].date.gregorian.day)}/${num(days[0].date.gregorian.month.number)}) إلى ${num(days[days.length-1].date.hijri.day)} رمضان (${num(days[days.length-1].date.gregorian.day)}/${num(days[days.length-1].date.gregorian.month.number)})`) : el('span'),
      el('div', { class: 'ims-scroll' }, el('div', { class: 'ims' }, head, ...rows))
    );
  } catch (e) {
    card.replaceChildren(el('p', { class: 'muted small' }, t('common.offline')));
  }
}

/* ---------- istighfar & good deeds ---------- */
const DEEDS = ['deed.sadaqah', 'deed.parents', 'deed.kind', 'deed.help', 'deed.smile', 'deed.dua', 'deed.forgive', 'deed.neighbor'];

export function renderDeeds(main) {
  const wrap = el('section', { class: 'stack' });
  wrap.append(el('div', { class: 'row between' }, el('h1', {}, t('deeds.title'))));
  main.append(wrap);

  const key = 'istighfar:' + todayKey();
  let count = state.adhkar[todayKey()]?.[key] || 0;
  const target = 100;
  const numEl = el('b', { dir: 'ltr' }, `${num(count)} / ${num(target)}`);
  const btn = el('button', { class: 'tbtn', type: 'button', 'aria-label': 'استغفار' },
    el('span', { class: 'phrase' }, 'أَسْتَغْفِرُ اللَّهَ'), numEl, el('small', {}, t('adhkar.remaining')));
  btn.onclick = () => {
    const box = state.adhkar[todayKey()] || (state.adhkar[todayKey()] = {});
    box[key] = (box[key] || 0) + 1;
    count = box[key];
    saveState();
    navigator.vibrate?.(12);
    numEl.textContent = `${num(Math.min(count, target))} / ${num(target)}`;
    if (count === target) toast(t('adhkar.done'), 'ok');
  };
  wrap.append(el('div', { class: 'card' },
    el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('beads', 18)), t('deeds.istighfar')),
    el('div', { class: 'tasbih' }, btn)
  ));

  const dkey = 'deeds:' + todayKey();
  const done = state.adhkar[todayKey()]?.[dkey] || {};
  const card = el('div', { class: 'card' },
    el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('star', 18)), t('deeds.daily')),
    el('div', { class: 'stack', style: { gap: '4px' } }, ...DEEDS.map(k => {
      const on = !!done[k];
      const row = el('button', { class: 'deed' + (on ? ' on' : ''), type: 'button' },
        el('span', { class: 'box' }, on ? '✓' : ''), el('span', {}, t(k)));
      row.onclick = () => {
        const box = state.adhkar[todayKey()] || (state.adhkar[todayKey()] = {});
        box[dkey] = box[dkey] || {};
        box[dkey][k] = !box[dkey][k];
        saveState();
        row.classList.toggle('on', !!box[dkey][k]);
        row.querySelector('.box').textContent = box[dkey][k] ? '✓' : '';
      };
      return row;
    })),
    el('p', { class: 'muted small', style: { marginTop: '10px' } }, t('deeds.note'))
  );
  wrap.append(card, el('p', { class: 'muted small center' }, t('deeds.encourage')));
}
