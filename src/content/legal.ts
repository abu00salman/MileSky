/**
 * Help, privacy and terms content (Arabic + English). Describes what the code actually does; update it
 * whenever data handling changes. Have it reviewed by legal counsel before public launch.
 */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "privacy@milesky.example.com";
export const LAST_UPDATED = "2026-12-07";

export interface Section {
  h: string;
  p: string[];
}

export const privacy: Record<"ar" | "en", { title: string; intro: string; sections: Section[] }> = {
  ar: {
    title: "سياسة الخصوصية",
    intro: "توضح هذه السياسة كيف تجمع منصة مايل سكاي (MileSky) البيانات الشخصية وتستخدمها وتحميها وفق نظام حماية البيانات الشخصية في المملكة العربية السعودية (PDPL). نجمع أقل قدر ممكن من البيانات.",
    sections: [
      { h: "البيانات التي نجمعها", p: ["عند إنشاء حساب: البريد الإلكتروني، والاسم (اختياري)، وكلمة المرور مخزنة بشكل مُجزأ (PBKDF2) ولا يمكن قراءتها.", "ما تحفظه بنفسك: عمليات البحث المحفوظة، وتنبيهات الرادار، وأرصدة المحفظة التي تدخلها يدويًا، واشتراكات الإشعارات في المتصفح.", "لا نطلب ولا نخزن أبدًا كلمات مرور حسابات شركات الطيران أو برامج الولاء.", "سجل البحث: المسار والدرجة وعدد النتائج لأغراض تشغيلية، دون عنوان IP، ويُحذف تلقائيًا بعد 30 يومًا.", "الحماية من إساءة الاستخدام: نستخدم بصمة مُجزأة ومُملّحة لعنوان IP تتغير يوميًا وتُحذف خلال دقائق."] },
      { h: "كيف نستخدم البيانات", p: ["لتشغيل البحث والتنبيهات والمحفظة، وإرسال رسائل التنبيه وتذكيرات انتهاء الأميال التي فعّلتها، وحماية الخدمة.", "لا نبيع بياناتك ولا نستخدمها للإعلانات."] },
      { h: "مزودو الخدمة", p: ["Cloudflare (الاستضافة وقاعدة البيانات والتخزين المؤقت).", "Seats.aero (مصدر بيانات التوفر: نرسل معايير البحث فقط دون بياناتك الشخصية).", "Resend (إرسال البريد الإلكتروني للتنبيهات).", "Anthropic (المساعد الذكي عند تفعيله: تُرسل رسائل المحادثة لمعالجتها).", "خدمات الإشعارات في متصفحك (مثل Apple وGoogle وMozilla) لتسليم الإشعارات."] },
      { h: "حقوقك", p: ["الاطلاع على بياناتك وتنزيل نسخة منها من صفحة الملف الشخصي.", "تصحيح بياناتك في أي وقت.", "حذف حسابك وجميع بياناته نهائيًا من صفحة الملف الشخصي.", "سحب الموافقة على الإشعارات في أي وقت."] },
      { h: "الاحتفاظ والأمان", p: ["نحتفظ ببيانات الحساب ما دام الحساب قائمًا. تنتهي الجلسات بعد 30 يومًا.", "نستخدم الاتصال المشفر (HTTPS) وملفات تعريف ارتباط آمنة وحماية من CSRF وتشفير رموز الربط المخزنة."] },
      { h: "ملفات تعريف الارتباط", p: ["نستخدم ملف تعريف ارتباط ضروريًا واحدًا لتسجيل الدخول (ms_session). نحفظ تفضيل المظهر والمحفظة غير المسجلة في متصفحك فقط."] },
      { h: "التواصل", p: [`لأي استفسار حول الخصوصية: ${CONTACT_EMAIL}`] },
    ],
  },
  en: {
    title: "Privacy Policy",
    intro: "This policy explains how MileSky collects, uses and protects personal data in line with Saudi Arabia's Personal Data Protection Law (PDPL). We collect as little as possible.",
    sections: [
      { h: "What we collect", p: ["When you create an account: email, name (optional), and your password stored as a one-way hash (PBKDF2).", "What you choose to save: saved searches, Radar alerts, wallet balances you enter manually, and browser push subscriptions.", "We never ask for or store airline or loyalty-program passwords.", "Search log: route, cabin and result count for operations, without IP address, deleted automatically after 30 days.", "Abuse protection: a salted, hashed IP fingerprint that rotates daily and expires within minutes."] },
      { h: "How we use it", p: ["To run search, alerts and the wallet, to send the alert and expiry emails you turned on, and to protect the service.", "We do not sell your data or use it for advertising."] },
      { h: "Service providers", p: ["Cloudflare (hosting, database, caching).", "Seats.aero (availability data: we send search criteria only, no personal data).", "Resend (alert emails).", "Anthropic (AI assistant, when enabled: chat messages are sent for processing).", "Your browser's push service (e.g. Apple, Google, Mozilla) to deliver notifications."] },
      { h: "Your rights", p: ["Access and download a copy of your data from your Profile.", "Correct your data at any time.", "Permanently delete your account and all its data from your Profile.", "Withdraw consent for notifications at any time."] },
      { h: "Retention and security", p: ["Account data is kept while your account exists. Sessions expire after 30 days.", "We use HTTPS, secure cookies, CSRF protection and encryption of stored connection tokens."] },
      { h: "Cookies", p: ["One essential sign-in cookie (ms_session). Theme preference and the signed-out wallet are stored only in your browser."] },
      { h: "Contact", p: [`Privacy questions: ${CONTACT_EMAIL}`] },
    ],
  },
};

export const terms: Record<"ar" | "en", { title: string; intro: string; sections: Section[] }> = {
  ar: {
    title: "شروط الاستخدام",
    intro: "باستخدامك مايل سكاي فإنك توافق على هذه الشروط.",
    sections: [
      { h: "طبيعة الخدمة", p: ["مايل سكاي أداة بحث ومعلومات عن مقاعد المكافآت. لا نبيع التذاكر ولا نحجز نيابة عنك؛ يتم الحجز على موقع البرنامج أو شركة الطيران الرسمي."] },
      { h: "دقة البيانات", p: ["تأتي بيانات التوفر من مصادر خارجية مرخصة وقد تتغير بسرعة. نعرض المصدر ووقت آخر تحديث لكل نتيجة، ونعرض القيم غير المتوفرة على أنها «غير معروف».", "تحقق دائمًا من التوفر على الموقع الرسمي قبل تحويل النقاط أو الحجز. تحويل النقاط غالبًا لا يمكن التراجع عنه."] },
      { h: "الحسابات", p: ["أنت مسؤول عن سرية كلمة مرورك. يُمنع إساءة استخدام الخدمة أو محاولة تجاوز حدود الاستخدام أو جمع البيانات آليًا."] },
      { h: "الحاسبة والمساعد", p: ["نتائج الحاسبة مبنية على افتراضات تعرضها الصفحة ويمكنك تعديلها، وليست نصيحة مالية.", "المساعد الذكي يعتمد فقط على نتائج محرك البحث، وقد يخطئ في فهم الطلب؛ راجع معايير البحث المعروضة."] },
      { h: "الملكية والعلامات", p: ["أسماء شركات الطيران وبرامج الولاء علامات تجارية لأصحابها، وتُذكر للتعريف فقط دون أي ارتباط أو رعاية."] },
      { h: "المسؤولية", p: ["تُقدم الخدمة «كما هي». لا نتحمل مسؤولية الخسائر الناتجة عن تغير التوفر أو قرارات الحجز أو التحويل."] },
      { h: "القانون المطبق", p: ["تخضع هذه الشروط لأنظمة المملكة العربية السعودية."] },
    ],
  },
  en: {
    title: "Terms of Service",
    intro: "By using MileSky you agree to these terms.",
    sections: [
      { h: "The service", p: ["MileSky is a search and information tool for award seats. We don't sell tickets or book on your behalf; bookings happen on the official program or airline website."] },
      { h: "Data accuracy", p: ["Availability comes from licensed third-party sources and changes quickly. Each result shows its source and last update; values a source doesn't provide are shown as “Unknown”.", "Always confirm availability on the official site before transferring points or booking. Point transfers are usually irreversible."] },
      { h: "Accounts", p: ["Keep your password confidential. Don't abuse the service, circumvent rate limits, or scrape data automatically."] },
      { h: "Calculator and assistant", p: ["Calculator results rely on the assumptions shown on the page, which you can edit; they are not financial advice.", "The AI assistant only uses search-engine results and may misunderstand a request; review the criteria it shows."] },
      { h: "Trademarks", p: ["Airline and loyalty program names are trademarks of their owners, used for identification only, with no affiliation or endorsement."] },
      { h: "Liability", p: ["The service is provided “as is”. We are not liable for losses from availability changes or booking/transfer decisions."] },
      { h: "Governing law", p: ["These terms are governed by the laws of the Kingdom of Saudi Arabia."] },
    ],
  },
};

export const help: Record<"ar" | "en", { title: string; faqs: { q: string; a: string }[] }> = {
  ar: {
    title: "مركز المساعدة",
    faqs: [
      { q: "ما هي مقاعد المكافآت؟", a: "مقاعد تخصصها شركات الطيران للحجز بالأميال أو النقاط بدل المال، وعددها محدود ويتغير يوميًا." },
      { q: "من أين تأتي النتائج؟", a: "من مصادر بيانات مرخصة (مثل Seats.aero). كل نتيجة تعرض مصدرها ووقت آخر تحديث. لا نختلق أي نتيجة، وإذا لم يتوفر مصدر نوضح ذلك." },
      { q: "لماذا تظهر بعض القيم «غير معروف»؟", a: "عندما لا يوفر المصدر قيمة (مثل عدد المقاعد أو مدة الرحلة) نعرضها «غير معروف» بدل صفر أو تخمين." },
      { q: "ماذا تعني ألوان التقويم؟", a: "الأخضر: توفر مؤكد. البرتقالي: توفر محدود. الرمادي: لا يوجد توفر. المخطط: غير معروف لأن المصدر لم يُفحص أو لم يتوفر." },
      { q: "كيف أحجز؟", a: "افتح تفاصيل الرحلة ثم استخدم رابط الحجز الرسمي. تأكد من التوفر قبل تحويل النقاط." },
      { q: "كيف يعمل الرادار؟", a: "يفحص بحثك دوريًا ويرسل تنبيهًا بالبريد أو إشعار المتصفح عند ظهور مقعد جديد أو انخفاض الأميال، مع منع التكرار." },
      { q: "هل تطلبون كلمة مرور حسابي في شركة الطيران؟", a: "لا، أبدًا. المحفظة يدوية بالكامل." },
      { q: "كيف أثبت التطبيق على جوالي؟", a: "آيفون: زر المشاركة ثم «إضافة إلى الشاشة الرئيسية». أندرويد: قائمة المتصفح ثم «تثبيت التطبيق»." },
    ],
  },
  en: {
    title: "Help Center",
    faqs: [
      { q: "What are award seats?", a: "Seats airlines release for booking with miles or points instead of cash. They are limited and change daily." },
      { q: "Where do results come from?", a: "Licensed data sources (such as Seats.aero). Every result shows its source and last update. We never invent results, and if no source is available we say so." },
      { q: "Why do some values show “Unknown”?", a: "When a source doesn't provide a value (like seat count or duration) we show “Unknown” instead of zero or a guess." },
      { q: "What do the calendar colours mean?", a: "Green: confirmed availability. Orange: limited. Grey: none. Striped: unknown because the source wasn't checked or wasn't available." },
      { q: "How do I book?", a: "Open the flight details and use the official booking link. Confirm availability before transferring points." },
      { q: "How does Radar work?", a: "It re-checks your search periodically and sends an email or browser notification when a new seat appears or miles drop, without duplicates." },
      { q: "Do you ask for my airline password?", a: "No, never. The wallet is fully manual." },
      { q: "How do I install the app on my phone?", a: "iPhone: Share → “Add to Home Screen”. Android: browser menu → “Install app”." },
    ],
  },
};
