/* Калькулятор бюджета съёмки.

   Движок не знает ни одной цены и ни одного слова: и то и другое лежит в
   разметке страницы, по одному data-price на строку сметы. Поэтому три языковые
   версии используют один и тот же файл, а правка расценок — это правка HTML.

   Цифры в разметке взяты из двух рабочих смет студии: «Full Production
   (рекламные ролики / большие проекты)» и «SMM-продакшн (Reels / TikTok /
   Social Content)». Пресет `full` воспроизводит первую из них построчно:
   9 802 500 ₸ до надбавок — ровно её подытог без выезда в Астану. Если меняете
   цену, меняйте её и в смете, иначе калькулятор начнёт обещать то, чего
   продюсер не подтвердит.

   Контракт разметки:
     [data-calc]                          корень, на нём ставки надбавок
       data-contingency="0.02"            непредвиденные расходы
       data-fee="0.15"                    комиссия студии
       data-vat="0.16"                    НДС
       data-currency="₸"
       data-word-remove / -instead / -oneshift / -brief-title / -brief-tbd
       data-word-quote-open / -close, data-word-lowercase="off"  типографика
                                                         подсказок об экономии
     fieldset[data-group][data-group-label]            раздел сметы
     input[data-price][data-per][data-calc-label]      строка сметы
       data-per="shift video lang"        множители через пробел; пусто = разово
     input[data-calc-field="days|videos|langs"]        счётчики
     input[data-calc-project]                          название проекта или бренда,
                                                       уходит первой строкой брифа
     input[data-tbd]                                   «по запросу», в сумму не идёт
     [data-calc-out="base|contingency|fee|net|vat|total|groups|lines|tbd|cuts|brief"]
       числовые выводы пишутся во все совпадающие узлы сразу, поэтому короткая
       карточка результата и подробная панель показывают одну и ту же сумму

   Быстрый режим («Фирмач») — те же поля, только управляемые крупными
   кнопками. Своих цен у него нет, он лишь переключает строки сметы ниже:
     button[data-calc-pick="days|videos|langs"][data-value="2"]   одиночный выбор
     button[data-calc-chip][data-chip-is][data-chip-on][data-chip-off]  тумблер
       data-chip-is  : "cast-lead" (галочка стоит) или "langs>1" (сравнение)
       data-chip-on  : команды через пробел — "id" включить, "!id" выключить,
                       "langs=3" задать значение счётчика или выбрать радио
     [data-calc-when="days>0"]  узел скрывается, когда условие ложно

   Без JS страница остаётся прайс-листом: цена каждой строки подписана рядом в
   разметке, а не подставляется скриптом. Скрипт только складывает.            */
(() => {
  const root = document.querySelector('[data-calc]');
  if (!root) return;

  const lang = (document.documentElement.lang || 'ru').slice(0, 2);
  const CUR = root.dataset.currency || '₸';
  const RATE = {
    contingency: Number(root.dataset.contingency || 0),
    fee: Number(root.dataset.fee || 0),
    vat: Number(root.dataset.vat || 0),
  };

  /* Пресеты форматов. Ключ — value радиокнопки [name="package"].
     radios: имя группы → id выбранной кнопки. checks: id включённых галочек
     (все остальные гасятся). numbers: значения счётчиков. */
  const PRESETS = {
    full: {
      radios: { kit: 'kit-full', loc: 'loc-big', logi: 'logi-full' },
      checks: ['crew-admin', 'crew-director', 'crew-camera', 'crew-art', 'crew-makeup',
        'crew-wardrobe', 'crew-light', 'crew-sound', 'crew-catering',
        'loc-scout', 'logi-food', 'pre-transport',
        'art-set', 'art-props', 'art-wardrobe', 'art-vehicle',
        'cast-casting', 'cast-lead', 'pre-script', 'pre-board',
        'post-edit', 'post-color', 'post-assets', 'post-vfx',
        'post-mix', 'post-sfx', 'post-music', 'post-musician',
        'post-vo', 'post-vo-rec', 'post-adapt'],
      numbers: { days: 1, videos: 1, langs: 3, 'cast-support': 1, 'cast-extras': 1 },
    },
    light: {
      radios: { kit: 'kit-mid', loc: 'loc-own', logi: 'logi-light' },
      checks: ['crew-admin', 'crew-camera', 'crew-light', 'crew-sound', 'crew-catering',
        'logi-food', 'pre-script', 'pre-board',
        'post-edit', 'post-color', 'post-mix', 'post-sfx'],
      numbers: { days: 1, videos: 1, langs: 1, 'cast-support': 0, 'cast-extras': 0 },
    },
    social: {
      radios: { kit: 'kit-light', loc: 'loc-own', logi: 'logi-none' },
      checks: ['crew-videographer', 'pre-script-short', 'post-edit-social'],
      numbers: { days: 1, videos: 3, langs: 1, 'cast-support': 0, 'cast-extras': 0 },
    },
    ai: {
      radios: { kit: 'kit-none', loc: 'loc-own', logi: 'logi-none' },
      checks: ['pre-script', 'pre-board', 'ai-generation',
        'post-edit-social', 'post-color-social', 'post-mix', 'post-sfx'],
      numbers: { days: 0, videos: 1, langs: 1, 'cast-support': 0, 'cast-extras': 0 },
    },
    post: {
      radios: { kit: 'kit-none', loc: 'loc-own', logi: 'logi-none' },
      checks: ['post-edit', 'post-color', 'post-mix'],
      numbers: { days: 0, videos: 1, langs: 1, 'cast-support': 0, 'cast-extras': 0 },
    },
  };

  /* ---- форматирование -------------------------------------------------- */
  const nf = new Intl.NumberFormat(lang === 'kk' ? 'ru-KZ' : lang, { maximumFractionDigits: 0 });
  const money = (n) => `${nf.format(Math.round(n))} ${CUR}`;
  /* Итог округляем до десяти тысяч: точность до тенге здесь ложная, а на
     экране и в брифе цифра должна быть одна и та же. */
  const rounded = (n) => Math.round(n / 10000) * 10000;

  /* ---- чтение состояния ------------------------------------------------ */
  const field = (name) => root.querySelector(`[data-calc-field="${name}"]`);
  const num = (name, fallback = 0) => {
    const el = field(name);
    if (!el) return fallback;
    const v = Number(el.value);
    return Number.isFinite(v) && v >= 0 ? v : fallback;
  };

  const priced = () => [...root.querySelectorAll('[data-price], [data-tbd]')];

  /* data-per назван по смете («за смену», «за ролик», «за язык»), а счётчики —
     по форме. Без этой таблицы множители молча превращались в единицу, и
     съёмочные смены не влияли на сумму вообще. */
  const PER_TO_COUNT = { shift: 'days', video: 'videos', lang: 'langs' };

  function multiplier(el, counts) {
    const per = (el.dataset.per || '').trim();
    if (!per) return 1;
    return per.split(/\s+/).reduce((acc, key) => {
      const count = counts[PER_TO_COUNT[key]];
      return acc * (count === undefined ? 1 : count);
    }, 1);
  }

  /* Активна ли строка: галочка и радиокнопка — по checked, счётчик — по
     положительному значению (оно же и количество). */
  function activeItems(counts) {
    const out = [];
    priced().forEach((el) => {
      let qty = 1;
      if (el.type === 'checkbox' || el.type === 'radio') {
        if (!el.checked) return;
      } else {
        qty = Number(el.value);
        if (!Number.isFinite(qty) || qty <= 0) return;
      }
      const box = el.closest('[data-group]');
      const price = Number(el.dataset.price || 0);
      out.push({
        el,
        id: el.id,
        kind: el.type,
        label: el.dataset.calcLabel || el.id,
        group: box ? box.dataset.groupLabel || '' : '',
        tbd: 'tbd' in el.dataset,
        amount: price * qty * multiplier(el, counts),
        qty,
      });
    });
    return out;
  }

  /* ---- арифметика ------------------------------------------------------ */
  function compute() {
    const counts = { days: num('days', 1), videos: num('videos', 1), langs: num('langs', 1) };
    const items = activeItems(counts);
    const base = items.reduce((s, i) => s + (i.tbd ? 0 : i.amount), 0);
    const contingency = base * RATE.contingency;
    const fee = (base + contingency) * RATE.fee;
    const net = base + contingency + fee;
    const vat = net * RATE.vat;
    return { counts, items, base, contingency, fee, net, vat, total: net + vat };
  }

  /* Во сколько обходится строка «в итого»: надбавки пропорциональны, поэтому
     экономия на статье тоже умножается на них. Иначе «минус 400 000» на деле
     оказывается «минус 544 000», и подсказка врёт в пользу студии. */
  const gross = (1 + RATE.contingency) * (1 + RATE.fee) * (1 + RATE.vat);

  /* ---- вывод ----------------------------------------------------------- */
  const out = (key) => root.querySelector(`[data-calc-out="${key}"]`);
  const outAll = (key) => [...root.querySelectorAll(`[data-calc-out="${key}"]`)];

  function renderLines(state) {
    const host = out('lines');
    if (!host) return;
    host.textContent = '';
    let group = null;
    state.items.filter((i) => !i.tbd && i.amount > 0).forEach((item) => {
      if (item.group !== group) {
        group = item.group;
        const h = document.createElement('div');
        h.className = 'calc-sum__group';
        h.textContent = group;
        host.append(h);
      }
      const row = document.createElement('div');
      row.className = 'calc-sum__row';
      const name = document.createElement('span');
      name.textContent = item.qty > 1 && item.kind === 'number'
        ? `${item.label} × ${item.qty}` : item.label;
      const sum = document.createElement('span');
      sum.className = 'mono';
      sum.textContent = money(item.amount);
      row.append(name, sum);
      host.append(row);
    });
  }

  function renderTbd(state) {
    const host = out('tbd');
    if (!host) return;
    const list = state.items.filter((i) => i.tbd);
    host.hidden = list.length === 0;
    const ul = host.querySelector('ul');
    if (!ul) return;
    ul.textContent = '';
    list.forEach((i) => {
      const li = document.createElement('li');
      li.textContent = i.label;
      ul.append(li);
    });
  }

  /* Самые крупные способы удешевить именно эту конфигурацию. Галочку можно
     снять, радиокнопку — только заменить на более дешёвую в своей группе,
     лишние смены — свести в одну. */
  function cuts(state) {
    const list = [];
    const W = {
      remove: root.dataset.wordRemove || 'Убрать',
      instead: root.dataset.wordInstead || 'вместо',
      oneShift: root.dataset.wordOneshift || 'Снять за одну смену',
      qOpen: root.dataset.wordQuoteOpen || '\u00ab',
      qClose: root.dataset.wordQuoteClose || '\u00bb',
    };
    /* По-русски и по-казахски название статьи внутри фразы идёт со строчной
       («убрать: цветокоррекция»), по-английски — нет: «Drop: vfx» выглядит
       опечаткой. Регистр и кавычки задаёт разметка страницы. Строчной делаем
       только первую букву и только у обычных слов: toLowerCase() на всей
       строке превращал «VFX — визуальные эффекты» в «vfx», то есть в опечатку
       на всех трёх языках. */
    const cas = root.dataset.wordLowercase === 'off'
      ? (t) => t
      : (t) => (/^\p{Lu}\p{Lu}/u.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));

    state.items.forEach((i) => {
      if (i.tbd || i.amount <= 0) return;
      if ('noCut' in i.el.dataset) return;
      if (i.kind === 'checkbox' || i.kind === 'number') {
        list.push({ text: `${W.remove}: ${cas(i.label)}`, save: i.amount * gross });
      }
    });

    const seen = new Set();
    state.items.forEach((i) => {
      if (i.kind !== 'radio' || seen.has(i.el.name)) return;
      seen.add(i.el.name);
      const siblings = [...root.querySelectorAll(`input[name="${i.el.name}"][data-price]`)];
      /* Предлагаем шаг вниз, а не самое дешёвое: «лёгкий комплект вместо
         полного» — это уже другой фильм, а «средний вместо полного» — решение,
         которое продюсер действительно обсуждает с клиентом. Варианты с
         data-no-cut («съёмки нет», «транспорт не нужен») из совета исключены:
         это не экономия, а отказ от съёмки. */
      const cheaper = siblings
        .filter((el) => !('noCut' in el.dataset))
        .map((el) => ({ el, price: Number(el.dataset.price || 0) }))
        .filter((o) => o.price < Number(i.el.dataset.price || 0))
        .sort((a, b) => b.price - a.price)[0];
      if (!cheaper) return;
      const delta = (Number(i.el.dataset.price) - cheaper.price) * multiplier(i.el, state.counts);
      if (delta > 0) {
        list.push({
          text: `${cheaper.el.dataset.calcLabel} ${W.instead} ${W.qOpen}${cas(i.label)}${W.qClose}`,
          save: delta * gross,
        });
      }
    });

    if (state.counts.days > 1) {
      const perShift = state.items
        .filter((i) => !i.tbd && (i.el.dataset.per || '').includes('shift'))
        .reduce((s, i) => s + i.amount, 0);
      const save = (perShift / state.counts.days) * (state.counts.days - 1);
      if (save > 0) list.push({ text: W.oneShift, save: save * gross });
    }

    /* Ниже 50 000 ₸ совет не стоит строки: он вытесняет настоящие рычаги. */
    return list.filter((c) => c.save >= 50000).sort((a, b) => b.save - a.save).slice(0, 6);
  }

  function renderCuts(state) {
    const host = out('cuts');
    if (!host) return;
    const ul = host.querySelector('ul');
    const list = cuts(state);
    host.hidden = list.length === 0;
    if (!ul) return;
    ul.textContent = '';
    list.forEach((c) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = c.text;
      const sum = document.createElement('span');
      sum.className = 'mono calc-cut__save';
      sum.textContent = `−${money(c.save)}`;
      li.append(name, sum);
      ul.append(li);
    });
  }

  function brief(state) {
    const pack = root.querySelector('input[name="package"]:checked');
    const lines = [root.dataset.briefTitle || 'Расчёт с калькулятора firmachi.kz'];
    const project = root.querySelector('[data-calc-project]');
    const title = project && project.value.trim();
    if (title) lines.push(`${project.dataset.calcLabel || 'Проект'}: ${title}`);
    if (pack) lines.push(`${pack.dataset.calcLabel}`);
    /* Число смен клиент не выбирает — это решение продюсера по объёму задачи.
       В бриф оно попадает только если человек сам поднял его в подробном режиме. */
    const counters = ['days', 'videos', 'langs']
      .filter((k) => k !== 'days' || state.counts.days > 1)
      .map((k) => { const el = field(k); return el ? `${el.dataset.calcLabel}: ${state.counts[k]}` : ''; })
      .filter(Boolean);
    if (counters.length) lines.push(counters.join(' · '));
    lines.push('');
    /* Раздел одной строкой, состав — второй: в поле «Задача» это читается,
       а построчный список из полусотни пунктов пугал человека ещё до отправки. */
    let group = null;
    let bucket = [];
    let sum = 0;
    const flush = () => {
      if (group === null) return;
      lines.push(`${group} — ${money(sum)}`);
      lines.push(`  ${bucket.join(', ')}`);
    };
    state.items.filter((i) => !i.tbd && i.amount > 0).forEach((i) => {
      if (i.group !== group) { flush(); group = i.group; bucket = []; sum = 0; }
      bucket.push(`${i.label}${i.qty > 1 && i.kind === 'number' ? ` × ${i.qty}` : ''}`);
      sum += i.amount;
    });
    flush();
    const tbd = state.items.filter((i) => i.tbd);
    if (tbd.length) {
      lines.push('', `${root.dataset.briefTbd || 'Под задачу'}: ${tbd.map((i) => i.label).join(', ')}`);
    }
    lines.push('', `${root.dataset.briefTotal || 'Предварительно'}: ${money(rounded(state.total))}`);
    return lines.join('\n');
  }

  let counted = false;
  function render() {
    const state = compute();
    const set = (key, value) => outAll(key).forEach((el) => { el.textContent = value; });
    set('base', money(state.base));
    set('contingency', money(state.contingency));
    set('fee', money(state.fee));
    set('net', money(state.net));
    set('vat', money(state.vat));
    set('total', money(rounded(state.total)));
    set('groups', [...new Set(state.items.filter((i) => !i.tbd && i.amount > 0)
      .map((i) => i.group).filter(Boolean))].join(' · '));
    renderLines(state);
    renderTbd(state);
    renderCuts(state);
    syncSimple();

    const message = document.querySelector('form[data-lead-form] [name="message"]');
    if (message && !message.dataset.touched) message.value = brief(state);
    /* Скрытое поле service есть только в компактной форме калькулятора: на
       странице контактов это <select>, и его трогать нельзя. */
    const svc = document.querySelector('form[data-lead-form] input[type="hidden"][name="service"]');
    const pack = root.querySelector('input[name="package"]:checked');
    if (svc && pack) svc.value = pack.dataset.calcLabel || '';
    const copy = out('brief');
    if (copy) copy.dataset.brief = brief(state);

    if (!counted && typeof gtag === 'function') {
      counted = true;
      gtag('event', 'calculator_used', { page_path: location.pathname });
    }
  }

  /* ---- быстрый режим: три вопроса вместо десяти шагов ------------------ */
  /* Кнопки ничего не считают сами — они переключают те же поля подробной
     сметы, поэтому обе панели всегда показывают одну и ту же сумму, а цены
     по-прежнему живут в одном месте разметки. */
  const byId = (id) => root.querySelector(`#${CSS.escape(id)}`);

  function runCmds(str) {
    (str || '').trim().split(/\s+/).filter(Boolean).forEach((tok) => {
      if (tok.startsWith('!')) {
        const el = byId(tok.slice(1));
        if (el) el.checked = false;
        return;
      }
      if (tok.includes('=')) {
        const [name, value] = tok.split('=');
        const el = field(name) || byId(name);
        if (!el) return;
        if (el.type === 'checkbox' || el.type === 'radio') el.checked = value !== '0';
        else el.value = value;
        return;
      }
      const el = byId(tok);
      if (el) el.checked = true;
    });
  }

  /* "cast-lead" — стоит ли галочка; "days>0" — сравнение значения счётчика. */
  function truthy(expr) {
    const e = (expr || '').trim();
    if (!e) return false;
    const m = e.match(/^([\w-]+)\s*(>=|<=|>|<|=)\s*(-?\d+)$/);
    if (m) {
      const el = field(m[1]) || byId(m[1]);
      if (!el) return false;
      const v = Number(el.value);
      const t = Number(m[3]);
      return m[2] === '>' ? v > t : m[2] === '<' ? v < t
        : m[2] === '>=' ? v >= t : m[2] === '<=' ? v <= t : v === t;
    }
    const el = byId(e);
    return !!(el && el.checked);
  }

  function syncSimple() {
    root.querySelectorAll('[data-calc-chip]').forEach((b) => {
      b.setAttribute('aria-pressed', truthy(b.dataset.chipIs) ? 'true' : 'false');
    });
    root.querySelectorAll('[data-calc-pick]').forEach((b) => {
      const el = field(b.dataset.calcPick);
      const on = !!el && String(el.value) === String(b.dataset.value);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    root.querySelectorAll('[data-calc-when]').forEach((el) => {
      el.hidden = !truthy(el.dataset.calcWhen);
    });
  }

  root.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-calc-pick]');
    if (pick) {
      const el = field(pick.dataset.calcPick);
      if (el) el.value = pick.dataset.value;
      render();
      return;
    }
    const chip = e.target.closest('[data-calc-chip]');
    if (chip) {
      runCmds(truthy(chip.dataset.chipIs) ? chip.dataset.chipOff : chip.dataset.chipOn);
      render();
    }
  });

  /* ---- пресеты и события ----------------------------------------------- */
  function applyPreset(name) {
    const p = PRESETS[name];
    if (!p) return;
    root.querySelectorAll('input[type="checkbox"][data-price], input[type="checkbox"][data-tbd]')
      .forEach((el) => { el.checked = p.checks.includes(el.id); });
    Object.entries(p.radios).forEach(([group, id]) => {
      const el = root.querySelector(`#${id}`);
      if (el) el.checked = true;
    });
    Object.entries(p.numbers).forEach(([name_, value]) => {
      const el = field(name_) || root.querySelector(`#${name_}`);
      if (el) el.value = value;
    });
  }

  root.addEventListener('change', (e) => {
    if (e.target.name === 'package') applyPreset(e.target.value);
    render();
  });
  root.addEventListener('input', (e) => {
    if (e.target.type === 'number' || 'calcProject' in e.target.dataset) render();
  });

  /* Заявка: как только человек правит текст сам, перестаём его перезаписывать. */
  const message = document.querySelector('form[data-lead-form] [name="message"]');
  if (message) message.addEventListener('input', () => { message.dataset.touched = '1'; });

  /* После успешной отправки lead.js делает form.reset() и вычищает скрытый
     расчёт. Возвращаем его, иначе вторая заявка подряд уедет пустой. */
  const leadForm = document.querySelector('form[data-lead-form]');
  if (leadForm) leadForm.addEventListener('reset', () => setTimeout(render));

  /* Копирование расчёта — чтобы отправить его коллеге или нам в WhatsApp. */
  const copy = out('brief');
  if (copy && navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(copy.dataset.brief || '');
        const done = copy.dataset.doneLabel;
        if (done) {
          const was = copy.textContent;
          copy.textContent = done;
          setTimeout(() => { copy.textContent = was; }, 2000);
        }
      } catch { /* буфер недоступен — расчёт всё равно виден на странице */ }
    });
  }

  const start = root.querySelector('input[name="package"]:checked');
  if (start) applyPreset(start.value);
  render();
})();
