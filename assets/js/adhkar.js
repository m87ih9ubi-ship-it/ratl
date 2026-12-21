/* رَتِّل — adhkar + tasbih */
import { $, el, frag, t, num, toast, state, saveState, todayKey, openSheet, closeSheet, clamp } from './core.js';
import { ico } from './icons.js';

let DATA = null;
const CAT_META = {
  morning: { em: 'sun', key: 'adhkar.morning' },
  prayer: { em: 'mosque', key: 'adhkar.prayer' },
  sleep: { em: 'moon', key: 'adhkar.sleep' },
  wake: { em: 'sun', key: 'adhkar.wake' },
  m69: { em: 'beads', key: 'adhkar.food' },
  m70: { em: 'beads', key: 'adhkar.afterFood' },
  m96: { em: 'compass', key: 'adhkar.travel' },
  m13: { em: 'mosque', key: 'adhkar.mosqueIn' },
  m14: { em: 'mosque', key: 'adhkar.mosqueOut' },
  m9: { em: 'beads', key: 'adhkar.wudu' },
  m77: { em: 'beads', key: 'adhkar.sneeze' }
};
const TASBIH = [
  { ar: 'سُبْحَانَ اللَّهِ', n: 33 },
  { ar: 'الْحَمْدُ لِلَّهِ', n: 33 },
  { ar: 'اللَّهُ أَكْبَرُ', n: 34 },
  { ar: 'لَا إِلَهَ إِلَّا اللَّهُ', n: 100 },
  { ar: 'أَسْتَغْفِرُ اللَّهَ', n: 100 }
];

export async function loadAdhkar() {
  if (DATA) return DATA;
  const r = await fetch('/data/adhkar.json', { cache: 'force-cache' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  DATA = await r.json();
  return DATA;
}

function cleanText(s) {
  /* Hisn al-Muslim wraps each item in (( )); show the wording without the wrapper */
  let x = String(s).trim();
  if (x.startsWith('((') && x.endsWith('))')) x = x.slice(2, -2).trim();
  return x;
}
function today() {
  const k = todayKey();
  if (!state.adhkar[k]) state.adhkar[k] = {};
  return state.adhkar[k];
}

export async function renderAdhkar(main, cat = 'morning') {
  const wrap = el('section', { class: 'stack' });
  const head = el('div', { class: 'row between' }, el('h1', {}, t('adhkar.title')));
  wrap.append(head);
  main.append(wrap);

  let data;
  try { data = await loadAdhkar(); }
  catch { wrap.append(el('div', { class: 'empty' }, el('span', { class: 'em' }, ico('beads', 32)), el('p', {}, t('common.offline')))); return; }

  const cats = data.cats.filter(c => CAT_META[c.id]);
  const chips = el('div', { class: 'chips', id: 'adhChips' });
  const body = el('div', { id: 'adhBody' });
  wrap.append(chips, body);

  function paintChips() {
    chips.replaceChildren(...cats.map(c => el('button', {
      class: 'chip' + (c.id === cat ? ' on' : ''), type: 'button', 'data-cat': c.id
    }, ico(CAT_META[c.id].em, 15), t(CAT_META[c.id].key))),
      el('button', { class: 'chip' + (cat === 'tasbih' ? ' on' : ''), type: 'button', 'data-cat': 'tasbih' }, ico('beads', 15), t('adhkar.tasbih')));
  }
  chips.addEventListener('click', e => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    cat = b.dataset.cat; paintChips(); paintBody();
  });

  function paintBody() {
    if (cat === 'tasbih') return paintTasbih();
    const c = cats.find(x => x.id === cat);
    if (!c) return;
    const done = today();
    const items = c.items.map((item, i) => {
      const key = `${c.id}:${i}`;
      const target = item.r || 1;
      const count = done[key] || 0;
      const isDone = count >= target;
      const node = el('div', { class: 'dhikr' + (isDone ? ' done' : ''), 'data-key': key, 'data-target': target },
        el('p', {}, cleanText(item.t)),
        el('div', { class: 'dfoot' },
          el('button', { class: 'dcount', type: 'button', 'aria-label': t('adhkar.remaining') }, isDone ? '✓' : num(target - count)),
          el('div', { class: 'dprog' },
            el('div', { class: 'progress' }, el('i', { style: { width: Math.round(count / target * 100) + '%' } })),
            el('small', {}, isDone ? t('adhkar.done') : `${t('adhkar.remaining')} ${num(Math.max(0, target - count))}`)
          )
        )
      );
      node.querySelector('.dcount').addEventListener('click', () => {
        const box = today();
        const cur = box[key] || 0;
        if (cur >= target) { box[key] = 0; }
        else box[key] = cur + 1;
        saveState();
        navigator.vibrate?.(12);
        const nowDone = (box[key] || 0) >= target;
        node.classList.toggle('done', nowDone);
        node.querySelector('.dcount').textContent = nowDone ? '✓' : num(Math.max(0, target - (box[key] || 0)));
        node.querySelector('.progress i').style.width = Math.round((box[key] || 0) / target * 100) + '%';
        node.querySelector('.dprog small').textContent = nowDone ? t('adhkar.done') : `${t('adhkar.remaining')} ${num(Math.max(0, target - (box[key] || 0)))}`;
        if (nowDone) toast(t('adhkar.done'), 'ok');
      });
      return node;
    });
    const all = c.items.every((it, i) => (done[`${c.id}:${i}`] || 0) >= (it.r || 1));
    body.replaceChildren(frag(
      all ? el('div', { class: 'card tight center muted small' }, t('adhkar.completed')) : el('span'),
      ...items,
      el('button', { class: 'btn ghost block sm', type: 'button', onclick: () => { resetCat(c); paintBody(); } }, t('adhkar.resetCat'))
    ));
  }

  function resetCat(c) {
    const box = today();
    c.items.forEach((_, i) => delete box[`${c.id}:${i}`]);
    saveState(); toast(t('adhkar.reset'), 'ok');
  }

  function paintTasbih() {
    let phrase = 0, count = 0, target = TASBIH[0].n;
    const phraseEl = el('div', { class: 'phrase' }, TASBIH[0].ar);
    const countEl = el('b', {}, num(0));
    const targetEl = el('small', {}, `/ ${num(target)}`);
    const btn = el('button', { class: 'tbtn', type: 'button', 'aria-label': TASBIH[0].ar }, countEl, targetEl);
    const chooser = el('div', { class: 'chips' }, ...TASBIH.map((p, i) => el('button', {
      class: 'chip' + (i === 0 ? ' on' : ''), type: 'button', 'data-p': i
    }, p.ar)));
    const reset = el('button', { class: 'btn sm ghost', type: 'button' }, t('adhkar.reset'));
    btn.addEventListener('click', () => {
      count++; if (count >= target) { count = 0; navigator.vibrate?.([20, 60, 20]); toast(t('adhkar.done'), 'ok'); }
      else navigator.vibrate?.(10);
      countEl.textContent = num(count);
    });
    chooser.addEventListener('click', e => {
      const b = e.target.closest('[data-p]'); if (!b) return;
      phrase = +b.dataset.p; target = TASBIH[phrase].n; count = 0;
      chooser.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b));
      phraseEl.textContent = TASBIH[phrase].ar; targetEl.textContent = `/ ${num(target)}`; countEl.textContent = num(0);
    });
    reset.onclick = () => { count = 0; countEl.textContent = num(0); };
    body.replaceChildren(el('div', { class: 'tasbih' }, phraseEl, btn, chooser, reset));
  }

  paintChips(); paintBody();
}
