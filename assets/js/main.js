/* رَتِّل — router & app shell */
import { $, $$, el, frag, t, num, toast, settings, saveSettings, applyTheme, applyLang, migrateLegacy, bus, state, openSheet, closeSheet, isAr, ar } from './core.js';
import { loadQuran, renderSurahList, renderReader, searchVerses, surah, surahList, showBookmarks } from './quran.js';
import { initPlayer, playerPanel, RECITERS, playSurah, playAyah, reciter } from './player.js';
import { renderHome, renderQibla, initAdhan, loadTimes, allowLocation } from './prayer.js';
import { renderAdhkar } from './adhkar.js';
import { renderProgress, bindProgressRerender } from './progress.js';
import { renderSettings, renderAbout } from './settings.js';
import { renderHadith, renderDuas } from './content.js';
import { renderNames, renderCalendar, renderRamadan, renderDeeds } from './extra.js';
import { ico } from './icons.js';

const TABS = [
  { id: 'home', icon: 'home', key: 'nav.home', href: '#/home' },
  { id: 'quran', icon: 'book', key: 'nav.quran', href: '#/quran' },
  { id: 'listen', icon: 'headphone', key: 'nav.listen', href: '#/listen' },
  { id: 'adhkar', icon: 'beads', key: 'nav.adhkar', href: '#/adhkar' },
  { id: 'more', icon: 'menu', key: 'nav.more', href: '#/more' }
];

let installPrompt = null;
let currentTab = 'home';

/* ---------- tabbar ---------- */
function paintTabbar() {
  const bar = $('#tabbar');
  bar.replaceChildren(...TABS.map(tb => el('button', {
    type: 'button', 'data-tab': tb.id, class: tb.id === currentTab ? 'on' : '', onclick: () => { location.hash = tb.href; }
  }, el('span', { class: 'ti' }, ico(tb.icon, 21)), t(tb.key))));
}
function setTab(id) { currentTab = id; paintTabbar(); }

/* ---------- views ---------- */
async function render() {
  const hash = location.hash.replace(/^#\/?/, '') || 'home';
  const parts = hash.split('/').filter(Boolean);
  const view = parts[0] || 'home';
  const main = $('#main');
  bus.emit('route', view);
  document.body.classList.remove('reading-mode');
  document.body.classList.toggle('in-reader', view === 'quran' && parts.length >= 2);

  const paint = fn => { main.replaceChildren(); fn(main); };

  try {
    if (view === 'home') { setTab('home'); paint(renderHome); }
    else if (view === 'quran') {
      setTab('quran');
      main.replaceChildren(el('div', { class: 'empty' }, el('span', { class: 'em' }, ico('book', 34)), el('p', {}, t('home.loading'))));
      await loadQuran();
      if (parts.length >= 2) {
        paint(m => renderReader(m, +parts[1], parts[2] ? +parts[2] : 1));
      } else paint(renderSurahList);
    }
    else if (view === 'listen') { setTab('listen'); await loadQuran(); paint(renderListen); }
    else if (view === 'adhkar') { setTab('adhkar'); paint(m => renderAdhkar(m, parts[1] || 'morning')); }
    else if (view === 'more') { setTab('more'); paint(renderMore); }
    else if (view === 'qibla') { setTab('more'); paint(renderQibla); }
    else if (view === 'progress') { setTab('more'); paint(renderProgress); }
    else if (view === 'settings') { setTab('more'); paint(m => renderSettings(m, { rerender: render, install: doInstall })); }
    else if (view === 'about') { setTab('more'); paint(renderAbout); }
    else if (view === 'hadith') { setTab('more'); paint(renderHadith); }
    else if (view === 'duas') { setTab('more'); paint(renderDuas); }
    else if (view === 'names') { setTab('more'); paint(renderNames); }
    else if (view === 'calendar') { setTab('more'); paint(renderCalendar); }
    else if (view === 'ramadan') { setTab('more'); paint(renderRamadan); }
    else if (view === 'deeds') { setTab('more'); paint(renderDeeds); }
    else { setTab(''); paint(renderNotFound); }
  } catch (e) {
    console.error(e);
    paint(m => m.append(el('div', { class: 'empty' }, el('span', { class: 'em' }, ico('info', 32)), el('p', {}, t('quran.loadError')),
      el('button', { class: 'btn sm', type: 'button', onclick: () => render() }, t('home.retry')))));
  }
  if (!location.hash.includes('/quran/')) window.scrollTo(0, 0);
}


function renderNotFound(main) {
  setTab('');
  const links = [
    ['#/home', 'home', t('nav.home')],
    ['#/quran', 'book', t('nav.quran')],
    ['#/listen', 'headphone', t('nav.listen')],
    ['#/adhkar', 'beads', t('nav.adhkar')],
    ['#/qibla', 'compass', t('nav.qibla')],
    ['#/progress', 'chart', t('nav.progress')],
    ['#/settings', 'gear', t('nav.settings')],
    ['#/about', 'info', t('nav.about')]
  ];
  const wrap = el('section', { class: 'stack nf' });
  wrap.append(el('div', { class: 'nf-hero' },
    el('div', { class: 'nf-code', 'aria-hidden': 'true' }, '404'),
    el('p', { class: 'pill nf-kicker' }, t('nf.kicker')),
    el('h1', { class: 'nf-title' }, t('nf.title')),
    el('p', { class: 'muted nf-desc' }, t('nf.desc')),
    el('div', { class: 'row nf-actions' },
      el('a', { class: 'btn', href: '#/home' }, t('nf.home')),
      el('button', {
        class: 'btn soft', type: 'button',
        onclick: () => { if (history.length > 1) history.back(); else location.hash = '#/home'; }
      }, t('nf.back'))
    )
  ));
  const grid = el('div', { class: 'nf-grid' });
  links.forEach(([href, icon, label]) => grid.append(
    el('a', { class: 'nf-card', href }, el('span', { class: 'nf-ico' }, ico(icon, 20)), el('span', { class: 'nf-label' }, label))
  ));
  wrap.append(el('div', { class: 'nf-links' }, el('h2', { class: 'nf-links-title' }, t('nf.links')), grid));
  main.append(wrap);
}

function renderListen(main) {
  const wrap = el('section', { class: 'stack' });
  wrap.append(el('div', { class: 'row between' }, el('h1', {}, t('listen.title'))));
  wrap.append(playerPanel());

  const sel = el('select', { class: 'input', id: 'surahSel', 'aria-label': t('listen.surah') },
    ...surahList().map(s => el('option', { value: String(s.n), selected: playerSurah() === s.n ? true : null }, `${num(s.n)}. ${s.name}`)));
  const playBtn = el('button', { class: 'btn primary block', type: 'button', id: 'playSurahBtn' }, ico('play', 16), t('listen.playSurah'));
  const surahCard = el('div', { class: 'card' },
    el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('book', 18)), t('listen.surah')),
    el('div', { class: 'stack' }, sel, playBtn)
  );
  playBtn.onclick = () => { const s = +sel.value; playSurah(s); };
  sel.onchange = () => { };

  const recCard = el('div', { class: 'card' },
    el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('headphone', 18)), t('listen.reciter')),
    el('div', { class: 'reciters' }, ...RECITERS.map(r => el('button', {
      class: 'reciter' + (settings.reciter === r.id ? ' on' : ''), type: 'button', 'data-rec': r.id
    }, el('span', { class: 'rn' }, isAr() ? r.ar : r.en), el('span', { class: 'rc' }, r.bitrate + ' kbps'))))
  );
  recCard.addEventListener('click', e => {
    const b = e.target.closest('[data-rec]'); if (!b) return;
    settings.reciter = b.dataset.rec; saveSettings();
    recCard.querySelectorAll('.reciter').forEach(x => x.classList.toggle('on', x === b));
    toast(t('settings.saved'), 'ok');
  });

  wrap.append(surahCard, recCard);
  main.append(wrap);
}
function playerSurah() { return (window.__player && window.__player.s) || 1; }

function renderMore(main) {
  const wrap = el('section', { class: 'stack' });
  wrap.append(el('div', { class: 'row between' }, el('h1', {}, t('nav.more'))));
  const items = [
    ['#/names', 'star', t('nav.names'), t('names.source')],
    ['#/hadith', 'star', t('nav.hadith'), t('home.dailyHadith')],
    ['#/duas', 'book', t('nav.duas'), t('duas.source')],
    ['#/calendar', 'clock', t('nav.calendar'), t('calendar.occasions')],
    ['#/ramadan', 'moon', t('nav.ramadan'), t('ramadan.note')],
    ['#/deeds', 'beads', t('nav.deeds'), t('deeds.encourage')],
    ['#/progress', 'chart', t('nav.progress'), t('progress.encourage')],
    ['#/qibla', 'compass', t('nav.qibla'), t('qibla.hint')],
    ['#/settings', 'gear', t('nav.settings'), t('settings.theme') + ' · ' + t('settings.font')],
    ['#/about', 'info', t('nav.about'), 'رَتِّل | RATTIL']
  ];
  wrap.append(el('div', { class: 'card' }, ...items.map(([href, em, title, sub]) => el('a', { class: 'set-item', href },
    el('span', { class: 'si-ic' }, ico(em, 18)),
    el('span', { class: 'si-body' }, el('b', {}, title), el('small', {}, sub)),
    el('span', { class: 'chev' }, '‹')
  ))));
  const bm = el('button', { class: 'set-item', type: 'button' },
    el('span', { class: 'si-ic' }, ico('star', 18)),
    el('span', { class: 'si-body' }, el('b', {}, t('quran.bookmarked')), el('small', {}, `${num(state.bookmarks.length)}`)),
    el('span', { class: 'chev' }, '‹'));
  bm.onclick = () => showBookmarks();
  wrap.append(el('div', { class: 'card' }, bm));
  main.append(wrap);
}

/* ---------- search sheet ---------- */
function openSearch() {
  const box = el('div', { class: 'stack' });
  const input = el('input', { class: 'input', type: 'search', placeholder: t('quran.searchAll'), 'aria-label': t('quran.searchAll'), autocomplete: 'off' });
  const results = el('div', { class: 'stack', style: { gap: '0' } });
  box.append(input, results);
  openSheet(t('quran.title'), box);
  setTimeout(() => input.focus(), 80);

  let timer = 0;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2) { results.replaceChildren(el('p', { class: 'muted small center' }, t('quran.searchHint'))); return; }
    timer = setTimeout(async () => {
      await loadQuran();
      const found = searchVerses(q, 40);
      if (!found.length) { results.replaceChildren(el('div', { class: 'empty' }, el('p', {}, t('quran.noResults')))); return; }
      results.replaceChildren(el('p', { class: 'muted small' }, `${num(found.length)}+ ${t('quran.results')}`),
        ...found.map(f => {
          const su = surah(f.s);
          return el('a', { class: 'res-item', href: `#/quran/${f.s}/${f.a}`, onclick: closeSheet },
            el('div', { class: 'rmeta' }, `${su.name} · ${num(f.a)}`),
            el('div', { class: 'rtext' }, su.ayahs[f.a - 1].slice(0, 110) + (su.ayahs[f.a - 1].length > 110 ? '…' : ''))
          );
        }));
    }, 220);
  });
  input.dispatchEvent(new Event('input'));
}

/* ---------- install ---------- */
async function doInstall() {
  if (installPrompt) { installPrompt.prompt(); const r = await installPrompt.userChoice; installPrompt = null; return; }
  if (window.matchMedia('(display-mode: standalone)').matches) { toast(t('settings.installed'), 'ok'); return; }
  openSheet(t('settings.install'), frag(
    el('p', { class: 'muted small' }, t('settings.installNote')),
    el('p', { class: 'small' }, isAr() ? 'على أندرويد: قائمة المتصفح ⋮ ثم «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».' : 'Android: browser menu ⋮ → "Install app" / "Add to Home screen".'),
    el('p', { class: 'small' }, isAr() ? 'على آيفون (Safari): زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».' : 'iPhone (Safari): Share → "Add to Home Screen".'),
    el('button', { class: 'opt', type: 'button', onclick: closeSheet }, t('common.close'))
  ));
}

/* ---------- boot ---------- */
function boot() {
  migrateLegacy();
  applyTheme(); applyLang();
  paintTabbar();
  initPlayer();
  initAdhan();
  bindProgressRerender(() => render());

  $('#btnSearch').onclick = openSearch;
  const paintThemeBtn = () => {
    const dark = document.documentElement.dataset.theme !== 'light';
    $('#btnTheme').replaceChildren(ico(dark ? 'moon' : 'sun', 21));
    $('#btnTheme').setAttribute('aria-label', dark ? t('settings.light') : t('settings.dark'));
  };
  paintThemeBtn();
  $('#btnTheme').onclick = () => {
    const cur = document.documentElement.dataset.theme;
    settings.theme = cur === 'light' ? 'dark' : 'light';
    saveSettings(); paintThemeBtn();
    toast(settings.theme === 'dark' ? t('settings.dark') : t('settings.light'), 'ok');
  };

  window.addEventListener('hashchange', render);
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; });
  window.addEventListener('online', () => toast(t('settings.offline'), 'ok'));
  window.addEventListener('offline', () => toast(t('common.offline'), 'err'));

  bus.on('player', p => { window.__player = p; });
  bus.on('times', () => { /* home repaints itself */ });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  if (!location.hash) location.replace('#/home');
  render();

  /* warm the Quran data in the background so the reader is instant */
  setTimeout(() => { loadQuran().catch(() => {}); }, 1200);
}

let booted = false;
function bootOnce(){ if (booted) return; booted = true; boot(); }
document.addEventListener('DOMContentLoaded', bootOnce);
if (document.readyState !== 'loading') bootOnce();
