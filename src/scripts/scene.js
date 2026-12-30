import { beam } from './beam.js';

// The watchtower's searchlight follows the pointer and sweeps by itself when
// nobody is pointing. The ridges shift slightly to give the range some depth.
const scene = document.querySelector('.scene');
const light = document.getElementById('searchlight');
const lamp = document.getElementById('lamp');
const layers = [...scene.querySelectorAll('[data-depth]')];
const still = matchMedia('(prefers-reduced-motion: reduce)');
const IDLE = 3500;
let pointer = null, movedAt = -IDLE, angle = 14, shift = 0, frame = 0, visible = false;

addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  pointer = { x: e.clientX, y: e.clientY };
  movedAt = performance.now();
}, { passive: true });

function tick(t) {
  frame = requestAnimationFrame(tick);
  const box = lamp.getBoundingClientRect();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  let target = 26 + 24 * Math.sin(t / 3800);
  if (pointer && t - movedAt < IDLE) {
    // 0 points left and 90 points straight up; the light stays above the ground
    target = Math.atan2(y - pointer.y, x - pointer.x) * 180 / Math.PI;
    if (target < -90) target += 360;
    target = Math.max(-6, Math.min(186, target));
  }
  angle += (target - angle) * 0.06;
  light.setAttribute('transform', `rotate(${angle.toFixed(2)} 1302 169)`);
  beam.now = { x, y, angle };

  shift += ((pointer ? pointer.x / innerWidth - 0.5 : 0) - shift) * 0.05;
  for (const layer of layers) {
    const depth = Number(layer.dataset.depth);
    const drop = Math.min(scrollY, 700) * (1 - depth) * 0.09;
    layer.setAttribute('transform', `translate(${(-32 - shift * 50 * depth).toFixed(2)} ${drop.toFixed(2)}) scale(1.04 1)`);
  }
}

function update() {
  cancelAnimationFrame(frame);
  beam.now = null;
  if (visible && !still.matches) frame = requestAnimationFrame(tick);
}
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); }).observe(scene);
still.addEventListener('change', update);
