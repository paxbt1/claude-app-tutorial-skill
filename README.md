# app-tutorial

A Claude Code skill that records web app walkthroughs with Playwright and turns them into Persian (RTL) tutorial videos with Remotion. You supply the voiceover; no TTS is ever generated.

<div dir="rtl">

## این مهارت چه می‌کند؟

به Claude Code می‌گویید کدام برنامه و کدام مراحل را آموزش دهد. مهارت مراحل را در مرورگر ضبط می‌کند، متن گویندگی فارسی می‌نویسد و بعد از اینکه صدای خودتان را اضافه کردید، ویدیوی نهایی را می‌سازد:

- ویدیوی 1080p با زوم نرم روی محل کار و حلقهٔ نمایش کلیک
- زیرنویس و بج‌های فارسی راست‌به‌چپ، با چینش درست کلمات انگلیسی
- افکت‌های صوتی ملایم کلیک، زوم، بج و پایان
- هماهنگ شدن خودکار سرعت تصویر با طول صدای شما
- فایل زیرنویس جداگانهٔ <span dir="ltr">`SRT`</span>

**این مهارت هیچ صدایی تولید نمی‌کند.** گویندگی را همیشه خودتان می‌سازید یا ضبط می‌کنید.

## روند کار

| مرحله | چه کسی | نتیجه |
| --- | --- | --- |
| فاز ۱ | Claude | ضبط صفحه و متن گویندگی |
| ساخت صدا | شما | <span dir="ltr">`01.wav`</span>، <span dir="ltr">`02.wav`</span> و … |
| فاز ۲ | Claude | پیش‌نمایش، سپس ویدیو و زیرنویس |

## پیش‌نیازها

| ابزار | توضیح |
| --- | --- |
| Claude Code | برای اجرای مهارت |
| Node.js و npm | با نسخهٔ 24 تست شده |
| FFmpeg و ffprobe | باید در <span dir="ltr">`PATH`</span> باشند |
| یک پروژهٔ Remotion | با نسخهٔ 4.0.550 تست شده؛ بستهٔ <span dir="ltr">`@remotion/media`</span> لازم است |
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

بعد Claude Code را باز کنید و <span dir="ltr">`/app-tutorial`</span> را بنویسید. اگر در فهرست نبود، Claude Code را یک بار ببندید و باز کنید.

برای به‌روزرسانی:

</div>

```bash
git -C "$HOME/.claude/skills/app-tutorial" pull --rebase --autostash
```

<div dir="rtl">

## شروع سریع

ابتدا Claude Code را **داخل پوشهٔ پروژهٔ Remotion** باز کنید.

### ۱. فاز ۱: ضبط و متن گویندگی

آدرس، نام کوتاه آموزش (slug، با حروف انگلیسی) و مراحل را بنویسید:

</div>

```text
/app-tutorial فاز ۱ را اجرا کن
url: https://app.example.com
slug: my-first-tutorial
مراحل: ورود به داشبورد، ساخت پروژهٔ جدید، ذخیره
```

<div dir="rtl">

مهارت اول همهٔ مراحل را آزمایشی اجرا می‌کند و بعد ضبط اصلی را می‌گیرد. در پایان این فایل‌ها آماده‌اند و مهارت منتظر شما می‌ماند:

- متن گویندگی: <span dir="ltr">`tutorials/my-first-tutorial/narration.md`</span>
- اطلاعات بخش‌ها: <span dir="ltr">`tutorials/my-first-tutorial/narration-segments.json`</span>
- ویدیوی خام: <span dir="ltr">`tutorials/my-first-tutorial/raw/recording.mp4`</span>

> **توجه:** اجرای آزمایشی و ضبط، مراحل را واقعاً در برنامه انجام می‌دهند. از حساب آزمایشی استفاده کنید تا دادهٔ واقعی ساخته، ارسال یا حذف نشود.

### ۲. ساخت صدا

متن هر بخش را از <span dir="ltr">`narration.md`</span> بردارید، صدایش را بسازید و در پوشهٔ <span dir="ltr">`tutorials/my-first-tutorial/audio/`</span> بگذارید. یکی از این دو حالت را انتخاب کنید:

| حالت | نام فایل‌ها | توضیح |
| --- | --- | --- |
| یک فایل برای هر بخش (پیشنهادی) | <span dir="ltr">`01.wav`</span>، <span dir="ltr">`02.wav`</span>، <span dir="ltr">`03.wav`</span> و … | دقیق‌تر و ساده‌تر |
| یک فایل برای کل متن | <span dir="ltr">`full.wav`</span> | به faster-whisper یا زمان شروع و پایان هر بخش نیاز دارد |

فرمت‌های <span dir="ltr">`wav`</span>، <span dir="ltr">`mp3`</span>، <span dir="ltr">`m4a`</span>، <span dir="ltr">`ogg`</span> و <span dir="ltr">`flac`</span> پذیرفته می‌شوند.

### ۳. فاز ۲: ساخت ویدیو

</div>

```text
/app-tutorial فاز ۲ را اجرا کن
slug: my-first-tutorial
فایل‌های صوتی آماده‌اند. قبل از رندر نهایی پیش‌نمایش را نشانم بده
```

<div dir="rtl">

پیش‌نمایش را ببینید، اصلاحات را بگویید و بعد رندر نهایی را بخواهید:

</div>

```text
پیش‌نمایش خوب است؛ رندر نهایی را بگیر
```

<div dir="rtl">

خروجی نهایی:

- ویدیو: <span dir="ltr">`tutorials/my-first-tutorial/out/final.mp4`</span>
- زیرنویس: <span dir="ltr">`tutorials/my-first-tutorial/out/subtitles.srt`</span>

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
/app-tutorial فاز ۱ را با نشست ورود ذخیره‌شده اجرا کن
url: https://app.example.com
slug: my-first-tutorial
storageState: tutorials/my-first-tutorial/auth/storage-state.json
مراحل: ورود به داشبورد، ساخت پروژهٔ جدید، ذخیره
```

<div dir="rtl">

> **مهم:** این فایل مثل رمز عبور است و هر کسی آن را داشته باشد می‌تواند وارد حساب شما شود. مسیر <span dir="ltr">`tutorials/*/auth/`</span> را به <span dir="ltr">`.gitignore`</span> **پروژهٔ خودتان** اضافه کنید.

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

سلیقه‌های ذخیره‌شده در بخش Learned Preferences فایل <span dir="ltr">`SKILL.md`</span> می‌مانند و در آموزش‌های بعدی رعایت می‌شوند.

## فونت‌ها

| نام | در این ریپازیتوری | توضیح |
| --- | --- | --- |
| <span dir="ltr">`vazirmatn`</span> | بله | پیش‌فرض |
| <span dir="ltr">`vazir`</span> | بله | با گفتن «فونت وزیر» |
| <span dir="ltr">`yekan-bakh`</span> | خیر | فونت تجاری؛ اگر اضافه شود، پیش‌فرض می‌شود |

برای استفاده از یکان بخ، مجوزش را از [فونت ایران](https://fontiran.com) بگیرید و این دو فایل را از نسخهٔ NoEn با همین نام در پوشهٔ <span dir="ltr">`assets/fonts/`</span> مهارت بگذارید:

- وزن نیمه‌ضخیم: <span dir="ltr">`YekanBakhNoEn-SemiBold.woff2`</span>
- وزن ضخیم: <span dir="ltr">`YekanBakhNoEn-Bold.woff2`</span>

این فایل‌ها در <span dir="ltr">`.gitignore`</span> هستند و منتشر نمی‌شوند.

## هماهنگی صدا و تصویر

| وضعیت | کاری که انجام می‌شود |
| --- | --- |
| صدا کوتاه‌تر از تصویر | انتهای بی‌حرکت تصویر بریده می‌شود و سرعت حداکثر به 1.15 برابر می‌رسد |
| صدا بلندتر از تصویر | سرعت حداقل به 0.78 برابر می‌رسد و بعد آخرین فریم ثابت می‌ماند |

صدای شما هیچ‌وقت بریده نمی‌شود. برای بهترین نتیجه، هر بخش را نزدیک به «حداکثر مدت پیشنهادی» در <span dir="ltr">`narration.md`</span> نگه دارید.

## اجرای دستی اسکریپت‌ها

معمولاً لازم نیست، چون Claude خودش آن‌ها را اجرا می‌کند. اگر خواستید، از پوشهٔ پروژهٔ Remotion و به این ترتیب اجرا کنید.

فقط فاز ۱، بعد از اینکه <span dir="ltr">`record.mjs`</span> ساخته شد؛ اول آزمایشی و بعد ضبط اصلی:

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

ساخت فایل زیرنویس از <span dir="ltr">`captions.json`</span>:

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
| <span dir="ltr">`/app-tutorial`</span> در فهرست نیست | مسیر <span dir="ltr">`~/.claude/skills/app-tutorial/SKILL.md`</span> را بررسی کنید و Claude Code را دوباره باز کنید |
| <span dir="ltr">`ffprobe was not found`</span> | FFmpeg را نصب و به <span dir="ltr">`PATH`</span> اضافه کنید |
| <span dir="ltr">`Playwright was not found`</span> | Playwright را در پروژه نصب کنید، یا متغیر <span dir="ltr">`PLAYWRIGHT_MODULE`</span> را روی پوشهٔ <span dir="ltr">`node_modules/playwright`</span> یک نصب دیگر بگذارید |
| <span dir="ltr">`Executable doesn't exist`</span> | دستور <span dir="ltr">`npx playwright install chromium`</span> را در همان پروژه اجرا کنید |
| <span dir="ltr">`is a password field`</span> | از نشست ورود ذخیره‌شده استفاده کنید؛ تایپ رمز عمداً بسته است |
| <span dir="ltr">`segment 01 has two files`</span> | برای هر شماره فقط یک فایل صوتی نگه دارید |
| <span dir="ltr">`single_file mode needs audio-splits.json`</span> | برای هر بخش فایل جدا بگذارید، یا زمان شروع و پایان بخش‌ها را به Claude بگویید |
| تصویر در انتهای یک بخش زیاد ثابت می‌ماند | صدای آن بخش بلند است؛ متن را کوتاه‌تر کنید یا ضبط طولانی‌تری بگیرید |
| رندر با خطای 404 فونت متوقف می‌شود | فایل‌های فونت را از <span dir="ltr">`assets/fonts/`</span> به <span dir="ltr">`public/tutorials/<slug>/fonts/`</span> کپی کنید |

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
