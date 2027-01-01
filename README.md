# app-tutorial

A Claude Code skill that records web app walkthroughs with Playwright and turns them into Persian (RTL) tutorial videos with Remotion. You supply the voiceover; no TTS is ever generated.

<div dir="rtl">

## این مهارت چه می‌کند؟

در پوشهٔ برنامهٔ خودتان فقط <span dir="ltr">`/app-tutorial`</span> را می‌زنید. مهارت کد برنامه را می‌خواند، ابزارهای لازم را نصب می‌کند، موضوع آموزش پیشنهاد می‌دهد، مراحل را در مرورگر ضبط می‌کند و متن گویندگی فارسی می‌نویسد. بعد از اینکه صدای خودتان را اضافه کردید، ویدیوی نهایی را می‌سازد:

- ویدیوی 1080p با زوم نرم روی محل کار و حلقهٔ نمایش کلیک
- زیرنویس و بج‌های فارسی راست‌به‌چپ، با چینش درست کلمات انگلیسی
- افکت‌های صوتی ملایم کلیک، زوم، بج و پایان
- هماهنگ شدن خودکار سرعت تصویر با طول صدای شما
- فایل زیرنویس جداگانهٔ <span dir="ltr">`SRT`</span>

**این مهارت هیچ صدایی تولید نمی‌کند.** گویندگی را همیشه خودتان می‌سازید یا ضبط می‌کنید.

## روند کار

| مرحله | چه کسی | نتیجه |
| --- | --- | --- |
| آماده‌سازی | Claude | شناخت برنامه، نصب ابزارها و پیشنهاد موضوع |
| فاز ۱ | Claude | ضبط صفحه و متن گویندگی |
| ساخت صدا | شما | <span dir="ltr">`01.wav`</span>، <span dir="ltr">`02.wav`</span> و … |
| فاز ۲ | Claude | پیش‌نمایش، سپس ویدیو و زیرنویس |

## پیش‌نیازها

| ابزار | توضیح |
| --- | --- |
| Claude Code | برای اجرای مهارت |
| Node.js و npm | نسخهٔ 20 یا بالاتر؛ با نسخهٔ 24 تست شده |
| FFmpeg و ffprobe | باید در <span dir="ltr">`PATH`</span> باشند |
| faster-whisper | اختیاری؛ فقط برای وقتی که کل صدا در یک فایل است |

بقیه، یعنی Remotion، Playwright و Chromium، خودکار نصب می‌شوند. همه‌چیز در پوشهٔ <span dir="ltr">`~/app-tutorials`</span> قرار می‌گیرد و به کد برنامهٔ شما چیزی اضافه نمی‌شود. این پوشه حدود ۵۵۰ مگابایت جا می‌گیرد و فقط بار اول ساخته می‌شود.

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

ابتدا Claude Code را **داخل پوشهٔ کد برنامهٔ خودتان** باز کنید.

### ۱. شروع

فقط همین را بنویسید:

</div>

```text
/app-tutorial
```

<div dir="rtl">

مهارت برنامه را می‌شناسد، چند موضوع پیشنهاد می‌دهد و بعد از انتخاب شما ضبط را انجام می‌دهد. اگر موضوع را می‌دانید، همان اول بگویید:

</div>

```text
/app-tutorial آموزش ساخت پروژهٔ جدید را بساز
```

<div dir="rtl">

اگر کد برنامه را ندارید، فقط آدرس را بدهید:

</div>

```text
/app-tutorial آموزش ساخت پروژهٔ جدید
url: https://app.example.com
```

<div dir="rtl">

در پایان این مرحله، متن گویندگی و ویدیوی خام آماده‌اند و مهارت مسیر دقیقشان را به شما می‌دهد. همهٔ فایل‌های هر آموزش در <span dir="ltr">`~/app-tutorials/tutorials/`</span> هستند، مثلاً <span dir="ltr">`~/app-tutorials/tutorials/myapp-new-project/`</span>.

> **توجه:** ضبط، مراحل را واقعاً و حداقل دو بار در برنامه انجام می‌دهد. از نسخهٔ لوکال یا حساب آزمایشی استفاده کنید. مهارت قبل از ارسال، انتشار، پرداخت یا حذف روی سایت واقعی از شما اجازه می‌گیرد.

### ۲. ساخت صدا

متن هر بخش را از <span dir="ltr">`narration.md`</span> بردارید، صدایش را بسازید و در پوشهٔ <span dir="ltr">`tutorials/myapp-new-project/audio/`</span> بگذارید. یکی از این دو حالت را انتخاب کنید:

| حالت | نام فایل‌ها | توضیح |
| --- | --- | --- |
| یک فایل برای هر بخش (پیشنهادی) | <span dir="ltr">`01.wav`</span>، <span dir="ltr">`02.wav`</span>، <span dir="ltr">`03.wav`</span> و … | دقیق‌تر و ساده‌تر |
| یک فایل برای کل متن | <span dir="ltr">`full.wav`</span> | به faster-whisper یا زمان شروع و پایان هر بخش نیاز دارد |

فرمت‌های <span dir="ltr">`wav`</span>، <span dir="ltr">`mp3`</span>، <span dir="ltr">`m4a`</span>، <span dir="ltr">`ogg`</span> و <span dir="ltr">`flac`</span> پذیرفته می‌شوند.

### ۳. فاز ۲: ساخت ویدیو

</div>

```text
/app-tutorial صداها آماده‌اند
```

<div dir="rtl">

مهارت صدا و تصویر را هماهنگ می‌کند و پیش‌نمایش را نشان می‌دهد. آن را ببینید، اصلاحات را بگویید و بعد رندر نهایی را بخواهید:

</div>

```text
پیش‌نمایش خوب است؛ رندر نهایی را بگیر
```

<div dir="rtl">

خروجی نهایی:

- ویدیو: <span dir="ltr">`tutorials/myapp-new-project/out/final.mp4`</span>
- زیرنویس: <span dir="ltr">`tutorials/myapp-new-project/out/subtitles.srt`</span>

## برنامه‌هایی که به ورود نیاز دارند

مهارت رمز را جلوی دوربین تایپ نمی‌کند و آن را در چت هم نمی‌پرسد. اگر ورود لازم باشد، پنجرهٔ مرورگری باز می‌کند؛ خودتان وارد شوید و پنجره را ببندید. نشست ورود برای ضبط ذخیره می‌شود.

> **مهم:** فایل نشست (<span dir="ltr">`auth/storage-state.json`</span>) مثل رمز عبور است. در پوشهٔ <span dir="ltr">`~/app-tutorials`</span> از قبل در <span dir="ltr">`.gitignore`</span> قرار دارد؛ آن را برای کسی نفرستید.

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

معمولاً لازم نیست، چون Claude خودش آن‌ها را اجرا می‌کند. اگر خواستید، از پوشهٔ <span dir="ltr">`~/app-tutorials`</span> و به این ترتیب اجرا کنید.

ساخت یا تکمیل فضای کار:

</div>

```bash
node "$HOME/.claude/skills/app-tutorial/scripts/setup-workspace.mjs"
```

<div dir="rtl">

فقط فاز ۱، بعد از اینکه <span dir="ltr">`record.mjs`</span> ساخته شد؛ اول آزمایشی و بعد ضبط اصلی:

</div>

```bash
node tutorials/myapp-new-project/record.mjs --dry-run
```

```bash
node tutorials/myapp-new-project/record.mjs
```

<div dir="rtl">

اندازه‌گیری فایل‌های صوتی:

</div>

```bash
node "$HOME/.claude/skills/app-tutorial/scripts/build-audio-manifest.mjs" tutorials/myapp-new-project
```

<div dir="rtl">

محاسبهٔ هماهنگی صدا و تصویر:

</div>

```bash
node "$HOME/.claude/skills/app-tutorial/scripts/sync-plan.mjs" tutorials/myapp-new-project
```

<div dir="rtl">

ساخت فایل زیرنویس از <span dir="ltr">`captions.json`</span>:

</div>

```bash
node "$HOME/.claude/skills/app-tutorial/scripts/generate-srt.mjs" tutorials/myapp-new-project
```

<div dir="rtl">

آماده کردن فایل‌ها برای Remotion:

</div>

```bash
node "$HOME/.claude/skills/app-tutorial/scripts/prepare-public.mjs" tutorials/myapp-new-project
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
| <span dir="ltr">`Playwright was not found`</span> | فایل ضبط را از داخل <span dir="ltr">`~/app-tutorials`</span> اجرا کنید |
| <span dir="ltr">`Executable doesn't exist`</span> | دستور <span dir="ltr">`npx playwright install chromium`</span> را در همان پروژه اجرا کنید |
| <span dir="ltr">`is a password field`</span> | از نشست ورود ذخیره‌شده استفاده کنید؛ تایپ رمز عمداً بسته است |
| <span dir="ltr">`segment 01 has two files`</span> | برای هر شماره فقط یک فایل صوتی نگه دارید |
| <span dir="ltr">`single_file mode needs audio-splits.json`</span> | برای هر بخش فایل جدا بگذارید، یا زمان شروع و پایان بخش‌ها را به Claude بگویید |
| تصویر در انتهای یک بخش زیاد ثابت می‌ماند | صدای آن بخش بلند است؛ متن را کوتاه‌تر کنید یا ضبط طولانی‌تری بگیرید |
| رندر با خطای 404 فونت متوقف می‌شود | اسکریپت <span dir="ltr">`prepare-public.mjs`</span> را دوباره اجرا کنید |
| <span dir="ltr">`is not empty`</span> | پوشهٔ <span dir="ltr">`~/app-tutorials`</span> از قبل چیز دیگری دارد؛ به Claude بگویید پوشهٔ دیگری استفاده کند |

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
