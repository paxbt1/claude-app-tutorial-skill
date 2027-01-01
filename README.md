# app-tutorial

A Claude Code skill that records web app walkthroughs with Playwright and turns them into Persian (RTL) tutorial videos with Remotion. You supply the voiceover; no TTS is ever generated.

<div dir="rtl">

## این مهارت چه می‌کند؟

به Claude Code می‌گویید کدام برنامه و کدام مراحل را آموزش دهد. مهارت مراحل را در مرورگر ضبط می‌کند، متن گویندگی فارسی می‌نویسد و بعد از اینکه صدای خودتان را اضافه کردید، ویدیوی نهایی را می‌سازد:

- ویدیوی 1080p با زوم نرم روی محل کار و حلقهٔ نمایش کلیک
- زیرنویس و بج‌های فارسی راست‌به‌چپ، با چینش درست کلمات انگلیسی
- افکت‌های صوتی ملایم کلیک، زوم، بج و پایان
- هماهنگ شدن خودکار سرعت تصویر با طول صدای شما
- فایل زیرنویس جداگانهٔ `SRT`

**این مهارت هیچ صدایی تولید نمی‌کند.** گویندگی را همیشه خودتان می‌سازید یا ضبط می‌کنید.

## روند کار

| مرحله | چه کسی | نتیجه |
| --- | --- | --- |
| فاز ۱ | Claude | ضبط صفحه و متن گویندگی |
| ساخت صدا | شما | `01.wav`، `02.wav` و … |
| فاز ۲ | Claude | پیش‌نمایش، سپس ویدیو و زیرنویس |

## پیش‌نیازها

| ابزار | توضیح |
| --- | --- |
| Claude Code | برای اجرای مهارت |
| Node.js و npm | با نسخهٔ 24 تست شده |
| FFmpeg و ffprobe | باید در `PATH` باشند |
| یک پروژهٔ Remotion | با نسخهٔ 4.0.550 تست شده؛ بستهٔ `@remotion/media` لازم است |
| Playwright و Chromium | با نسخهٔ 1.65.2 تست شده |
| faster-whisper | اختیاری؛ فقط برای وقتی که کل صدا در یک فایل است |

اگر پروژهٔ Remotion ندارید، یکی بسازید:

</div>

```bash
npx create-video@latest
```

<div dir="rtl">

اگر در پروژه‌تان Playwright ندارید، داخل پوشهٔ پروژه اجرا کنید:

</div>

```bash
npm install -D playwright
```

```bash
npx playwright install chromium
```

<div dir="rtl">

## نصب مهارت

این دستور در Linux، macOS و PowerShell ویندوز کار می‌کند:

</div>

```bash
git clone https://github.com/paxbt1/claude-app-tutorial-skill.git "$HOME/.claude/skills/app-tutorial"
```

<div dir="rtl">

بعد Claude Code را باز کنید و `/app-tutorial` را بنویسید. اگر در فهرست نبود، Claude Code را یک بار ببندید و باز کنید.

برای به‌روزرسانی:

</div>

```bash
git -C "$HOME/.claude/skills/app-tutorial" pull --rebase --autostash
```

<div dir="rtl">

## شروع سریع

Claude Code را **داخل پوشهٔ پروژهٔ Remotion** باز کنید.

### ۱. فاز ۱: ضبط و متن گویندگی

آدرس، نام کوتاه آموزش (slug، با حروف انگلیسی) و مراحل را بنویسید:

</div>

```text
/app-tutorial فاز ۱ را برای آدرس https://app.example.com با slug «my-first-tutorial» اجرا کن؛ مراحل: ورود به داشبورد، ساخت پروژهٔ جدید، ذخیره
```

<div dir="rtl">

مهارت اول همهٔ مراحل را آزمایشی اجرا می‌کند و بعد ضبط اصلی را می‌گیرد. در پایان این فایل‌ها آماده‌اند و مهارت منتظر شما می‌ماند:

- `tutorials/my-first-tutorial/narration.md`: متن گویندگی
- `tutorials/my-first-tutorial/narration-segments.json`: اطلاعات بخش‌ها
- `tutorials/my-first-tutorial/raw/recording.mp4`: ویدیوی خام

> **توجه:** اجرای آزمایشی و ضبط، مراحل را واقعاً در برنامه انجام می‌دهند. از حساب آزمایشی استفاده کنید تا دادهٔ واقعی ساخته، ارسال یا حذف نشود.

### ۲. ساخت صدا

متن هر بخش را از `narration.md` بردارید، صدایش را بسازید و در پوشهٔ `tutorials/my-first-tutorial/audio/` بگذارید. یکی از این دو حالت را انتخاب کنید:

| حالت | نام فایل‌ها | توضیح |
| --- | --- | --- |
| یک فایل برای هر بخش (پیشنهادی) | `01.wav`، `02.wav`، `03.wav` و … | دقیق‌تر و ساده‌تر |
| یک فایل برای کل متن | `full.wav` | به faster-whisper یا زمان شروع و پایان هر بخش نیاز دارد |

فرمت‌های `wav`، `mp3`، `m4a`، `ogg` و `flac` پذیرفته می‌شوند.

### ۳. فاز ۲: ساخت ویدیو

</div>

```text
/app-tutorial فایل‌های صوتی آماده‌اند؛ فاز ۲ را برای «my-first-tutorial» اجرا کن و قبل از رندر نهایی پیش‌نمایش را نشانم بده
```

<div dir="rtl">

پیش‌نمایش را ببینید، اصلاحات را بگویید و بعد رندر نهایی را بخواهید:

</div>

```text
پیش‌نمایش خوب است؛ رندر نهایی را بگیر
```

<div dir="rtl">

خروجی نهایی:

- `tutorials/my-first-tutorial/out/final.mp4`
- `tutorials/my-first-tutorial/out/subtitles.srt`

## برنامه‌هایی که به ورود نیاز دارند

مهارت رمز را جلوی دوربین تایپ نمی‌کند. خودتان یک بار وارد شوید تا نشست ورود ذخیره شود. این دستور مرورگری باز می‌کند؛ وارد حسابتان شوید و پنجره را ببندید:

</div>

```bash
npx playwright open --save-storage=tutorials/my-first-tutorial/auth/storage-state.json https://app.example.com
```

<div dir="rtl">

بعد در فاز ۱ بگویید:

</div>

```text
/app-tutorial فاز ۱ را با نشست ورود ذخیره‌شده در tutorials/my-first-tutorial/auth/storage-state.json اجرا کن
```

<div dir="rtl">

> **مهم:** این فایل مثل رمز عبور است و هر کسی آن را داشته باشد می‌تواند وارد حساب شما شود. مسیر `tutorials/*/auth/` را به `.gitignore` **پروژهٔ خودتان** اضافه کنید.

## دستورهای کاربردی

هر کدام را می‌توانید با کلمات خودتان هم بنویسید.

| کار | نمونهٔ درخواست |
| --- | --- |
| تغییر فونت | `با فونت وزیر بساز` |
| اصلاح در زمان مشخص | `در ثانیهٔ 12 زوم را کمتر کن` |
| تغییر متن بج | `بج بخش 02 را به «ساخت پروژه» تغییر بده` |
| جابه‌جایی بج | `بج بخش 03 روی دکمه افتاده؛ پایین‌تر ببرش` |
| تغییر زیرنویس | `فونت زیرنویس را کمی بزرگ‌تر کن` |
| ضبط دوباره | `فقط ضبط را دوباره بگیر و روی دکمهٔ ذخیره بیشتر مکث کن` |
| رندر بدون توقف | `فاز ۲ را اجرا کن و بدون پیش‌نمایش رندر نهایی بگیر` |
| ذخیرهٔ سلیقه | `این را برای همهٔ آموزش‌های بعدی ذخیره کن: زوم بیشتر از 1.4 نباشد` |

سلیقه‌های ذخیره‌شده در بخش Learned Preferences فایل `SKILL.md` می‌مانند و در آموزش‌های بعدی رعایت می‌شوند.

## فونت‌ها

| نام | در این ریپازیتوری | توضیح |
| --- | --- | --- |
| `vazirmatn` | بله | پیش‌فرض |
| `vazir` | بله | با گفتن «فونت وزیر» |
| `yekan-bakh` | خیر | فونت تجاری؛ اگر اضافه شود، پیش‌فرض می‌شود |

برای استفاده از یکان بخ، مجوزش را از [فونت ایران](https://fontiran.com) بگیرید و این دو فایل را از نسخهٔ NoEn با همین نام در پوشهٔ `assets/fonts/` مهارت بگذارید:

- `YekanBakhNoEn-SemiBold.woff2`
- `YekanBakhNoEn-Bold.woff2`

این فایل‌ها در `.gitignore` هستند و منتشر نمی‌شوند.

## هماهنگی صدا و تصویر

| وضعیت | کاری که انجام می‌شود |
| --- | --- |
| صدا کوتاه‌تر از تصویر | انتهای بی‌حرکت تصویر بریده می‌شود و سرعت حداکثر به 1.15 برابر می‌رسد |
| صدا بلندتر از تصویر | سرعت حداقل به 0.78 برابر می‌رسد و بعد آخرین فریم ثابت می‌ماند |

صدای شما هیچ‌وقت بریده نمی‌شود. برای بهترین نتیجه، هر بخش را نزدیک به «حداکثر مدت پیشنهادی» در `narration.md` نگه دارید.

## اجرای دستی اسکریپت‌ها

معمولاً لازم نیست، چون Claude خودش آن‌ها را اجرا می‌کند. اگر خواستید، از پوشهٔ پروژهٔ Remotion و به این ترتیب اجرا کنید.

فقط فاز ۱، بعد از اینکه `record.mjs` ساخته شد؛ اول آزمایشی و بعد ضبط اصلی:

</div>

```bash
node tutorials/my-first-tutorial/record.mjs --dry-run
```

```bash
node tutorials/my-first-tutorial/record.mjs
```

<div dir="rtl">

اندازه‌گیری فایل‌های صوتی:

</div>

```bash
node "$HOME/.claude/skills/app-tutorial/scripts/build-audio-manifest.mjs" tutorials/my-first-tutorial
```

<div dir="rtl">

محاسبهٔ هماهنگی صدا و تصویر:

</div>

```bash
node "$HOME/.claude/skills/app-tutorial/scripts/sync-plan.mjs" tutorials/my-first-tutorial
```

<div dir="rtl">

ساخت فایل زیرنویس از `captions.json`:

</div>

```bash
node "$HOME/.claude/skills/app-tutorial/scripts/generate-srt.mjs" tutorials/my-first-tutorial
```

<div dir="rtl">

باز کردن پیش‌نمایش:

</div>

```bash
npx remotion studio
```

<div dir="rtl">

## رفع مشکل

| مشکل | راه‌حل |
| --- | --- |
| `/app-tutorial` در فهرست نیست | مسیر `~/.claude/skills/app-tutorial/SKILL.md` را بررسی کنید و Claude Code را دوباره باز کنید |
| `ffprobe was not found` | FFmpeg را نصب و به `PATH` اضافه کنید |
| `Playwright was not found` | Playwright را در پروژه نصب کنید، یا متغیر `PLAYWRIGHT_MODULE` را روی پوشهٔ `node_modules/playwright` یک نصب دیگر بگذارید |
| `Executable doesn't exist` | دستور `npx playwright install chromium` را در همان پروژه اجرا کنید |
| `is a password field` | از نشست ورود ذخیره‌شده استفاده کنید؛ تایپ رمز عمداً بسته است |
| `segment 01 has two files` | برای هر شماره فقط یک فایل صوتی نگه دارید |
| `single_file mode needs audio-splits.json` | برای هر بخش فایل جدا بگذارید، یا زمان شروع و پایان بخش‌ها را به Claude بگویید |
| تصویر در انتهای یک بخش زیاد ثابت می‌ماند | صدای آن بخش بلند است؛ متن را کوتاه‌تر کنید یا ضبط طولانی‌تری بگیرید |
| رندر با خطای 404 فونت متوقف می‌شود | فایل‌های فونت را از `assets/fonts/` به `public/tutorials/<slug>/fonts/` کپی کنید |

## ساختار مهارت

</div>

```text
app-tutorial/
  SKILL.md       instructions for Claude
  assets/fonts/  Vazirmatn, Vazir and their licences
  assets/sfx/    click, pop, whoosh, done
  templates/     Remotion components and narration templates
  scripts/       Node helper scripts, no dependencies
```

<div dir="rtl">

## مجوز فونت‌ها

- وزیرمتن: [SIL Open Font License 1.1](assets/fonts/LICENSE-Vazirmatn-OFL.txt)
- وزیر: [متن مجوز](assets/fonts/LICENSE-Vazir.txt)

خود Remotion هم مجوز جداگانه‌ای دارد و برای بعضی شرکت‌ها پولی است. قبل از استفادهٔ تجاری [شرایط آن](https://www.remotion.dev/license) را ببینید.

</div>
