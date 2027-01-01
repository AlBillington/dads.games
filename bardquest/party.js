// Fireworks over the whole window. Nothing here is drawn for people who ask for less motion.
const BRIGHT = ['#ffc14d', '#ff7bd5', '#6fb7ff', '#3ff0a5', '#ff6b6b', '#ffffff', '#b9a2ff'];
const DEEP = ['#f08a00', '#d81f9a', '#1473e6', '#00a866', '#e5263f', '#7a3ff0', '#00a3c4'];   // these show up on white
const onDark = () => document.documentElement.dataset.theme === 'dark';
const pick = list => list[Math.floor(Math.random() * list.length)], between = (a, b) => a + Math.random() * (b - a);
let canvas = null, ctx, frame = 0, bits = [], queue = [], last = 0;

export function stopParty() {
  cancelAnimationFrame(frame);
  canvas?.remove();
  canvas = null; frame = 0; bits = []; queue = [];
}

// A firework at a point in the window (0 to 1 each way): a ring of sparks and a glitter core.
function firework(x, y, count, power = 1) {
  const paint = onDark() ? BRIGHT : DEEP, color = pick(paint), second = pick(paint), cx = x * innerWidth, cy = y * innerHeight;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * 2 * Math.PI, speed = (i % 3 ? between(330, 430) : between(60, 260)) * power;
    bits.push({ x: cx, y: cy, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, size: between(2, 3.6), color: i % 3 ? color : second, age: 0, life: between(0.9, 1.7), drag: 2.1, fall: 160 });
  }
}

/** size: 'small' while a song is playing, 'big' for a high score, 'huge' for a flawless one. */
export function party(size) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!canvas) {
    canvas = Object.assign(document.createElement('canvas'), { id: 'party' });
    canvas.setAttribute('aria-hidden', 'true');
    document.body.append(canvas);
    ctx = canvas.getContext('2d');
  }
  const now = performance.now(), at = (ms, run) => queue.push({ at: now + ms, run });
  if (size === 'small') [[0.12, 0.16], [0.88, 0.16], [0.3, 0.1], [0.7, 0.1]].forEach(([x, y], i) => at(i * 160, () => firework(x, y, 55, 0.8)));
  else {
    const shots = size === 'huge' ? 34 : 18;
    for (let i = 0; i < shots; i++) at(i * 190, () => firework(between(0.08, 0.92), between(0.08, 0.55), 80, between(0.8, 1.35)));
    // Finish with a row of them going off together.
    for (const x of [0.1, 0.3, 0.5, 0.7, 0.9]) at(shots * 190 + 250, () => firework(x, between(0.15, 0.35), 90, 1.3));
  }
  if (!frame) { last = now; frame = requestAnimationFrame(draw); }
}

function draw(now) {
  const dt = Math.min(0.04, Math.max(0, now - last) / 1000), dpr = Math.min(2, devicePixelRatio || 1);
  last = now;
  const ready = queue.filter(q => q.at <= now);
  queue = queue.filter(q => q.at > now);
  for (const q of ready) q.run();
  const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  ctx.lineCap = 'round';
  if (onDark()) ctx.globalCompositeOperation = 'lighter';   // sparks add up where they cross, which on white would wash them out
  for (const b of bits) {
    b.age += dt;
    const slow = Math.exp(-b.drag * dt);
    b.vx *= slow; b.vy = b.vy * slow + b.fall * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    const left = 1 - b.age / b.life;
    if (left <= 0) continue;
    // A streak along its path, brightest when new.
    ctx.globalAlpha = left;
    ctx.strokeStyle = b.color; ctx.lineWidth = b.size;
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.05, b.y - b.vy * 0.05); ctx.stroke();
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  bits = bits.filter(b => b.age < b.life && b.y < innerHeight + 60);
  if (bits.length || queue.length) frame = requestAnimationFrame(draw); else stopParty();
}
