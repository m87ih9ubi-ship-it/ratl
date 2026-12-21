/* رَتِّل — prayer times, adhan, notifications, qibla */
import { $, $$, el, frag, t, num, ar, pad2, fmtClock, fmtCountdown, toast, settings, saveSettings, state, saveState, store, bus, todayKey, openSheet, closeSheet, clamp } from './core.js';
import { surahName } from './quran.js';
import { dailyAyah, dailyHadith } from './content.js';
import { ico } from './icons.js';

export const PRAYERS = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const MAIN5 = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

let TIMES = null, TIMES_META = null, TIMES_DAY = '', lastFired = '', lastNotified = '';
const METHOD_NAMES = {
  5: { ar: 'الهيئة المصرية العامة للمساحة', en: 'Egyptian General Authority of Survey' },
  4: { ar: 'جامعة أم القرى', en: 'Umm Al-Qura University' },
  3: { ar: 'رابطة العالم الإسلامي', en: 'Muslim World League' },
  2: { ar: 'الجمعية الإسلامية بأمريكا الشمالية', en: 'ISNA' },
  8: { ar: 'جامعة العلوم الإسلامية بكراتشي', en: 'University of Islamic Sciences, Karachi' }
};
export function methodName() { const m = METHOD_NAMES[settings.method] || METHOD_NAMES[5]; return m[settings.lang === 'en' ? 'en' : 'ar']; }

/* ---------- location ---------- */
export function getCoords({ prompt = false } = {}) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('unsupported'));
    if (state.loc && !prompt) return resolve(state.loc);
    navigator.geolocation.getCurrentPosition(
      p => {
        const loc = { lat: +p.coords.latitude.toFixed(4), lng: +p.coords.longitude.toFixed(4), acc: Math.round(p.coords.accuracy || 0), at: Date.now() };
        state.loc = loc; saveState(); bus.emit('loc'); resolve(loc);
      },
      e => reject(e),
      { timeout: 12000, maximumAge: 1000 * 60 * 30, enableHighAccuracy: false }
    );
  });
}

/* ---------- times ---------- */
function cacheKey(loc, d) { return `times:${todayKey(d)}:${loc.lat.toFixed(2)},${loc.lng.toFixed(2)}:${settings.method}`; }

export async function loadTimes(force = false) {
  let loc;
  try { loc = await getCoords(); } catch (e) { throw e; }
  const d = new Date();
  const key = cacheKey(loc, d);
  if (!force) {
    const cached = store.get(key, null);
    if (cached && cached.timings) { TIMES = cached.timings; TIMES_META = cached.meta; TIMES_DAY = d.toDateString(); return TIMES; }
  }
  const url = `https://api.aladhan.com/v1/timings/${d.getDate()}-${d.getMonth() + 1}-${d.getFullYear()}?latitude=${loc.lat}&longitude=${loc.lng}&method=${settings.method}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  if (!j || !j.data || !j.data.timings) throw new Error('bad payload');
  TIMES = j.data.timings; TIMES_META = { timezone: j.data.meta.timezone, hijri: j.data.date.hijri, gregorian: j.data.date.gregorian };
  TIMES_DAY = d.toDateString();
  store.set(key, { timings: TIMES, meta: TIMES_META, at: Date.now() });
  return TIMES;
}

function timeToDate(hhmm, base = new Date()) {
  const [h, m] = String(hhmm).split(' ')[0].split(':').map(Number);
  const d = new Date(base); d.setHours(h, m, 0, 0); return d;
}
export function nextPrayer(now = new Date()) {
  if (!TIMES) return null;
  for (const p of MAIN5) {
    const d = timeToDate(TIMES[p], now);
    if (d > now) return { name: p, at: d };
  }
  const d = timeToDate(TIMES.Fajr, now); d.setDate(d.getDate() + 1);
  return { name: 'Fajr', at: d, tomorrow: true };
}

/* ---------- adhan + notifications ---------- */
export function initAdhan() {
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(true); });
}

function tick(silent = false) {
  if (!TIMES) return;
  const now = new Date();
  if (now.toDateString() !== TIMES_DAY) { loadTimes(true).then(() => bus.emit('times')).catch(() => {}); return; }
  paintCountdown(now);
  if (silent) return;
  for (const p of MAIN5) {
    const at = timeToDate(TIMES[p], now);
    const key = p + now.toDateString();
    if (now >= at && now - at < 55000 && lastFired !== key) {
      lastFired = key;
      if (settings.adhan) playAdhan();
      if (settings.notify) notifyPrayer(p, at);
      bus.emit('times');
    }
  }
}

export function playAdhan() {
  const a = $('#adhan');
  if (!a) return;
  a.currentTime = 0;
  a.play().catch(() => toast(t('listen.error'), 'err'));
}
export function stopAdhan() { const a = $('#adhan'); if (a) { a.pause(); a.currentTime = 0; } }

async function notifyPrayer(p, at) {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'default') { try { await Notification.requestPermission(); } catch {} }
  if (Notification.permission !== 'granted') return;
  if (lastNotified === p + todayKey()) return;
  lastNotified = p + todayKey();
  const title = t('prayer.' + p);
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg && reg.showNotification) reg.showNotification('رَتِّل — ' + title, { body: fmtClock(at), icon: '/icon-192.png', badge: '/icon-192.png', tag: 'prayer-' + p });
    else new Notification('رَتِّل — ' + title, { body: fmtClock(at), icon: '/icon-192.png' });
  } catch {}
}

export async function enableNotifications() {
  if (!('Notification' in window)) { toast(t('common.error'), 'err'); return false; }
  let perm = Notification.permission;
  if (perm === 'default') { try { perm = await Notification.requestPermission(); } catch {} }
  if (perm !== 'granted') { toast(t('settings.notifyNote'), 'err'); return false; }
  settings.notify = true; saveSettings(); return true;
}

/* ---------- home view ---------- */
let homeTimer = null;

export function renderHome(main) {
  const wrap = el('section', { class: 'stack' });
  const hero = el('div', { class: 'hero' },
    el('div', { class: 'salam', id: 'hijri' }, ' '),
    el('div', { class: 'next-prayer' },
      el('div', { class: 'np-name', id: 'npName' }, t('home.loading')),
      el('div', { class: 'np-sub', id: 'npSub' }, ''),
      el('div', { class: 'countdown', id: 'cd' }, '--:--:--')
    ),
    el('div', { class: 'muted small', id: 'locLine' }, '')
  );
  const timesCard = el('div', { class: 'card' }, el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('mosque', 18)), t('home.times')), el('div', { class: 'times', id: 'timesList' }, el('div', { class: 'skeleton', style: { height: '42px', margin: '4px 0' } }), el('div', { class: 'skeleton', style: { height: '42px', margin: '4px 0' } })));
  const quick = el('div', { class: 'quick' },
    el('a', { href: '#/quran' }, el('span', { class: 'em' }, ico('book', 24)), t('nav.quran')),
    el('a', { href: '#/listen' }, el('span', { class: 'em' }, ico('headphone', 24)), t('nav.listen')),
    el('a', { href: '#/adhkar' }, el('span', { class: 'em' }, ico('beads', 24)), t('nav.adhkar')),
    el('a', { href: '#/qibla' }, el('span', { class: 'em' }, ico('compass', 24)), t('nav.qibla'))
  );
  const cont = el('div', { class: 'card continue-card', id: 'continueCard' });
  const wird = el('div', { class: 'card', id: 'wirdCard' });
  const ayahCard = el('div', { class: 'card', id: 'ayahCard' });
  const hadithCard = el('div', { class: 'card', id: 'hadithCard' });
  const sections = el('div', { class: 'card' },
    el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('menu', 18)), t('home.sections')),
    el('div', { class: 'home-sections' }, ...[
      ['#/quran', 'book', t('nav.quran')], ['#/listen', 'headphone', t('nav.listen')],
      ['#/adhkar', 'beads', t('nav.adhkar')], ['#/qibla', 'compass', t('nav.qibla')],
      ['#/names', 'star', t('nav.names')], ['#/hadith', 'star', t('nav.hadith')],
      ['#/duas', 'book', t('nav.duas')], ['#/calendar', 'clock', t('nav.calendar')],
      ['#/ramadan', 'moon', t('nav.ramadan')], ['#/deeds', 'beads', t('nav.deeds')],
      ['#/progress', 'chart', t('nav.progress')], ['#/settings', 'gear', t('nav.settings')]
    ].map(([href, ic, label]) => el('a', { href, class: 'hs' }, el('span', { class: 'hs-ic' }, ico(ic, 20)), el('span', {}, label))))
  );
  wrap.append(hero, quick, el('div', { class: 'two-col' }, timesCard, el('div', { class: 'stack' }, cont, wird)), ayahCard, hadithCard, sections);
  main.append(wrap);

  paintHome();
  paintDaily();
  loadTimes().then(() => { paintHome(); bus.emit('times'); }).catch(err => {
    $('#npName').textContent = err && err.code === 1 ? t('home.locDenied') : t('home.locDenied');
    $('#npSub').append(el('button', { class: 'btn sm', type: 'button', onclick: () => allowLocation() }, t('home.allow')));
  });

  clearInterval(homeTimer);
  homeTimer = setInterval(() => { if (!$('#cd')) { clearInterval(homeTimer); return; } paintCountdown(new Date()); }, 1000);
  bus.on('route', () => clearInterval(homeTimer));
}

export async function allowLocation() {
  try { await getCoords({ prompt: true }); await loadTimes(true); paintHome(); bus.emit('times'); toast(t('home.relocate'), 'ok'); }
  catch { toast(t('home.locDenied'), 'err'); }
}

function paintHome() {
  if (!$('#timesList')) return;
  paintCountdown(new Date());
  if (!TIMES) return;
  const now = new Date();
  const nx = nextPrayer(now);
  const f = frag(...PRAYERS.map(p => {
    const at = timeToDate(TIMES[p], now);
    const isNext = nx && nx.name === p && !nx.tomorrow;
    return el('div', { class: 'time-row' + (isNext ? ' next' : (at < now ? ' past' : '')) },
      el('span', { class: 'dot' }),
      el('span', { class: 'tname' }, t('prayer.' + p)),
      el('span', { class: 'tval' }, fmtClock(at))
    );
  }));
  $('#timesList').replaceChildren(f);
  if (TIMES_META && TIMES_META.hijri) {
    const h = TIMES_META.hijri;
    const greg = new Date().toLocaleDateString(settings.lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
    const hij = settings.lang === 'en' ? `${h.day} ${h.month.en} ${h.year} AH` : `${num(h.day)} ${h.month.ar} ${num(h.year)} هـ`;
    $('#hijri').textContent = `${hij} · ${greg}`;
  }
  const loc = state.loc;
  $('#locLine').textContent = loc ? `${t('home.method')} · ${loc.lat.toFixed(2)}, ${loc.lng.toFixed(2)}` : t('home.method');
  paintContinue();
  paintWird();
}

async function paintDaily() {
  const ac = $('#ayahCard'), hc = $('#hadithCard');
  if (ac) {
    const v = await dailyAyah();
    if (v) ac.replaceChildren(
      el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('book', 18)), t('home.dailyAyah')),
      el('p', { class: 'hadith-text' }, v.text),
      el('a', { class: 'pill accent', style: { marginTop: '10px' }, href: `#/quran/${v.s}/${v.a}` }, `${v.name} · ${num(v.a)}`)
    );
  }
  if (hc) {
    const h = await dailyHadith();
    if (h) hc.replaceChildren(
      el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('star', 18)), t('home.dailyHadith')),
      el('p', { class: 'hadith-text' }, h.t.length > 320 ? h.t.slice(0, 320) + '…' : h.t),
      el('div', { class: 'row between', style: { marginTop: '10px' } },
        el('span', { class: 'pill' }, `${h.book} · ${num(h.n)}`),
        el('a', { class: 'btn sm ghost', href: '#/hadith' }, t('nav.hadith'))
      )
    );
  }
}

function paintCountdown(now) {
  if (!TIMES) return;
  const nx = nextPrayer(now);
  if (!nx) return;
  const nameEl = $('#npName'), cd = $('#cd'), sub = $('#npSub');
  if (!cd) return;
  nameEl.textContent = `${t('home.next')} ${t('prayer.' + nx.name)}`;
  cd.textContent = fmtCountdown((nx.at - now) / 1000);
  sub.textContent = fmtClock(nx.at) + (nx.tomorrow ? ' · ' + t('progress.today') : '');
}

function paintContinue() {
  const card = $('#continueCard'); if (!card) return;
  const lr = state.lastRead;
  card.replaceChildren();
  if (!lr) {
    card.append(el('div', { class: 'cc-body' },
      el('b', {}, t('home.continue')),
      el('small', { class: 'muted' }, t('quran.title'))
    ), el('a', { class: 'btn sm primary', href: '#/quran/1' }, '﷽'));
    return;
  }
  card.append(
    el('div', { class: 'cc-body' },
      el('b', {}, surahName(lr.s) || t('quran.title')),
      el('small', { class: 'muted' }, `${t('quran.ayahs')} ${num(lr.a)} · ${t('quran.page')} ${num(lr.page || 1)}`)
    ),
    el('a', { class: 'btn sm primary', href: `#/quran/${lr.s}/${lr.a}` }, t('home.continue'))
  );
}

function paintWird() {
  const card = $('#wirdCard'); if (!card) return;
  const done = (state.log[todayKey()] || 0);
  const target = settings.wirdTarget || 4;
  const pct = clamp(Math.round(done / target * 100), 0, 100);
  card.replaceChildren(
    el('div', { class: 'card-title' }, el('span', { class: 'em' }, ico('moon', 18)), t('home.daily')),
    el('div', { class: 'row between' },
      el('div', {}, el('b', { dir: 'ltr', style: { display: 'inline-block', fontSize: '22px', fontFamily: 'var(--font-display)' } }, `${num(done)} / ${num(target)}`), el('div', { class: 'muted small' }, t('progress.pages'))),
      el('a', { class: 'btn sm', href: '#/progress' }, t('progress.title'))
    ),
    el('div', { class: 'progress', style: { marginTop: '10px' } }, el('i', { style: { width: pct + '%' } }))
  );
}

/* ---------- qibla ---------- */
let heading = 0, compassOn = false;

export function qiblaBearing(lat, lng) {
  const r = Math.PI / 180;
  const p = lat * r, k = 21.4225 * r, dl = (39.8262 - lng) * r;
  return (Math.atan2(Math.sin(dl) * Math.cos(k), Math.cos(p) * Math.sin(k) - Math.sin(p) * Math.cos(k) * Math.cos(dl)) / r + 360) % 360;
}

export function renderQibla(main) {
  const wrap = el('section', { class: 'stack' });
  const head = el('div', { class: 'row between' }, el('h1', {}, t('qibla.title')));
  const dial = el('div', { class: 'dial', id: 'dial' },
    el('span', { class: 'n n1' }, 'N'), el('span', { class: 'n n2' }, 'S'),
    el('span', { class: 'n n3' }, 'W'), el('span', { class: 'n n4' }, 'E'),
    el('div', { class: 'needle', id: 'needle' })
  );
  const bearing = el('div', { class: 'bearing', id: 'bearing' }, '--', el('small', {}, t('qibla.deg')));
  const btn = el('button', { class: 'btn primary block', id: 'cmpBtn', type: 'button' }, t('qibla.enable'));
  const hint = el('p', { class: 'muted small center' }, t('qibla.hint'));
  wrap.append(head, dial, bearing, btn, hint);
  main.append(wrap);

  const paint = () => {
    const loc = state.loc;
    if (!loc) return;
    const q = qiblaBearing(loc.lat, loc.lng);
    const rot = (q - heading + 360) % 360;
    $('#needle').style.transform = `rotate(${rot}deg)`;
    $('#bearing').firstChild.textContent = num(Math.round(q)) + '° ';
    const aligned = Math.min(rot, 360 - rot) < 6;
    $('#dial').classList.toggle('ok', aligned && compassOn);
    if (aligned && compassOn) $('#bearing small').textContent = t('qibla.aligned');
    else $('#bearing small').textContent = t('qibla.deg');
  };

  if (!state.loc) getCoords().then(paint).catch(() => {
    $('#bearing').firstChild.textContent = '—';
    hint.textContent = t('home.locExplain');
    btn.textContent = t('home.allow');
    btn.onclick = () => allowLocation().then(paint);
  });
  else paint();

  btn.onclick = async () => {
    if (compassOn) return;
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') { toast(t('qibla.unsupported'), 'err'); return; }
      }
      const evName = ('ondeviceorientationabsolute' in window) ? 'deviceorientationabsolute' : 'deviceorientation';
      let got = false;
      window.addEventListener(evName, e => {
        const h = e.webkitCompassHeading != null ? e.webkitCompassHeading : (e.alpha != null ? 360 - e.alpha : null);
        if (h == null) return;
        got = true; heading = h; paint();
      }, true);
      setTimeout(() => {
        if (!got) toast(t('qibla.unsupported'), 'err');
        else { compassOn = true; btn.textContent = t('qibla.enabled'); paint(); }
      }, 900);
    } catch { toast(t('qibla.unsupported'), 'err'); }
  };
}
