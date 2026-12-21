/* رَتِّل — audio player */
import { $, el, t, num, ar, pad2, toast, settings, saveSettings, bus, fmtDur, clamp } from './core.js';
import { surah, surahName, loadQuran, markPlaying } from './quran.js';

export const RECITERS = [
  { id: 'alafasy', ar: 'مشاري العفاسي', en: 'Mishary Alafasy', folder: 'Alafasy_128kbps', server: 'https://server8.mp3quran.net/afs/', bitrate: '128' },
  { id: 'basit', ar: 'عبد الباسط عبد الصمد (مرتل)', en: 'Abdul Basit (Murattal)', folder: 'Abdul_Basit_Murattal_192kbps', server: 'https://server7.mp3quran.net/basit/', bitrate: '192' },
  { id: 'husary', ar: 'محمود خليل الحصري', en: 'Mahmoud Al-Husary', folder: 'Husary_128kbps', server: 'https://server13.mp3quran.net/husr/', bitrate: '128' },
  { id: 'minsh', ar: 'محمد صديق المنشاوي (مرتل)', en: 'Al-Minshawi (Murattal)', folder: 'Minshawy_Murattal_128kbps', server: 'https://server10.mp3quran.net/minsh/', bitrate: '128' },
  { id: 'maher', ar: 'ماهر المعيقلي', en: 'Maher Al-Muaiqly', folder: 'MaherAlMuaiqly128kbps', server: 'https://server12.mp3quran.net/maher/', bitrate: '128' },
  { id: 'shuraym', ar: 'سعود الشريم', en: 'Saud Al-Shuraim', folder: 'Saood_ash-Shuraym_128kbps', server: 'https://server7.mp3quran.net/shur/', bitrate: '128' }
];

const audio = () => $('#audio');
export const player = {
  s: 1, a: 1, mode: 'ayah', playing: false, rate: 1, error: false, triedFallback: false, repeat: 1, loopLeft: 1
};
export function reciter() { return RECITERS.find(r => r.id === settings.reciter) || RECITERS[0]; }
const pad3 = n => String(n).padStart(3, '0');

function ayahUrl(s, a) {
  return `https://everyayah.com/data/${reciter().folder}/${pad3(s)}${pad3(a)}.mp3`;
}
function surahUrl(s) {
  return `${reciter().server}${pad3(s)}.mp3`;
}

export function initPlayer() {
  const au = audio();
  au.addEventListener('timeupdate', paintProgress);
  au.addEventListener('play', () => { player.playing = true; paintState(); });
  au.addEventListener('pause', () => { player.playing = false; paintState(); });
  au.addEventListener('error', onAudioError);
  au.addEventListener('ended', onEnded);

  $('#mpPlay').onclick = toggle;
  $('#mpClose').onclick = () => { stop(); $('#miniplayer').hidden = true; };
  $('#mpNext').onclick = () => next(1);
  $('#mpPrev').onclick = () => next(-1);

  bus.on('play-ayah', ({ s, a }) => playAyah(s, a));
  bus.on('play-surah', ({ s }) => playSurah(s));
  paintState();
}

async function ensureData() { try { await loadQuran(); } catch {} }

export async function playAyah(s, a) {
  await ensureData();
  if (!(player.s === s && player.a === a)) player.loopLeft = player.repeat;
  player.s = s; player.a = a; player.mode = 'ayah'; player.error = false; player.triedFallback = false;
  const au = audio();
  au.src = ayahUrl(s, a);
  au.playbackRate = player.rate;
  try { await au.play(); }
  catch (e) { /* autoplay or network; error handler shows message */ }
  paintState(); markPlaying(s, a); showMini();
  updateMediaSession();
}

export async function playSurah(s) {
  await ensureData();
  player.s = s; player.a = 1; player.mode = 'surah'; player.error = false; player.triedFallback = false;
  const au = audio();
  au.src = surahUrl(s);
  au.playbackRate = player.rate;
  try { await au.play(); } catch (e) {}
  paintState(); markPlaying(null); showMini();
  updateMediaSession();
}

export function toggle() {
  const au = audio();
  if (!au.src) { playAyah(player.s || 1, player.a || 1); return; }
  if (au.paused) au.play().catch(() => toast(t('listen.error'), 'err')); else au.pause();
}

export function stop() {
  const au = audio(); au.pause(); au.removeAttribute('src'); au.load();
  player.playing = false; markPlaying(null); paintState();
}

function next(delta) {
  if (player.mode === 'surah') { playSurah(clamp(player.s + delta, 1, 114)); return; }
  const su = surah(player.s);
  if (!su) return;
  let a = player.a + delta;
  if (a > su.ayahs.length) { if (player.s < 114) return playAyah(player.s + 1, 1); a = su.ayahs.length; }
  if (a < 1) { if (player.s > 1) { const prev = surah(player.s - 1); return playAyah(player.s - 1, prev.ayahs.length); } a = 1; }
  playAyah(player.s, a);
}

function onEnded() {
  if (player.mode === 'surah') { player.playing = false; paintState(); return; }
  if (player.repeat > 1 && player.loopLeft > 1) {
    player.loopLeft--;
    const au = audio(); au.currentTime = 0; au.play().catch(() => {});
    paintState();
    return;
  }
  player.loopLeft = player.repeat;
  if (!settings.autoNext) { player.playing = false; paintState(); return; }
  const su = surah(player.s);
  if (!su) return;
  if (player.a < su.ayahs.length) playAyah(player.s, player.a + 1);
  else if (player.s < 114) playAyah(player.s + 1, 1);
  else { player.playing = false; paintState(); }
}

function onAudioError() {
  const au = audio();
  player.error = true;
  /* fallback once: per-ayah stream unavailable → play the whole surah */
  if (player.mode === 'ayah' && !player.triedFallback) {
    player.triedFallback = true;
    const s = player.s;
    player.mode = 'surah';
    au.src = surahUrl(s);
    au.playbackRate = player.rate;
    au.play().then(() => { toast(t('listen.retry'), ''); }).catch(() => toast(t('listen.error'), 'err'));
    paintState();
    return;
  }
  toast(t('listen.error'), 'err');
  player.playing = false; paintState();
}

function paintState() {
  const mp = $('#miniplayer');
  if (!mp) return;
  $('#mpPlay').textContent = player.playing ? '⏸' : '▶';
  $('#mpTitle').textContent = surahName(player.s) || '—';
  $('#mpSub').textContent = `${reciter()[settings.lang === 'en' ? 'en' : 'ar']} · ${player.mode === 'ayah' ? t('listen.nowPlaying') + ' ' + num(player.a) : t('listen.playSurah')}`;
  const panel = $('#playerPanel');
  if (panel) paintPanel(panel);
  bus.emit('player', player);
}

function paintProgress() {
  const au = audio();
  const pct = au.duration ? (au.currentTime / au.duration) * 100 : 0;
  const bar = $('#mpBar'); if (bar) bar.style.width = pct.toFixed(1) + '%';
  const seek = $('#pSeek');
  if (seek && document.activeElement !== seek) {
    seek.value = String(au.currentTime || 0);
    seek.max = String(au.duration || 0);
  }
  const cur = $('#pCur'), dur = $('#pDur');
  if (cur) cur.textContent = fmtDur(au.currentTime);
  if (dur) dur.textContent = fmtDur(au.duration);
}

function showMini() { const mp = $('#miniplayer'); if (mp) mp.hidden = false; }

function updateMediaSession() {
  if (!('mediaSession' in navigator)) return;
  try {
    const su = surah(player.s);
    navigator.mediaSession.metadata = new MediaMetadata({
      title: su ? su.name : '', artist: reciter()[settings.lang === 'en' ? 'en' : 'ar'],
      album: 'رَتِّل | RATTIL'
    });
    navigator.mediaSession.setActionHandler('play', () => audio().play());
    navigator.mediaSession.setActionHandler('pause', () => audio().pause());
    navigator.mediaSession.setActionHandler('previoustrack', () => next(-1));
    navigator.mediaSession.setActionHandler('nexttrack', () => next(1));
  } catch {}
}

/* ---------- full player panel used in the Listen view ---------- */
export function playerPanel() {
  const panel = el('div', { class: 'player card', id: 'playerPanel' });
  panel.append(
    el('div', { class: 'p-art' },
      el('div', { class: 'cover' }, '📖'),
      el('div', { class: 'p-meta' }, el('b', { id: 'pTitle' }, '—'), el('small', { id: 'pSub' }, '—'))
    ),
    el('div', { class: 'p-seek' },
      el('input', { type: 'range', id: 'pSeek', min: '0', max: '100', value: '0', 'aria-label': t('listen.nowPlaying') }),
      el('div', { class: 'ptimes' }, el('span', { id: 'pCur' }, '0:00'), el('span', { id: 'pDur' }, '0:00'))
    ),
    el('div', { class: 'p-controls' },
      el('button', { class: 'iconbtn', id: 'pPrev', 'aria-label': 'prev' }, '⏮'),
      el('button', { class: 'iconbtn play', id: 'pPlay', 'aria-label': 'play' }, '▶'),
      el('button', { class: 'iconbtn', id: 'pNext', 'aria-label': 'next' }, '⏭')
    ),
    el('div', { class: 'row', style: { justifyContent: 'center', gap: '8px' } },
      el('span', { class: 'muted small' }, t('listen.speed')),
      ...[0.75, 1, 1.25, 1.5].map(r => el('button', {
        class: 'chip' + (player.rate === r ? ' on' : ''), type: 'button', 'data-rate': String(r)
      }, num(r) + '×'))
    ),
    el('div', { class: 'row', style: { justifyContent: 'center', gap: '8px' } },
      el('span', { class: 'muted small' }, t('listen.repeat')),
      ...[1, 3, 5, 10].map(n => el('button', {
        class: 'chip' + (player.repeat === n ? ' on' : ''), type: 'button', 'data-repeat': String(n)
      }, num(n) + '×'))
    )
  );
  panel.addEventListener('click', e => {
    const rp = e.target.closest('[data-repeat]');
    if (rp) {
      player.repeat = +rp.dataset.repeat; player.loopLeft = player.repeat;
      panel.querySelectorAll('[data-repeat]').forEach(b => b.classList.toggle('on', b === rp));
      return;
    }
    const r = e.target.closest('[data-rate]');
    if (!r) return;
    player.rate = parseFloat(r.dataset.rate);
    audio().playbackRate = player.rate;
    panel.querySelectorAll('[data-rate]').forEach(b => b.classList.toggle('on', b === r));
  });
  panel.querySelector('#pPlay').onclick = toggle;
  panel.querySelector('#pPrev').onclick = () => next(-1);
  panel.querySelector('#pNext').onclick = () => next(1);
  const seek = panel.querySelector('#pSeek');
  seek.addEventListener('input', () => { const au = audio(); if (au.duration) au.currentTime = +seek.value; });
  requestAnimationFrame(() => paintPanel(panel));
  return panel;
}

function paintPanel(panel) {
  const b = panel.querySelector('#pTitle');
  if (b) b.textContent = surahName(player.s) || '—';
  const sub = panel.querySelector('#pSub');
  if (sub) sub.textContent = `${reciter()[settings.lang === 'en' ? 'en' : 'ar']} · ${player.mode === 'ayah' ? t('listen.nowPlaying') + ' ' + num(player.a) : t('listen.playSurah')}`;
  const play = panel.querySelector('#pPlay');
  if (play) play.textContent = player.playing ? '⏸' : '▶';
  paintProgress();
}
