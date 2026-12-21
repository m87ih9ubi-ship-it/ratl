/* رَتِّل — settings & about views */
import { $, el, frag, t, num, toast, settings, saveSettings, state, saveState, store, openSheet, closeSheet, isAr } from './core.js';
import { enableNotifications, playAdhan, methodName } from './prayer.js';
import { ico } from './icons.js';

const VERSION = '2.0.0';

export function renderSettings(main, ctx = {}) {
  const wrap = el('section', { class: 'stack' });
  wrap.append(el('div', { class: 'row between' }, el('h1', {}, t('settings.title'))));

  /* appearance */
  const themeSeg = el('div', { class: 'seg' },
    ...[['system', t('settings.system')], ['light', t('settings.light')], ['dark', t('settings.dark')]].map(([v, label]) =>
      el('button', { type: 'button', 'data-theme': v, class: settings.theme === v ? 'on' : '' }, label))
  );
  const themeCard = el('div', { class: 'card' },
    el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('palette', 18)), t('settings.theme')),
    themeSeg
  );
  themeSeg.addEventListener('click', e => {
    const b = e.target.closest('[data-theme]'); if (!b) return;
    settings.theme = b.dataset.theme; saveSettings();
    themeSeg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  });

  /* font size */
  const fontVal = el('b', { style: { minWidth: '44px', textAlign: 'center' } }, num(settings.quranFont));
  const fontCard = el('div', { class: 'card' },
    el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('type', 18)), t('settings.font')),
    el('div', { class: 'row between' },
      el('button', { class: 'btn sm', type: 'button', id: 'fontMinus' }, 'A−'),
      fontVal,
      el('button', { class: 'btn sm', type: 'button', id: 'fontPlus' }, 'A+')
    ),
    el('p', { class: 'muted small', style: { marginTop: '8px', fontFamily: 'var(--font-quran)', fontSize: '20px' } }, 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ')
  );

  /* toggles */
  const notifyToggle = toggleBtn(settings.notify, async on => {
    if (on) { const ok = await enableNotifications(); if (!ok) return false; }
    else { settings.notify = false; saveSettings(); }
    return settings.notify;
  });
  const adhanToggle = toggleBtn(settings.adhan, on => { settings.adhan = on; saveSettings(); return on; });

  const notifyCard = el('div', { class: 'card' },
    el('div', { class: 'switch' },
      el('div', { class: 'lbl' }, el('b', {}, t('settings.notifyOn')), el('small', {}, t('settings.notifyNote'))),
      notifyToggle
    ),
    el('div', { class: 'switch' },
      el('div', { class: 'lbl' }, el('b', {}, t('settings.adhanOn')), el('small', {}, t('home.adhanNote'))),
      adhanToggle
    ),
    el('div', { class: 'row', style: { marginTop: '10px' } },
      el('button', { class: 'btn sm', type: 'button', id: 'testAdhan' }, t('home.testAdhan'))
    )
  );

  /* language */
  const langSeg = el('div', { class: 'seg' },
    el('button', { type: 'button', 'data-lang': 'ar', class: isAr() ? 'on' : '' }, 'العربية'),
    el('button', { type: 'button', 'data-lang': 'en', class: !isAr() ? 'on' : '' }, 'English')
  );
  langSeg.addEventListener('click', e => {
    const b = e.target.closest('[data-lang]'); if (!b) return;
    settings.lang = b.dataset.lang; saveSettings();
    ctx.rerender && ctx.rerender();
  });

  /* wird target */
  const wirdVal = el('b', { style: { minWidth: '44px', textAlign: 'center' } }, num(settings.wirdTarget));
  const wirdCard = el('div', { class: 'card' },
    el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('moon', 18)), t('settings.wird')),
    el('div', { class: 'row between' },
      el('button', { class: 'btn sm', type: 'button', id: 'wirdMinus' }, '−'),
      el('span', {}, wirdVal, ' ', el('span', { class: 'muted small' }, t('progress.pages'))),
      el('button', { class: 'btn sm', type: 'button', id: 'wirdPlus' }, '+')
    )
  );

  /* method */
  const methodSel = el('select', { class: 'input', id: 'methodSel' },
    ...[5, 4, 3, 2, 8].map(m => el('option', { value: String(m), selected: settings.method === m ? true : null },
      (settings.lang === 'en' ? { 5: 'Egyptian General Authority', 4: 'Umm Al-Qura', 3: 'Muslim World League', 2: 'ISNA', 8: 'Karachi' } : { 5: 'الهيئة المصرية العامة للمساحة', 4: 'أم القرى', 3: 'رابطة العالم الإسلامي', 2: 'أمريكا الشمالية (ISNA)', 8: 'كراتشي' })[m]))
  );
  const methodCard = el('div', { class: 'card' },
    el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('clock', 18)), t('settings.method')),
    methodSel
  );

  /* data */
  const dataCard = el('div', { class: 'card' },
    el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('book', 18)), t('settings.data')),
    el('button', { class: 'set-item', type: 'button', id: 'installBtn' },
      el('span', { class: 'si-ic' }, ico('download', 18)),
      el('span', { class: 'si-body' }, el('b', {}, t('settings.install')), el('small', {}, t('settings.installNote'))),
      el('span', { class: 'chev' }, '‹')
    ),
    el('button', { class: 'set-item', type: 'button', id: 'aboutBtn' },
      el('span', { class: 'si-ic' }, ico('info', 18)),
      el('span', { class: 'si-body' }, el('b', {}, t('settings.about')), el('small', {}, 'رَتِّل | RATTIL · ' + VERSION)),
      el('span', { class: 'chev' }, '‹')
    ),
    el('button', { class: 'set-item', type: 'button', id: 'resetBtn' },
      el('span', { class: 'si-ic' }, ico('broom', 18)),
      el('span', { class: 'si-body' }, el('b', {}, t('settings.reset')), el('small', {}, t('settings.resetNote'))),
      el('span', { class: 'chev' }, '‹')
    )
  );

  const langCard = el('div', { class: 'card' },
    el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('globe', 18)), t('settings.lang')),
    langSeg
  );
  wrap.append(themeCard, fontCard, notifyCard, langCard, wirdCard, methodCard, dataCard,
    el('p', { class: 'muted small center' }, 'رَتِّل | RATTIL · ' + VERSION));
  main.append(wrap);

  $('#fontMinus', wrap).onclick = () => { settings.quranFont = Math.max(18, settings.quranFont - 2); saveSettings(); fontVal.textContent = num(settings.quranFont); };
  $('#fontPlus', wrap).onclick = () => { settings.quranFont = Math.min(52, settings.quranFont + 2); saveSettings(); fontVal.textContent = num(settings.quranFont); };
  $('#wirdMinus', wrap).onclick = () => { settings.wirdTarget = Math.max(1, settings.wirdTarget - 1); saveSettings(); wirdVal.textContent = num(settings.wirdTarget); };
  $('#wirdPlus', wrap).onclick = () => { settings.wirdTarget = Math.min(60, settings.wirdTarget + 1); saveSettings(); wirdVal.textContent = num(settings.wirdTarget); };
  methodSel.onchange = () => {
    settings.method = +methodSel.value; saveSettings();
    store.set('timesForced', Date.now());
    toast(t('settings.saved'), 'ok');
  };
  $('#testAdhan', wrap).onclick = () => playAdhan();
  $('#installBtn', wrap).onclick = () => ctx.install && ctx.install();
  $('#aboutBtn', wrap).onclick = () => { location.hash = '#/about'; };
  $('#resetBtn', wrap).onclick = () => {
    openSheet(t('settings.resetConfirm'), frag(
      el('button', { class: 'opt danger', type: 'button', onclick: () => {
        state.lastRead = null; state.bookmarks = []; state.log = {}; state.adhkar = {}; state.khatma = { page: 1, startedAt: null };
        saveState(); closeSheet(); toast(t('settings.reset'), 'ok'); ctx.rerender && ctx.rerender();
      } }, '✔ ' + t('common.confirm')),
      el('button', { class: 'opt', type: 'button', onclick: closeSheet }, t('common.cancel'))
    ));
  };
}

function toggleBtn(initial, onChange) {
  const b = el('button', { class: 'toggle', type: 'button', role: 'switch', 'aria-pressed': initial ? 'true' : 'false', 'aria-label': t('settings.notify') });
  b.onclick = async () => {
    const want = b.getAttribute('aria-pressed') !== 'true';
    const res = await onChange(want);
    if (res === false) { b.setAttribute('aria-pressed', 'false'); return; }
    b.setAttribute('aria-pressed', res ? 'true' : 'false');
  };
  return b;
}

export function renderAbout(main) {
  const wrap = el('section', { class: 'stack' });
  wrap.append(
    el('div', { class: 'about-hero' },
      el('img', { src: '/icon.svg', alt: 'رَتِّل' }),
      el('h1', {}, 'رَتِّل | RATTIL'),
      el('p', { class: 'muted' }, t('about.text'))
    ),
    el('div', { class: 'card' },
      el('div', { class: 'about-quote' }, 'وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا'),
      el('p', { class: 'muted small center', style: { marginTop: '8px' } }, 'المزمل ٤')
    ),
    el('div', { class: 'card stack' },
      el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('book', 18)), 'المصادر'),
      el('p', { class: 'small muted' }, t('about.source')),
      el('p', { class: 'small muted' }, t('about.audio')),
      el('p', { class: 'small muted' }, 'المحتوى الديني (الأذكار) من حصن المسلم. القرآن الكريم محفوظ في التطبيق ويعمل دون إنترنت.')
    ),
    el('div', { class: 'card stack' },
      el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('mosque', 18)), 'رسالتنا'),
      el('p', { class: 'small muted' }, 'لا نطلب منك بيانات شخصية، وكل تفضيلاتك محفوظة على جهازك وحده. نسأل الله أن ينفع به.')
    ),
    el('div', { class: 'row', style: { justifyContent: 'center', marginTop: '6px' } },
      el('a', { class: 'btn sm ghost', href: '#/settings' }, t('nav.settings')),
      el('a', { class: 'btn sm ghost', href: 'https://portfolio-eosin-five-52.vercel.app/', target: '_blank', rel: 'noopener' }, 'تطوير محمود نبيه')
    ),
    el('p', { class: 'muted small center' }, 'الإصدار ' + VERSION)
  );
  main.append(wrap);
}
