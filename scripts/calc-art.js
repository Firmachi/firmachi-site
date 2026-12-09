/* Жидкая графика под стеклом карточки с суммой.

   Картинка не лежит в assets, а рисуется здесь: это шумовое поле, дважды
   свёрнутое само в себя (domain warp) и подсвеченное как поверхность жидкости.
   Так она весит ноль байт, не тянется из сети и у каждой карточки своя.

   Рисуем нарочно мелко — 160–240 px по ширине. Поверх лежит .calc-glass__pane с
   backdrop-filter: blur(26px), он всё равно размоет результат в мягкое пятно,
   поэтому полное разрешение — выброшенные миллисекунды. Поле считается
   кусками по кадрам, так что длинная прокрутка страницы не дёргается.

   Разметку (canvas + стекло) добавляет тоже этот файл. Без JS карточка
   остаётся плоской чёрной — как была до стекла. */

const PALETTE = [
  '#07080a', // тень
  '#141618',
  '#1b2f36', // тёмная бирюза
  '#3d7688', // teal-dusk
  '#191214',
  '#8e3122',
  '#b8402c', // red-clay
  '#d8a874', // sand, самый свет
];
/* Расположение складок. Менять, только если хочется другую картинку: число
   ни на что, кроме неё, не влияет. */
const SEED = 68;
const SCALE = 0.68;
const WARP = 3.2;
const ANGLE = -0.5;
const GLOSS = 0.5;
const VEINS = 0.5;

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/* mulberry32: короткий воспроизводимый ГПСЧ, чтобы у карточки с одним и тем же
   seed всегда была одна и та же картинка. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Градиентный шум, сложенный в октавы с поворотом между ними. */
function makeFbm(seed) {
  const r = rng(seed);
  const perm = new Uint8Array(512);
  const grad = new Float32Array(512);
  const p = [];
  for (let i = 0; i < 256; i++) p.push(i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    const t = p[i];
    p[i] = p[j];
    p[j] = t;
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  for (let i = 0; i < 256; i++) {
    const a = r() * Math.PI * 2;
    grad[i * 2] = Math.cos(a);
    grad[i * 2 + 1] = Math.sin(a);
  }

  const noise = (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const X = xi & 255;
    const Y = yi & 255;
    const h00 = perm[X + perm[Y]] * 2;
    const h10 = perm[X + 1 + perm[Y]] * 2;
    const h01 = perm[X + perm[Y + 1]] * 2;
    const h11 = perm[X + 1 + perm[Y + 1]] * 2;
    const d00 = grad[h00] * xf + grad[h00 + 1] * yf;
    const d10 = grad[h10] * (xf - 1) + grad[h10 + 1] * yf;
    const d01 = grad[h01] * xf + grad[h01 + 1] * (yf - 1);
    const d11 = grad[h11] * (xf - 1) + grad[h11 + 1] * (yf - 1);
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    return d00 + u * (d10 - d00) + v * (d01 - d00 + u * (d11 - d01 - d10 + d00));
  };

  return (x, y, octaves) => {
    let sum = 0;
    let amp = 0.5;
    for (let i = 0; i < octaves; i++) {
      sum += amp * noise(x, y);
      const nx = 1.6 * x + 1.2 * y + 7.1;
      y = -1.2 * x + 1.6 * y + 3.3;
      x = nx;
      amp *= 0.5;
    }
    return sum;
  };
}

/* Задание на отрисовку: step(rows) считает очередные строки поля и возвращает
   true, когда картинка готова. */
function createJob(w, h, seed) {
  const stops = PALETTE.map((c, i) => ({ t: i / (PALETTE.length - 1), c: hexToRgb(c) }));
  const fbm = makeFbm(seed * 977 + 13);
  const r = rng(seed + 1);
  const ox = r() * 50;
  const oy = r() * 50;
  const angle = ANGLE + (r() - 0.5) * 0.5;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const m = Math.min(w, h);
  const F = new Float32Array(w * h);
  const Q = new Float32Array(w * h);
  const pixels = new Uint8ClampedArray(w * h * 4);
  let row = 0;

  const field = (y) => {
    for (let x = 0; x < w; x++) {
      const u = (x - w / 2) / m;
      const v = (y - h / 2) / m;
      const px = (u * ca - v * sa) * SCALE + ox;
      const py = (u * sa + v * ca) * SCALE + oy;
      const qx = fbm(px, py, 3);
      const qy = fbm(px + 5.2, py + 1.3, 3);
      const rx = fbm(px + WARP * qx + 1.7, py + WARP * qy + 9.2, 3);
      const ry = fbm(px + WARP * qx + 8.3, py + WARP * qy + 2.8, 3);
      F[y * w + x] = fbm(px + WARP * rx, py + WARP * ry, 4);
      Q[y * w + x] = Math.sqrt(qx * qx + qy * qy);
    }
  };

  /* Нормируем поле по собственным процентилям, иначе часть seed-ов укладывается
     в треть палитры и картинка выходит вялой. Процентили берём по выборке: при
     50 000 пикселей полная сортировка — лишняя работа. */
  let lo = 0;
  let hi = 1;
  let k = 1;
  const slopeK = () => k * m * 0.012;

  const normalize = () => {
    const sample = [];
    const stride = Math.max(1, Math.floor(F.length / 4096));
    for (let i = 0; i < F.length; i += stride) sample.push(F[i]);
    sample.sort((a, b) => a - b);
    lo = sample[Math.floor(sample.length * 0.02)];
    hi = sample[Math.floor(sample.length * 0.98)];
    k = 1 / (hi - lo || 1);
  };

  /* Раскраска идёт такими же строками, как и само поле. Одним проходом она
     съедала до 300 мс — на глаз это пропущенные кадры ровно в тот момент,
     когда человек доскроллил до карточки. */
  const colorRow = (y) => {
    const lx = -0.55;
    const ly = -0.65;
    const lz = 0.52;
    const slope = slopeK();
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let t = (F[i] - lo) * k;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      let j = 1;
      while (j < stops.length - 1 && stops[j].t < t) j++;
      const a = stops[j - 1];
      const b = stops[j];
      let f = (t - a.t) / (b.t - a.t || 1);
      f = f < 0 ? 0 : f > 1 ? 1 : f;
      f = f * f * (3 - 2 * f);
      /* Наклон поля = нормаль поверхности: из неё рассеянный свет и узкий
         блик, из Q — тонкая штриховка вдоль складок и тёмные прожилки. */
      const gx = (F[x < w - 1 ? i + 1 : i] - F[x > 0 ? i - 1 : i]) * slope;
      const gy = (F[y < h - 1 ? i + w : i] - F[y > 0 ? i - w : i]) * slope;
      const nd = (-gx * lx - gy * ly + lz) / Math.sqrt(gx * gx + gy * gy + 1);
      const spec = Math.pow(nd > 0 ? nd : 0, 24) * GLOSS * 255;
      const silk = 1 + 0.035 * Math.sin(t * 150 + Q[i] * 24);
      const vein = VEINS * Math.max(0, 1 - Math.abs(Q[i] - 0.42) * 14) * 0.6;
      const lit = (0.82 + 0.28 * nd) * silk * (1 - vein);
      pixels[i * 4] = (a.c[0] + (b.c[0] - a.c[0]) * f) * lit + spec;
      pixels[i * 4 + 1] = (a.c[1] + (b.c[1] - a.c[1]) * f) * lit + spec;
      pixels[i * 4 + 2] = (a.c[2] + (b.c[2] - a.c[2]) * f) * lit + spec;
      pixels[i * 4 + 3] = 255;
    }
  };

  let crow = 0;

  return {
    width: w,
    height: h,
    pixels,
    /* Две фазы по строкам: сначала поле, потом цвет. Между ними один раз
       считаются процентили — для них нужно всё поле целиком. */
    step(rows) {
      const n = Math.max(1, rows);
      if (row < h) {
        const end = Math.min(h, row + n);
        while (row < end) field(row++);
        if (row >= h) normalize();
        return false;
      }
      const end = Math.min(h, crow + n);
      while (crow < end) colorRow(crow++);
      return crow >= h;
    },
  };
}

/* Одна общая очередь: если на странице две карточки, они не конкурируют за
   кадр, а тратят по 6 мс каждая по очереди. */
const queue = [];
let pumping = false;

function pump() {
  if (pumping) return;
  pumping = true;
  const tick = () => {
    const until = performance.now() + 6;
    while (queue.length && performance.now() < until) {
      const head = queue[0];
      if (head.job.step(6)) {
        queue.shift();
        head.done();
      }
    }
    if (queue.length) requestAnimationFrame(tick);
    else pumping = false;
  };
  requestAnimationFrame(tick);
}

function paintInto(canvas, seed) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const w = Math.round(Math.min(240, Math.max(160, rect.width / 2.2)));
  const h = Math.round(Math.min(420, Math.max(160, w * (rect.height / rect.width))));
  const job = createJob(w, h, seed);
  canvas.width = w;
  canvas.height = h;
  queue.push({
    job,
    done() {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.putImageData(new ImageData(job.pixels, w, h), 0, 0);
      canvas.dataset.ready = '';
    },
  });
  pump();
}

/* Блик на стекле идёт за курсором. Пишем две переменные в style карточки —
   перерисовки разметки не происходит, меняется только градиент в .calc-glass__pane. */
function trackPointer(card) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let raf = 0;
  let gx = 0;
  let gy = 0;
  const write = () => {
    raf = 0;
    card.style.setProperty('--gx', gx.toFixed(3));
    card.style.setProperty('--gy', gy.toFixed(3));
  };
  const move = (event) => {
    if (event.pointerType === 'touch') return;
    const r = card.getBoundingClientRect();
    gx = ((event.clientX - r.left) / r.width) * 2 - 1;
    gy = ((event.clientY - r.top) / r.height) * 2 - 1;
    if (!raf) raf = requestAnimationFrame(write);
  };
  const leave = () => {
    gx = 0;
    gy = 0;
    if (!raf) raf = requestAnimationFrame(write);
  };
  card.addEventListener('pointermove', move);
  card.addEventListener('pointerleave', leave);
}

const cards = [...document.querySelectorAll('.calc-result, .calc-sum')];

cards.forEach((card, i) => {
  const canvas = document.createElement('canvas');
  canvas.className = 'calc-glass__art';
  canvas.setAttribute('aria-hidden', 'true');
  const pane = document.createElement('div');
  pane.className = 'calc-glass__pane';
  pane.setAttribute('aria-hidden', 'true');
  card.prepend(pane);
  card.prepend(canvas);
  trackPointer(card);

  /* Подробный расчёт лежит в <details>: пока он закрыт, у его карточки нулевой
     размер и считать нечего. Поэтому ждём, когда она реально окажется в кадре. */
  const seed = SEED + i * 29;
  if (typeof IntersectionObserver === 'undefined') {
    paintInto(canvas, seed);
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      paintInto(canvas, seed);
    },
    { rootMargin: '200px' }
  );
  io.observe(card);
});
