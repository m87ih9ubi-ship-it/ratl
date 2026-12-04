# رَتـل

موقع ثابت (Static) بدون بناء — يعمل على Vercel مباشرة.

## النشر
1. ارفع مجلد `ratl` على GitHub، ثم من Vercel: **Add New → Project → Import**
   (Framework Preset: **Other**، اترك Build Command فارغًا، Output Directory فارغًا).
2. أو من الطرفية داخل المجلد: `npx vercel --prod`

## مصادر البيانات (من المتصفح مباشرة)
- النص والتفسير الميسر: api.alquran.cloud
- القراء والتلاوات: mp3quran.net
- المواقيت: api.aladhan.com (طريقة الهيئة المصرية)
- الأذان: cdn.aladhan.com/audio/adhans/a1.mp3 (غيّر الرابط في وسم `#adh` لو أردت صوتًا آخر)
