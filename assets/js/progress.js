/* رَتِّل — progress: daily wird, khatma, stats */
import { $, el, frag, t, num, toast, state, saveState, settings, saveSettings, todayKey, dayKeyOffset, clamp } from './core.js';
import { surahName } from './quran.js';
import { ico } from './icons.js';

const TOTAL_PAGES = 604;

export function todayPages() { return state.log[todayKey()] || 0; }
export function addPages(n) {
  const k = todayKey();
  state.log[k] = Math.max(0, (state.log[k] || 0) + n);
  saveState();
}
function streak() {
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const v = state.log[dayKeyOffset(-i)] || 0;
    if (v > 0) n++;
    else if (i > 0) break;
  }
  return n;
}
function monthTotal() {
  const now = new Date();
  let sum = 0;
  for (let d = 1; d <= now.getDate(); d++) {
    const k = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    sum += state.log[k] || 0;
  }
  return sum;
}

export function renderProgress(main) {
  const wrap = el('section', { class: 'stack' });
  wrap.append(el('div', { class: 'row between' }, el('h1', {}, t('progress.title'))));

  const target = settings.wirdTarget || 4;
  const done = todayPages();
  const pct = clamp(Math.round(done / target * 100), 0, 100);

  const wirdCard = el('div', { class: 'card' },
    el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('moon', 18)), t('progress.wird')),
    el('div', { class: 'row between' },
      el('div', {}, el('b', { dir: 'ltr', style: { display: 'inline-block', fontSize: '28px', fontFamily: 'var(--font-display)', color: 'var(--accent)' } }, `${num(done)} / ${num(target)}`), el('div', { class: 'muted small' }, t('progress.pages'))),
      el('div', { class: 'ring', style: { '--p': pct } }, el('span', {}, num(pct) + '%'))
    ),
    el('div', { class: 'progress', style: { margin: '12px 0' } }, el('i', { style: { width: pct + '%' } })),
    el('div', { class: 'row between' },
      el('div', { class: 'stepper' },
        el('button', { type: 'button', id: 'minus1', 'aria-label': t('progress.add') + ' -1' }, '−'),
        el('b', {}, t('progress.pages')),
        el('button', { type: 'button', id: 'plus1', 'aria-label': t('progress.add') + ' +1' }, '+')
      ),
      el('button', { class: 'btn sm', type: 'button', id: 'autoWird' }, t('progress.auto'))
    )
  );

  const stats = el('div', { class: 'stats' },
    stat(num(streak()), t('progress.streak')),
    stat(num(monthTotal()), t('progress.month')),
    stat(num(Object.values(state.log).reduce((a, b) => a + b, 0)), t('progress.total')),
    stat(state.lastRead ? num(state.lastRead.page || 1) : '—', t('progress.position'))
  );

  const weekCard = el('div', { class: 'card' },
    el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('chart', 18)), t('progress.week')),
    bars()
  );

  const kpage = state.lastRead ? (state.lastRead.page || 1) : 1;
  const kpct = clamp(Math.round(kpage / TOTAL_PAGES * 100), 0, 100);
  const khatmaCard = el('div', { class: 'card' },
    el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('book', 18)), t('progress.khatma')),
    el('div', { class: 'khatma' },
      el('div', { class: 'krow' }, el('span', {}, `${t('quran.page')} ${num(kpage)}`), el('span', { dir: 'ltr' }, `${num(kpct)}%`)),
      el('div', { class: 'progress' }, el('i', { style: { width: kpct + '%' } })),
      el('div', { class: 'krow' }, el('span', { class: 'muted small' }, state.lastRead ? surahName(state.lastRead.s) : t('quran.title')), el('span', { class: 'muted small', dir: 'ltr' }, `${num(kpage)} / ${num(TOTAL_PAGES)}`))
    ),
    el('div', { class: 'row', style: { marginTop: '12px' } },
      el('button', { class: 'btn sm ghost', type: 'button', id: 'newKhatma' }, t('progress.restart'))
    )
  );

  wrap.append(wirdCard, stats, weekCard, khatmaCard, el('p', { class: 'muted small center' }, t('progress.encourage')));
  main.append(wrap);

  $('#plus1', wrap).onclick = () => { addPages(1); rerender(); };
  $('#minus1', wrap).onclick = () => { addPages(-1); rerender(); };
  $('#autoWird', wrap).onclick = () => {
    if (!state.lastRead) { toast(t('quran.title'), ''); return; }
    const cur = state.lastRead.page || 1;
    const from = state.khatma.page || 1;
    const delta = cur - from;
    if (delta > 0) { addPages(delta); state.khatma.page = cur; saveState(); toast(t('progress.autoDone'), 'ok'); }
    else toast(t('progress.autoDone'), 'ok');
    rerender();
  };
  $('#newKhatma', wrap).onclick = () => {
    state.khatma = { page: state.lastRead ? (state.lastRead.page || 1) : 1, startedAt: Date.now() };
    saveState(); toast(t('progress.restart'), 'ok'); rerender();
  };
}

function stat(v, label) { return el('div', { class: 'stat' }, el('b', {}, v), el('small', {}, label)); }

function bars() {
  const days = [];
  for (let i = 6; i >= 0; i--) days.push({ k: dayKeyOffset(-i), v: state.log[dayKeyOffset(-i)] || 0, today: i === 0 });
  const max = Math.max(4, ...days.map(d => d.v));
  const names = settings.lang === 'en' ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'] : ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
  return el('div', { class: 'bars' }, ...days.map((d, i) => {
    const dt = new Date(); dt.setDate(dt.getDate() - (6 - i));
    const label = names[dt.getDay()];
    return el('div', { class: 'bar' + (d.today ? ' today' : '') },
      el('i', { style: { height: Math.max(4, Math.round(d.v / max * 88)) + '%' }, title: `${num(d.v)} ${t('progress.pages')}` }),
      el('span', {}, label)
    );
  }));
}

let rerenderFn = null;
export function bindProgressRerender(fn) { rerenderFn = fn; }
function rerender() { if (rerenderFn) rerenderFn(); }
