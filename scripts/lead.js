/* Lead source tracking and the contact form.
   1. Remembers where the visitor came from (UTM tags, ad click ids, referrer, first page) for 90 days.
   2. Pre-fills WhatsApp links with "Пишу с сайта firmachi.kz (service)", so the CRM marks the chat as a site lead.
   3. Sends the contact form to the CRM together with that attribution. */
(() => {
  const CRM_LEADS = 'https://crm.firmachi.kz/api/leads';
  const KEY = 'fm_attr';
  const TTL = 90 * 864e5;
  const lang = (document.documentElement.lang || 'ru').slice(0, 2);

  const store = {
    get() {
      try {
        const v = JSON.parse(localStorage.getItem(KEY) || 'null');
        return v && Date.now() - v.ts < TTL ? v : null;
      } catch { return null; }
    },
    set(v) {
      try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode */ }
    },
  };

  /* ---- 1. attribution: a new ad / UTM click replaces the old one, otherwise first visit wins ---- */
  const params = new URLSearchParams(location.search);
  const TAGS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid', 'yclid'];
  const fromUrl = {};
  TAGS.forEach((k) => { const v = params.get(k); if (v) fromUrl[k] = v.slice(0, 200); });
  let ref = '';
  try { ref = document.referrer && new URL(document.referrer).hostname.endsWith('firmachi.kz') ? '' : document.referrer; } catch { /* bad referrer */ }

  if (Object.keys(fromUrl).length || !store.get()) {
    store.set({ ...fromUrl, referrer: ref.slice(0, 500), landing: location.pathname, ts: Date.now() });
  }

  /* ---- 2. WhatsApp links ---- */
  const SERVICES = {
    'reklamnye-roliki': { ru: 'Рекламные ролики', kk: 'Жарнамалық роликтер', en: 'Commercials' },
    'reels-tiktok': { ru: 'Reels и TikTok', kk: 'Reels және TikTok', en: 'Reels and TikTok' },
    'branded-content': { ru: 'Branded content', kk: 'Branded content', en: 'Branded content' },
    'prodyusirovanie': { ru: 'Продюсирование', kk: 'Продюсерлеу', en: 'Production services' },
    'postprodakshen': { ru: 'Постпродакшен', kk: 'Постпродакшн', en: 'Post-production' },
    'ai-production': { ru: 'AI production', kk: 'AI production', en: 'AI production' },
  };
  const GREETING = {
    ru: 'Здравствуйте! Пишу с сайта firmachi.kz',
    kk: 'Сәлеметсіз бе! firmachi.kz сайтынан жазып отырмын',
    en: "Hello! I'm writing from the firmachi.kz website",
  };
  const slug = (location.pathname.match(/\/uslugi\/([a-z-]+)/) || [])[1];
  const service = slug && SERVICES[slug] ? SERVICES[slug][lang] || SERVICES[slug].ru : '';
  const waText = (GREETING[lang] || GREETING.ru) + (service ? ` (${service})` : '');

  document.querySelectorAll('a[href^="https://wa.me/"]').forEach((a) => {
    const url = new URL(a.href);
    if (!url.searchParams.has('text')) url.searchParams.set('text', waText);
    a.href = url.toString();
    a.addEventListener('click', () => {
      if (typeof gtag === 'function') gtag('event', 'whatsapp_click', { page_path: location.pathname });
    });
  });

  /* ---- 3. contact form ---- */
  const TEXT = {
    ru: {
      sending: 'Отправляем…',
      ok: 'Спасибо! Продюсер напишет вам в WhatsApp в течение рабочего дня.',
      fail: 'Сбой на нашей стороне, заявка не ушла. Набирать заново не нужно — нажмите «%wa%», расчёт уйдёт вместе с ней.',
      offline: 'Не получилось связаться с сервером — похоже, пропала связь. Нажмите «%wa%».',
      busy: 'С вашего адреса пришло слишком много заявок подряд. Подождите десять минут или нажмите «%wa%».',
      invalid: 'Сервер не принял данные — проверьте имя и телефон. Или нажмите «%wa%».',
      phone: 'Укажите номер с кодом страны, например +7 701 123 45 67.',
      wa: 'Отправить в WhatsApp',
      waName: 'Имя',
    },
    kk: {
      sending: 'Жіберіп жатырмыз…',
      ok: 'Рақмет! Продюсер жұмыс күні ішінде WhatsApp-қа жазады.',
      fail: 'Бізде ақаулық, өтінім жіберілмеді. Қайта терудің қажеті жоқ — «%wa%» түймесін басыңыз, есеп онымен бірге кетеді.',
      offline: 'Сервермен байланыс болмады — байланыс үзілген сияқты. «%wa%» түймесін басыңыз.',
      busy: 'Сіздің адрестен қатарынан тым көп өтінім келді. Он минут күтіңіз немесе «%wa%» түймесін басыңыз.',
      invalid: 'Сервер деректерді қабылдамады — атыңыз бен нөміріңізді тексеріңіз. Немесе «%wa%» түймесін басыңыз.',
      phone: 'Нөмірді ел кодымен көрсетіңіз, мысалы +7 701 123 45 67.',
      wa: 'WhatsApp-қа жіберу',
      waName: 'Аты',
    },
    en: {
      sending: 'Sending…',
      ok: 'Thank you! A producer will message you on WhatsApp within one working day.',
      fail: "Something broke on our side and the form didn't go through. No need to retype it — press “%wa%” and the estimate goes with it.",
      offline: "Couldn't reach the server — your connection may have dropped. Press “%wa%”.",
      busy: 'Too many submissions from your address in a row. Please wait ten minutes, or press “%wa%”.',
      invalid: 'The server rejected the data — please check your name and phone number, or press “%wa%”.',
      phone: 'Please enter the number with the country code, e.g. +7 701 123 45 67.',
      wa: 'Send on WhatsApp',
      waName: 'Name',
    },
  };
  const t = TEXT[lang] || TEXT.ru;

  /* The studio number, taken from the page's own WhatsApp link rather than hard-coded,
     so the fallback below cannot drift away from what the site shows. */
  const waNumber = (document.querySelector('a[href^="https://wa.me/"]')?.href.match(/wa\.me\/(\d+)/) || [])[1];

  /* The full estimate does not fit in a wa.me link: Cyrillic swells sixfold once
     percent-encoded, and the address overruns what browsers accept. calc.js writes
     the itemised lines indented by two spaces, so dropping those leaves the heading,
     the per-section totals and the grand total — the part a producer actually reads. */
  const compact = (text) => {
    const kept = String(text || '').split('\n').filter((line) => !line.startsWith('  ')).join('\n').trim();
    return kept.length > 1200 ? `${kept.slice(0, 1200)}…` : kept;
  };

  /* Shown only after a failed send: the lead reaches the studio by hand instead of
     being lost. While the CRM was down on 2026-12-10 those submissions vanished —
     the visitor saw a red line and left, and nothing was recorded anywhere. */
  const offerWhatsApp = (form, button, f) => {
    if (!waNumber) return null;
    let link = form.querySelector('[data-lead-wa]');
    if (!link) {
      link = document.createElement('a');
      link.dataset.leadWa = '';
      link.className = button.className; // same pill as the submit button, no new CSS
      link.style.cssText = 'display:block;text-align:center;text-decoration:none';
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = `${t.wa} ↗`;
      button.after(link);
    }
    /* On the calculator the estimate already opens with the chosen format, so the
       service line is added only when it is not in there already. */
    const estimate = compact(f.message);
    const service = f.service && !estimate.includes(f.service) ? f.service : '';
    const body = [waText, f.name ? `${t.waName}: ${f.name}` : '', service, estimate]
      .filter(Boolean).join('\n');
    link.href = `https://wa.me/${waNumber}?text=${encodeURIComponent(body)}`;
    link.hidden = false;
    return link;
  };

  document.querySelectorAll('form[data-lead-form]').forEach((form) => {
    const status = form.querySelector('[data-lead-status]');
    const button = form.querySelector('button[type="submit"]');
    /* %wa% in the failure texts is the button's own label, so the two cannot drift apart. */
    const say = (msg, kind) => { status.textContent = msg.replace('%wa%', t.wa); status.dataset.kind = kind || ''; };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(form));
      const digits = String(f.phone || '').replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 15) { say(t.phone, 'error'); form.phone.focus(); return; }

      const a = store.get() || {};
      const attribution = { page: location.pathname };
      [...TAGS, 'referrer', 'landing'].forEach((k) => { if (a[k]) attribution[k] = String(a[k]); });

      button.disabled = true;
      say(t.sending);
      /* 0 means the request never reached the server (offline, DNS, CORS); any other
         value is the server's own answer. */
      let code = 0;
      try {
        const res = await fetch(CRM_LEADS, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: f.name, phone: f.phone, company: f.company || undefined,
            service: f.service || undefined, message: f.message || undefined,
            website: f.website || undefined, attribution,
          }),
        });
        code = res.status;
      } catch { code = 0; }
      button.disabled = false;

      if (code >= 200 && code < 300) {
        const link = form.querySelector('[data-lead-wa]');
        if (link) link.hidden = true;
        form.reset();
        say(t.ok, 'ok');
        if (typeof gtag === 'function') gtag('event', 'generate_lead', { form: 'contact', service: f.service || '' });
        return;
      }

      /* The wording is chosen here from the status code, not taken from the response:
         the CRM answers in Russian only, and this form also runs on kk/ and en/. */
      console.warn('[lead] not sent, status:', code || 'no response');
      say(code === 429 ? t.busy : code === 400 ? t.invalid : code ? t.fail : t.offline, 'error');
      const link = offerWhatsApp(form, button, f);
      if (link) link.focus();
      if (typeof gtag === 'function') gtag('event', 'lead_failed', { form: 'contact', code: String(code) });
    });
  });
})();
