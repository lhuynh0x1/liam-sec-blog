// Twinkling stars with an occasional shooting star. Holds still for visitors
// who prefer reduced motion.
import { beam } from './beam.js';

const canvas = document.getElementById('stars');
const ctx = canvas.getContext('2d');
const still = matchMedia('(prefers-reduced-motion: reduce)');
let stars = [], meteor = null, nextMeteor = 2500, width, height;

function resize() {
  const dpr = Math.min(devicePixelRatio, 2);
  width = innerWidth;
  height = innerHeight;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  stars = Array.from({ length: Math.min(width * height / 5500, 240) }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    r: 0.4 + Math.random() ** 3 * 1.4,
    lit: 0,
    phase: Math.random() * 6.3,
    speed: 0.0004 + Math.random() * 0.0012,
  }));
  if (still.matches) draw(0);
}

function draw(t) {
  ctx.clearRect(0, 0, width, height);
  const b = beam.now;
  for (const s of stars) {
    // 1 in the middle of the searchlight, fading to 0 at its edges
    const lit = b ? Math.max(0, 1 - Math.abs(Math.atan2(b.y - s.y, b.x - s.x) * 180 / Math.PI - b.angle) / 8) : 0;
    s.lit += (lit - s.lit) * 0.1;
    ctx.globalAlpha = Math.min(1, 0.55 + 0.4 * Math.sin(s.phase + t * s.speed) + s.lit);
    ctx.fillStyle = s.lit > 0.2 ? '#ffe3b0' : '#e8eeff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * (1 + s.lit), 0, 7);
    ctx.fill();
    if (s.r > 1.4) {
      ctx.globalAlpha *= 0.4;
      ctx.fillRect(s.x - s.r * 5, s.y - 0.3, s.r * 10, 0.6);
      ctx.fillRect(s.x - 0.3, s.y - s.r * 5, 0.6, s.r * 10);
    }
  }
  if (meteor) {
    const { x, y, start } = meteor;
    const p = (t - start) / 900;
    if (p >= 1) meteor = null;
    else {
      const hx = x + p * 420, hy = y + p * 190;
      const tail = ctx.createLinearGradient(hx, hy, hx - 150, hy - 68);
      tail.addColorStop(0, '#fff');
      tail.addColorStop(1, 'transparent');
      ctx.globalAlpha = Math.sin(p * Math.PI);
      ctx.strokeStyle = tail;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx - 150, hy - 68);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function tick(t) {
  if (still.matches) return;
  if (!meteor && t > nextMeteor) {
    meteor = { x: Math.random() * width * 0.8, y: Math.random() * height * 0.35, start: t };
    nextMeteor = t + 4000 + Math.random() * 6000;
  }
  draw(t);
  requestAnimationFrame(tick);
}

still.addEventListener('change', () => requestAnimationFrame(tick));
addEventListener('resize', resize);
resize();
requestAnimationFrame(tick);
