/* رَتِّل — core: storage, settings, i18n, helpers, UI primitives */
const NS = 'rattil.v2.';
export const store = {
  get(k, d) { try { const v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(NS + k); } catch {} },
  has(k) { try { return localStorage.getItem(NS + k) != null; } catch { return false; } }
};

/* ---------- settings ---------- */
const SK = 'settings';
export const settings = Object.assign({
  theme: 'dark', lang: 'ar', quranFont: 30, adhan: false, notify: false,
  wirdTarget: 4, method: 5, reciter: 'alafasy', autoNext: true, tafsir: false, readingMode: false
}, store.get(SK, {}));

export function saveSettings() {
  store.set(SK, settings);
  applyTheme();
  if (document.documentElement.lang !== settings.lang) applyLang();
  bus.emit('settings');
}

export function applyTheme() {
  const mql = window.matchMedia('(prefers-color-scheme: light)');
  const resolved = settings.theme === 'system' ? (mql.matches ? 'light' : 'dark') : settings.theme;
  document.documentElement.dataset.theme = resolved;
  const meta = document.querySelector('meta[name="theme-color"]:not([media])');
  if (meta) meta.setAttribute('content', resolved === 'light' ? '#FBF7EE' : '#0A1714');
}
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (settings.theme === 'system') applyTheme(); });

export function applyLang() {
  document.documentElement.lang = settings.lang;
  document.documentElement.dir = settings.lang === 'ar' ? 'rtl' : 'ltr';
  document.title = t('app.title');
}

/* ---------- user state ---------- */
const STK = 'state';
export const state = Object.assign({
  loc: null, lastRead: null, bookmarks: [], log: {}, adhkar: {}, khatma: { page: 1, startedAt: null }
}, store.get(STK, {}));
export function saveState() { store.set(STK, state); }

/* migrate the old site's keys (loc / adOn / rec / last) once */
export function migrateLegacy() {
  if (store.has('migrated')) return;
  try {
    const oldLoc = JSON.parse(localStorage.getItem('loc') || 'null');
    if (oldLoc && typeof oldLoc.lat === 'number' && !state.loc) state.loc = { lat: oldLoc.lat, lng: oldLoc.lng, acc: null };
    const oldAdhan = JSON.parse(localStorage.getItem('adOn') || 'null');
    if (oldAdhan === true) settings.adhan = true;
    const oldRec = JSON.parse(localStorage.getItem('rec') || 'null');
    const REC_ORDER = ['alafasy', 'basit', 'husary', 'minsh', 'maher'];
    if (typeof oldRec === 'number' && REC_ORDER[oldRec]) settings.reciter = REC_ORDER[oldRec];
    const oldLast = JSON.parse(localStorage.getItem('last') || 'null');
    if (typeof oldLast === 'number' && oldLast >= 1 && oldLast <= 114 && !state.lastRead) state.lastRead = { s: oldLast, a: 1 };
  } catch {}
  saveState(); store.set(SK, settings); store.set('migrated', true);
}

/* ---------- tiny event bus ---------- */
export const bus = {
  m: new Map(),
  on(ev, fn) { (this.m.get(ev) || this.m.set(ev, []).get(ev)).push(fn); return () => this.off(ev, fn); },
  off(ev, fn) { const a = this.m.get(ev); if (a) this.m.set(ev, a.filter(f => f !== fn)); },
  emit(ev, data) { (this.m.get(ev) || []).forEach(fn => { try { fn(data); } catch (e) { console.error(e); } }); }
};

/* ---------- DOM helpers ---------- */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k === 'text') n.textContent = v;
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return n;
}
export const frag = (...kids) => { const f = document.createDocumentFragment(); f.append(...kids.flat().filter(Boolean)); return f; };

export function toast(msg, type = '') {
  const box = $('#toasts'); if (!box) return;
  const t = el('div', { class: 'toast ' + type }, msg);
  box.append(t);
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 320); }, 2400);
}

export function openSheet(title, body) {
  const scrim = $('#scrim'), sheet = $('#sheet');
  $('#sheetTitle').textContent = title || '';
  const bodyEl = $('#sheetBody'); bodyEl.replaceChildren();
  if (typeof body === 'string') bodyEl.append(el('p', { class: 'muted' }, body));
  else bodyEl.append(body);
  scrim.hidden = false; sheet.hidden = false;
  document.body.style.overflow = 'hidden';
  const close = () => closeSheet();
  scrim.onclick = close;
  sheet.dataset.open = '1';
}
export function closeSheet() {
  $('#scrim').hidden = true; $('#sheet').hidden = true;
  document.body.style.overflow = '';
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

/* ---------- formatting ---------- */
const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
export const ar = n => String(n).replace(/\d/g, d => AR_DIGITS[d]);
export const num = n => String(n);
export function pad2(n) { return String(n).padStart(2, '0'); }
export function fmtClock(d) {
  const h = d.getHours(), m = d.getMinutes();
  const suffix = settings.lang === 'ar' ? (h < 12 ? 'ص' : 'م') : (h < 12 ? 'AM' : 'PM');
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${num(h12)}:${num(pad2(m))} ${suffix}`;
}
export function fmtCountdown(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return `${num(pad2(h))}:${num(pad2(m))}:${num(pad2(s))}`;
}
export function fmtDur(sec) {
  if (!isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${num(m)}:${num(pad2(s))}`;
}
export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
export function dayKeyOffset(offset) {
  const d = new Date(); d.setDate(d.getDate() + offset); return todayKey(d);
}
export function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- i18n ---------- */
const DICT = {
  ar: {
    'nf.kicker': 'خطأ ٤٠٤', 'nf.title': 'الصفحة دي مش موجودة', 'nf.links': 'طب تحب تروح فين؟',
    'nf.desc': 'اللينك اللي دخلت عليه مش شغال أو الصفحة اتنقلت لمكان تاني. متقلقش، تقدر توصل للي بتدور عليه من هنا.',
    'nf.home': 'ارجع للرئيسية', 'nf.back': 'ارجع للصفحة اللي فاتت',
    'app.title': 'رَتِّل | RATTIL — قرآن وأذكار ومواقيت الصلاة',
    'nav.home': 'الرئيسية', 'nav.quran': 'المصحف', 'nav.listen': 'الاستماع', 'nav.adhkar': 'الأذكار', 'nav.more': 'المزيد',
    'nav.progress': 'إنجازاتي', 'nav.settings': 'الإعدادات', 'nav.qibla': 'القبلة', 'nav.about': 'عن رَتِّل',
    'home.next': 'المتبقي على', 'home.loading': 'جارٍ تحميل المواقيت…', 'home.locating': 'جارٍ تحديد موقعك…',
    'home.locDenied': 'لم نتمكن من تحديد موقعك', 'home.locExplain': 'نحتاج موقعك لعرض مواقيت الصلاة واتجاه القبلة. اضغط للسماح.',
    'home.allow': 'السماح بالموقع', 'home.retry': 'المحاولة مرة أخرى', 'home.times': 'مواقيت اليوم',
    'home.adhanOn': 'تشغيل الأذان عند دخول الوقت', 'home.testAdhan': 'تجربة الأذان', 'home.relocate': 'تحديث موقعي',
    'home.adhanNote': 'الأذان يعمل ما دام التطبيق مفتوحًا.', 'home.continue': 'تابع القراءة', 'home.daily': 'وردك اليوم',
    'home.method': 'طريقة الحساب: الهيئة المصرية العامة للمساحة', 'home.hijri': 'التاريخ الهجري',
    'prayer.Fajr': 'الفجر', 'prayer.Sunrise': 'الشروق', 'prayer.Dhuhr': 'الظهر', 'prayer.Asr': 'العصر', 'prayer.Maghrib': 'المغرب', 'prayer.Isha': 'العشاء',
    'quran.title': 'المصحف الشريف', 'quran.searchSurah': 'ابحث عن سورة…', 'quran.searchAll': 'ابحث في القرآن كله…',
    'quran.meccan': 'مكية', 'quran.medinan': 'مدنية', 'quran.ayahs': 'آية', 'quran.noResults': 'لا توجد نتائج',
    'quran.searchHint': 'اكتب كلمة أو جزءًا من آية', 'quran.searching': 'جارٍ البحث…', 'quran.results': 'نتيجة',
    'quran.bookmark': 'علامة', 'quran.bookmarked': 'في العلامات', 'quran.tafsir': 'التفسير', 'quran.playAyah': 'استماع',
    'quran.copy': 'نسخ', 'quran.copied': 'تم النسخ', 'quran.readingMode': 'وضع القراءة', 'quran.fontUp': 'تكبير الخط',
    'quran.fontDown': 'تصغير الخط', 'quran.prev': 'السورة السابقة', 'quran.next': 'السورة التالية',
    'quran.loadError': 'تعذر تحميل النص — تأكد من الاتصال', 'quran.tafsirError': 'تعذر تحميل التفسير',
    'quran.lastRead': 'آخر موضع', 'quran.jump': 'اذهب', 'quran.page': 'صفحة', 'quran.juz': 'جزء',
    'listen.title': 'الاستماع والتلاوة', 'listen.reciter': 'القارئ', 'listen.surah': 'السورة',
    'listen.playSurah': 'استماع للسورة', 'listen.playAyah': 'استماع للآية', 'listen.stop': 'إيقاف',
    'listen.speed': 'السرعة', 'listen.autoNext': 'الانتقال التلقائي بين الآيات', 'listen.error': 'تعذر تشغيل الصوت',
    'listen.retry': 'إعادة المحاولة', 'listen.nowPlaying': 'يُتلى الآن', 'listen.noAudio': 'لا يوجد صوت',
    'adhkar.title': 'الأذكار', 'adhkar.morning': 'الصباح والمساء', 'adhkar.prayer': 'بعد الصلاة',
    'adhkar.food': 'قبل الطعام', 'adhkar.afterFood': 'بعد الطعام', 'adhkar.travel': 'السفر',
    'adhkar.mosqueIn': 'دخول المسجد', 'adhkar.mosqueOut': 'الخروج من المسجد', 'adhkar.wudu': 'بعد الوضوء', 'adhkar.sneeze': 'العطاس',
    'adhkar.sleep': 'النوم', 'adhkar.wake': 'الاستيقاظ', 'adhkar.tasbih': 'مسبحة', 'adhkar.done': 'تم',
    'adhkar.reset': 'تصفير', 'adhkar.resetCat': 'تصفير القسم', 'adhkar.remaining': 'المتبقي',
    'adhkar.completed': 'أتممت أذكار هذا القسم',
    'qibla.title': 'اتجاه القبلة', 'qibla.enable': 'تفعيل البوصلة', 'qibla.enabled': 'البوصلة تعمل',
    'qibla.deg': 'درجة من الشمال', 'qibla.hint': 'وجّه أعلى الهاتف حتى يتحول الإطار للأخضر. ابتعد عن المعادن والمغناطيس.',
    'qibla.unsupported': 'جهازك لا يدعم البوصلة — استخدم الدرجة أعلاه بالبوصلة العادية',
    'qibla.aligned': 'أنت في اتجاه القبلة',
    'progress.title': 'إنجازاتي', 'progress.wird': 'ورد اليوم', 'progress.target': 'الهدف اليومي',
    'progress.pages': 'صفحة', 'progress.add': 'أضف', 'progress.today': 'اليوم', 'progress.week': 'آخر ٧ أيام',
    'progress.month': 'هذا الشهر', 'progress.khatma': 'ختمة القرآن', 'progress.streak': 'أيام متتالية',
    'progress.total': 'إجمالي الصفحات', 'progress.position': 'موضعك الحالي', 'progress.restart': 'ابدأ ختمة جديدة',
    'progress.encourage': 'استمر على وتيرة هادئة، والقليل الدائم خير من الكثير المنقطع.',
    'progress.auto': 'حدّث حسب موضعي', 'progress.autoDone': 'تم تحديث الورد من موضعك',
    'settings.title': 'الإعدادات', 'settings.theme': 'المظهر', 'settings.dark': 'ليلي', 'settings.light': 'نهاري', 'settings.system': 'حسب النظام',
    'settings.font': 'حجم خط المصحف', 'settings.notify': 'التنبيهات', 'settings.notifyOn': 'تنبيه عند دخول وقت الصلاة',
    'settings.notifyNote': 'يعمل التنبيه والتطبيق مفتوح أو مثبَّت على الشاشة.',
    'settings.adhan': 'الأذان', 'settings.adhanOn': 'تشغيل الأذان تلقائيًا', 'settings.lang': 'اللغة',
    'settings.wird': 'هدف الورد اليومي', 'settings.method': 'طريقة حساب المواقيت', 'settings.reset': 'تصفير البيانات',
    'settings.resetNote': 'يحذف العلامات والورد والتقدم من هذا الجهاز.', 'settings.resetConfirm': 'هل تريد تصفير بياناتك؟',
    'settings.install': 'تثبيت التطبيق', 'settings.installNote': 'ثبّت رَتِّل على شاشتك للوصول السريع والعمل دون إنترنت.',
    'settings.installed': 'التطبيق مثبّت بالفعل', 'settings.about': 'عن رَتِّل', 'settings.version': 'الإصدار',
    'settings.saved': 'تم الحفظ', 'settings.data': 'بياناتك', 'settings.offline': 'متاح دون إنترنت',
    'common.cancel': 'إلغاء', 'common.confirm': 'تأكيد', 'common.close': 'إغلاق', 'common.save': 'حفظ',
    'common.offline': 'أنت دون اتصال — بعض المزايا تحتاج الإنترنت', 'common.error': 'حدث خطأ',
    'nav.hadith': 'الأحاديث', 'nav.duas': 'الأدعية', 'nav.names': 'أسماء الله الحسنى', 'nav.calendar': 'التقويم والمناسبات',
    'nav.ramadan': 'إمساكية رمضان', 'nav.deeds': 'الاستغفار والعمل الصالح',
    'names.title': 'أسماء الله الحسنى', 'names.search': 'ابحث في الأسماء أو المعاني…',
    'names.source': 'المعاني مختصرة من كتاب «أسماء الله الحسنى» للشيخ سعيد بن علي بن وهف القحطاني.',
    'calendar.title': 'التقويم الهجري', 'calendar.occasions': 'المناسبات الإسلامية القادمة',
    'calendar.note': 'التواريخ محسوبة من التقويم الهجري (أم القرى) عبر aladhan.com، وقد تختلف يومًا حسب رؤية الهلال.',
    'ramadan.title': 'إمساكية رمضان', 'ramadan.note': 'محسوبة من مواقيت موقعك الفعلية.',
    'deeds.title': 'الاستغفار والعمل الصالح', 'deeds.istighfar': 'استغفار اليوم',
    'deeds.daily': 'أعمال اليوم', 'deeds.note': 'تذكيرات لطيفة تُحفظ على جهازك فقط — ليست حسابًا لحسناتك.',
    'deeds.encourage': 'أحب الأعمال إلى الله أدومها وإن قل.',
    'deed.sadaqah': 'تصدّقت اليوم ولو بالقليل', 'deed.parents': 'وصلت والديك',
    'deed.kind': 'كلمة طيبة أو ابتسامة', 'deed.help': 'أعنت أحدًا في حاجة',
    'deed.smile': 'أزلت أذى عن الطريق', 'deed.dua': 'دعوت لغيرك بظهر الغيب',
    'deed.forgive': 'سامحت من أساء إليك', 'deed.neighbor': 'تفقدت جارًا أو قريبًا',
    'hijri.newyear': 'رأس السنة الهجرية', 'hijri.ashura': 'يوم عاشوراء', 'hijri.mawlid': 'المولد النبوي',
    'hijri.isra': 'الإسراء والمعراج', 'hijri.shaban': 'ليلة النصف من شعبان', 'hijri.ramadan': 'أول رمضان',
    'hijri.qadr': 'ليلة القدر (المرجّحة)', 'hijri.fitr': 'عيد الفطر', 'hijri.arafah': 'يوم عرفة', 'hijri.adha': 'عيد الأضحى',
    'listen.repeat': 'تكرار الآية',
    'home.dailyAyah': 'آية اليوم', 'home.dailyHadith': 'حديث اليوم', 'home.sections': 'الأقسام',
    'hadith.title': 'الأحاديث النبوية', 'hadith.all': 'من الأحاديث', 'hadith.source': 'المصدر: صحيح البخاري وصحيح مسلم (نص عربي كامل بأرقام الأحاديث).',
    'duas.title': 'الأدعية', 'duas.source': 'المصدر: حصن المسلم.',
    'about.text': 'رَتِّل مشروع يهدف إلى جعل القرآن الكريم والأذكار والعبادات اليومية أقرب إلى كل مسلم، من خلال تجربة رقمية بسيطة ومتكاملة.',
    'about.source': 'النص القرآني: مصحف التنزيل بالرسم العثماني (tanzil.net) — دون أي تعديل.',
    'about.audio': 'التلاوات: everyayah.com و mp3quran.net. المواقيت: aladhan.com. التفسير: التفسير الميسر.'
  },
  en: {
    'nf.kicker': 'Error 404', 'nf.title': 'This page does not exist', 'nf.links': 'Where would you like to go?',
    'nf.desc': 'The link you followed is broken or the page moved somewhere else. No worries, you can get where you were going from here.',
    'nf.home': 'Back to home', 'nf.back': 'Go back to the previous page',
    'app.title': 'RATTIL — Quran, Adhkar & Prayer Times',
    'nav.home': 'Home', 'nav.quran': 'Quran', 'nav.listen': 'Listen', 'nav.adhkar': 'Adhkar', 'nav.more': 'More',
    'nav.progress': 'Progress', 'nav.settings': 'Settings', 'nav.qibla': 'Qibla', 'nav.about': 'About',
    'home.next': 'Time left to', 'home.loading': 'Loading prayer times…', 'home.locating': 'Locating you…',
    'home.locDenied': 'We could not get your location', 'home.locExplain': 'We need your location for prayer times and qibla. Tap to allow.',
    'home.allow': 'Allow location', 'home.retry': 'Try again', 'home.times': "Today's times",
    'home.adhanOn': 'Play adhan at prayer time', 'home.testAdhan': 'Test adhan', 'home.relocate': 'Update location',
    'home.adhanNote': 'The adhan plays while the app is open.', 'home.continue': 'Continue reading', 'home.daily': 'Your daily wird',
    'home.method': 'Method: Egyptian General Authority of Survey', 'home.hijri': 'Hijri date',
    'prayer.Fajr': 'Fajr', 'prayer.Sunrise': 'Sunrise', 'prayer.Dhuhr': 'Dhuhr', 'prayer.Asr': 'Asr', 'prayer.Maghrib': 'Maghrib', 'prayer.Isha': 'Isha',
    'quran.title': 'The Holy Quran', 'quran.searchSurah': 'Search a surah…', 'quran.searchAll': 'Search the whole Quran…',
    'quran.meccan': 'Meccan', 'quran.medinan': 'Medinan', 'quran.ayahs': 'verses', 'quran.noResults': 'No results',
    'quran.searchHint': 'Type a word or part of a verse', 'quran.searching': 'Searching…', 'quran.results': 'results',
    'quran.bookmark': 'Bookmark', 'quran.bookmarked': 'Bookmarked', 'quran.tafsir': 'Tafsir', 'quran.playAyah': 'Play',
    'quran.copy': 'Copy', 'quran.copied': 'Copied', 'quran.readingMode': 'Reading mode', 'quran.fontUp': 'Larger text',
    'quran.fontDown': 'Smaller text', 'quran.prev': 'Previous surah', 'quran.next': 'Next surah',
    'quran.loadError': 'Could not load the text — check your connection', 'quran.tafsirError': 'Could not load tafsir',
    'quran.lastRead': 'Last position', 'quran.jump': 'Go', 'quran.page': 'page', 'quran.juz': 'juz',
    'listen.title': 'Listening', 'listen.reciter': 'Reciter', 'listen.surah': 'Surah',
    'listen.playSurah': 'Play surah', 'listen.playAyah': 'Play verse', 'listen.stop': 'Stop',
    'listen.speed': 'Speed', 'listen.autoNext': 'Auto-advance between verses', 'listen.error': 'Could not play audio',
    'listen.retry': 'Retry', 'listen.nowPlaying': 'Now playing', 'listen.noAudio': 'No audio',
    'adhkar.title': 'Adhkar', 'adhkar.morning': 'Morning & evening', 'adhkar.prayer': 'After prayer',
    'adhkar.food': 'Before food', 'adhkar.afterFood': 'After food', 'adhkar.travel': 'Travel',
    'adhkar.mosqueIn': 'Entering the mosque', 'adhkar.mosqueOut': 'Leaving the mosque', 'adhkar.wudu': 'After wudu', 'adhkar.sneeze': 'Sneezing',
    'adhkar.sleep': 'Sleep', 'adhkar.wake': 'Waking', 'adhkar.tasbih': 'Tasbih', 'adhkar.done': 'Done',
    'adhkar.reset': 'Reset', 'adhkar.resetCat': 'Reset section', 'adhkar.remaining': 'left',
    'adhkar.completed': 'You finished this section',
    'qibla.title': 'Qibla direction', 'qibla.enable': 'Enable compass', 'qibla.enabled': 'Compass active',
    'qibla.deg': 'degrees from north', 'qibla.hint': 'Point the top of the phone until the ring turns green. Keep away from metal.',
    'qibla.unsupported': 'No compass on this device — use the bearing above with a normal compass',
    'qibla.aligned': 'You are facing the qibla',
    'progress.title': 'My progress', 'progress.wird': "Today's wird", 'progress.target': 'Daily target',
    'progress.pages': 'pages', 'progress.add': 'Add', 'progress.today': 'Today', 'progress.week': 'Last 7 days',
    'progress.month': 'This month', 'progress.khatma': 'Khatma progress', 'progress.streak': 'Day streak',
    'progress.total': 'Total pages', 'progress.position': 'Current position', 'progress.restart': 'Start a new khatma',
    'progress.encourage': 'Keep a calm pace — a little that lasts beats a lot that stops.',
    'progress.auto': 'Sync with my position', 'progress.autoDone': 'Wird updated from your position',
    'settings.title': 'Settings', 'settings.theme': 'Theme', 'settings.dark': 'Dark', 'settings.light': 'Light', 'settings.system': 'System',
    'settings.font': 'Quran font size', 'settings.notify': 'Notifications', 'settings.notifyOn': 'Notify at prayer time',
    'settings.notifyNote': 'Works while the app is open or installed.',
    'settings.adhan': 'Adhan', 'settings.adhanOn': 'Play adhan automatically', 'settings.lang': 'Language',
    'settings.wird': 'Daily wird target', 'settings.method': 'Calculation method', 'settings.reset': 'Reset data',
    'settings.resetNote': 'Removes bookmarks, wird and progress from this device.', 'settings.resetConfirm': 'Reset your data?',
    'settings.install': 'Install app', 'settings.installNote': 'Install RATTIL for quick access and offline use.',
    'settings.installed': 'Already installed', 'settings.about': 'About RATTIL', 'settings.version': 'Version',
    'settings.saved': 'Saved', 'settings.data': 'Your data', 'settings.offline': 'Works offline',
    'common.cancel': 'Cancel', 'common.confirm': 'Confirm', 'common.close': 'Close', 'common.save': 'Save',
    'common.offline': 'You are offline — some features need internet', 'common.error': 'Something went wrong',
    'nav.hadith': 'Hadith', 'nav.duas': 'Duas', 'nav.names': 'Names of Allah', 'nav.calendar': 'Calendar',
    'nav.ramadan': 'Ramadan timetable', 'nav.deeds': 'Istighfar & good deeds',
    'names.title': 'Names of Allah', 'names.search': 'Search names or meanings…',
    'names.source': 'Meanings abridged from Sheikh Saeed Al-Qahtani\'s book on the names of Allah.',
    'calendar.title': 'Hijri calendar', 'calendar.occasions': 'Upcoming Islamic dates',
    'calendar.note': 'Dates computed from the Hijri (Umm al-Qura) calendar via aladhan.com; they can differ by a day with moon sighting.',
    'ramadan.title': 'Ramadan timetable', 'ramadan.note': 'Computed from the real prayer times for your location.',
    'deeds.title': 'Istighfar & good deeds', 'deeds.istighfar': 'Istighfar today',
    'deeds.daily': 'Today\'s deeds', 'deeds.note': 'Gentle reminders kept on your device only — not a count of rewards.',
    'deeds.encourage': 'The deeds most loved by Allah are those done regularly, even if small.',
    'deed.sadaqah': 'Gave charity today, even a little', 'deed.parents': 'Checked on your parents',
    'deed.kind': 'A kind word or a smile', 'deed.help': 'Helped someone in need',
    'deed.smile': 'Removed something harmful from the way', 'deed.dua': 'Made dua for someone behind their back',
    'deed.forgive': 'Forgave someone who wronged you', 'deed.neighbor': 'Visited a neighbour or relative',
    'hijri.newyear': 'Hijri new year', 'hijri.ashura': 'Ashura', 'hijri.mawlid': 'Mawlid',
    'hijri.isra': 'Isra & Mi\'raj', 'hijri.shaban': 'Mid-Sha\'ban', 'hijri.ramadan': 'First of Ramadan',
    'hijri.qadr': 'Laylat al-Qadr (likely)', 'hijri.fitr': 'Eid al-Fitr', 'hijri.arafah': 'Day of Arafah', 'hijri.adha': 'Eid al-Adha',
    'listen.repeat': 'Repeat verse',
    'home.dailyAyah': 'Verse of the day', 'home.dailyHadith': 'Hadith of the day', 'home.sections': 'Sections',
    'hadith.title': 'Prophetic hadith', 'hadith.all': 'From the collections', 'hadith.source': 'Source: Sahih al-Bukhari and Sahih Muslim (full Arabic text with hadith numbers).',
    'duas.title': 'Duas', 'duas.source': 'Source: Hisn al-Muslim.',
    'about.text': 'RATTIL aims to bring the Quran, adhkar and daily worship closer to every Muslim through a simple, complete digital experience.',
    'about.source': 'Quran text: Tanzil Uthmani (tanzil.net), unmodified.',
    'about.audio': 'Audio: everyayah.com and mp3quran.net. Times: aladhan.com. Tafsir: Muyassar.'
  }
};
export function t(key) {
  const lang = settings.lang === 'en' ? 'en' : 'ar';
  return (DICT[lang] && DICT[lang][key]) || DICT.ar[key] || key;
}
export function isAr() { return settings.lang !== 'en'; }
