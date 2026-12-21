/* رَتِّل — content sections: hadith, duas, daily picks */
import { $, el, frag, t, num, toast, openSheet, closeSheet, settings } from './core.js';
import { ico } from './icons.js';
import { quranData, loadQuran } from './quran.js';

let HADITH = null, DUAS = null, QLOADING = null;

export async function loadHadith() {
  if (HADITH) return HADITH;
  const r = await fetch('/data/hadith.json', { cache: 'force-cache' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  HADITH = await r.json();
  return HADITH;
}
export async function loadDuas() {
  if (DUAS) return DUAS;
  const r = await fetch('/data/duas.json', { cache: 'force-cache' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  DUAS = await r.json();
  return DUAS;
}

export function dayIndex(len) {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const doy = Math.floor((now - start) / 86400000);
  return ((doy % len) + len) % len;
}

/* a real verse chosen by the day of the year, never edited */
export async function dailyAyah() {
  try { await loadQuran(); } catch { return null; }
  const d = quranData();
  if (!d) return null;
  const flat = [];
  for (const s of d.surahs) for (let i = 0; i < s.ayahs.length; i++) flat.push({ s: s.n, a: i + 1, text: s.ayahs[i], name: s.name });
  const item = flat[(dayIndex(flat.length) * 7919) % flat.length];
  return item;
}
export async function dailyHadith() {
  try { const d = await loadHadith(); return d.items[dayIndex(d.items.length)]; } catch { return null; }
}

function clean(s) { let x = String(s).trim(); if (x.startsWith('((') && x.endsWith('))')) x = x.slice(2, -2).trim(); return x; }

export async function renderHadith(main) {
  const wrap = el('section', { class: 'stack' });
  wrap.append(el('div', { class: 'row between' }, el('h1', {}, t('hadith.title'))));
  main.append(wrap);
  let data;
  try { data = await loadHadith(); }
  catch { wrap.append(el('div', { class: 'empty' }, el('p', {}, t('common.offline')))); return; }
  const today = data.items[dayIndex(data.items.length)];
  wrap.append(el('div', { class: 'card' },
    el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('star', 18)), t('home.dailyHadith')),
    el('p', { class: 'hadith-text' }, today.t),
    el('div', { class: 'pill accent', style: { marginTop: '10px' } }, `${today.book} · ${num(today.n)}`)
  ));
  wrap.append(el('div', { class: 'section-head' }, el('h2', {}, t('hadith.all'))));
  wrap.append(el('div', { class: 'stack', style: { gap: '8px' } }, ...data.items.map((h, i) => el('div', { class: 'card tight' },
    el('p', { class: 'hadith-text small' }, h.t),
    el('div', { class: 'row between', style: { marginTop: '8px' } },
      el('span', { class: 'muted small' }, `${h.book} · ${num(h.n)}`),
      el('button', { class: 'btn sm ghost', type: 'button', onclick: () => navigator.clipboard?.writeText(`${h.t}\n[${h.book} — ${h.n}]`).then(() => toast(t('quran.copied'), 'ok')) }, t('quran.copy'))
    )
  ))));
  wrap.append(el('p', { class: 'muted small center' }, t('hadith.source')));
}

export async function renderDuas(main) {
  const wrap = el('section', { class: 'stack' });
  wrap.append(el('div', { class: 'row between' }, el('h1', {}, t('duas.title'))));
  main.append(wrap);
  let data;
  try { data = await loadDuas(); }
  catch { wrap.append(el('div', { class: 'empty' }, el('p', {}, t('common.offline')))); return; }
  let cat = data.cats[0].id;
  const chips = el('div', { class: 'chips' });
  const body = el('div', { class: 'stack', style: { gap: '10px' } });
  const paint = () => {
    chips.replaceChildren(...data.cats.map(c => el('button', { class: 'chip' + (c.id === cat ? ' on' : ''), type: 'button', 'data-c': c.id }, c.title)));
    const c = data.cats.find(x => x.id === cat);
    body.replaceChildren(...c.items.map(it => el('div', { class: 'card' },
      el('p', { class: 'hadith-text' }, clean(it.t)),
      it.r > 1 ? el('div', { class: 'pill', style: { marginTop: '8px' } }, `${t('adhkar.remaining')} ${num(it.r)}`) : el('span')
    )));
  };
  chips.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; cat = b.dataset.c; paint(); });
  wrap.append(chips, body, el('p', { class: 'muted small center' }, t('duas.source')));
  paint();
}
