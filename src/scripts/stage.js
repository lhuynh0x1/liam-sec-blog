import { Raycaster, Sphere, Vector2, Vector3 } from 'three';
import { createGlobe, toVector } from './globe.js';

// Runs the globe behind the top of the home page. Every alert on it is an
// article: the globe turns to each one in turn, once round, then rests.
const stage = document.querySelector('.stage');
const canvas = document.getElementById('globe');
const narrow = matchMedia('(max-width: 920px)');
const card = document.getElementById('alert');
const articles = JSON.parse(card.dataset.articles);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const HOLD = 6500; // ms on each article
const SPOTS = [[42, -71], [51, 0], [1, 103], [-23, -46], [36, 139], [-1, 36], [37, -120], [19, 73], [-33, 150], [59, 18], [25, 55], [-33, 19], [45, -93], [40, 116]];

export function start() {
  const places = articles.map((_, i) => {
    const [lat, lon] = SPOTS[i % SPOTS.length];
    // Past the end of the list, reuse the spots a little to one side
    return [lat, lon + Math.floor(i / SPOTS.length) * 9];
  });
  const spots = places.map(p => toVector(...p));
  const view = createGlobe(canvas, places);
  const { globe, camera, uniforms, arc } = view;

  let width, height, frame = 0, visible = true, active = 0, changedAt = 0, turns = 0, restUntil = 0;
  let yaw = -places[0][1] * Math.PI / 180 - 1.1, pitch = 0.1, drag = null, dragged = false;
  let last = 0;
  const began = performance.now();
  let aim = { yaw: 0, pitch: 0 }, hover = null, mouse = null, scrolled = 0;
  const ray = new Raycaster(), ball = new Sphere(), hit = new Vector3(), point = new Vector3(), corner = new Vector2();

  function lookAt(i) {
    // A little left of the middle, and higher on phones, where the globe sits low
    const goal = -places[i][1] * Math.PI / 180 - (narrow.matches ? 0.1 : 0.42);
    // The shortest way round
    aim.yaw = yaw + Math.atan2(Math.sin(goal - yaw), Math.cos(goal - yaw));
    aim.pitch = places[i][0] * Math.PI / 180 * 0.72 - (narrow.matches ? 0.55 : 0);
  }

  function show(i, now, turn = true) {
    if (i !== active) view.connect(active, i);
    active = i;
    changedAt = now;
    if (turn) lookAt(i);
    card.classList.remove('on');
    if (still.matches) fill();
  }

  function fill() {
    const a = articles[active];
    card.href = a.url;
    card.querySelector('span').textContent = a.section;
    card.querySelector('strong').textContent = a.title;
    card.classList.add('on');
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    view.resize(width, height, Math.min(devicePixelRatio, 1.75));
    if (still.matches) requestAnimationFrame(paint);
  }

  // Where the globe sits: beside the headline first, then close up beside the terminal
  function layout() {
    const h = Math.tan(17.5 * Math.PI / 180) * 4.2, w = h * width / height;
    const p = scrolled * scrolled * (3 - 2 * scrolled);
    const mix = (a, b) => a + (b - a) * p;
    if (narrow.matches) view.place(0, mix(-0.92, -0.1) * h, mix(Math.min(w * 1.15, h * 0.62), h * 0.9));
    else view.place(mix(0.5, -0.85) * w, mix(-0.07, -0.12) * h, mix(0.83, 1.25) * h);
    // On a phone the terminal covers the globe, so the globe steps back
    canvas.style.opacity = narrow.matches ? 1 - p * 0.75 : '';
  }

  function trackPointer() {
    hover = null;
    const lift = uniforms.uPointer.value;
    let on = 0;
    if (mouse && !drag) {
      corner.set(mouse.x / width * 2 - 1, 1 - mouse.y / height * 2);
      ray.setFromCamera(corner, camera);
      ball.set(globe.position, globe.scale.x);
      if (ray.ray.intersectSphere(ball, hit)) {
        globe.worldToLocal(hit).normalize();
        lift.set(hit.x, hit.y, hit.z, lift.w);
        on = 1;
        const nearest = spots.reduce((best, s, i) => s.distanceTo(hit) < spots[best].distanceTo(hit) ? i : best, 0);
        if (spots[nearest].distanceTo(hit) < 0.13) hover = nearest;
      }
    }
    lift.w += (on - lift.w) * 0.12;
    stage.style.cursor = drag ? 'grabbing' : hover !== null ? 'pointer' : on ? 'grab' : '';
  }

  function placeCard() {
    point.copy(spots[active]).multiplyScalar(1.05);
    globe.localToWorld(point);
    const facing = globe.localToWorld(hit.copy(spots[active])).sub(globe.position).normalize().z;
    point.project(camera);
    const x = (point.x + 1) / 2 * width, y = (1 - point.y) / 2 * height;
    const left = Math.max(16, Math.min(width - card.offsetWidth - 16, x - 28));
    const top = Math.max(narrow.matches ? height * 0.66 : 84, Math.min(height - card.offsetHeight - 16, y - card.offsetHeight - 34));
    card.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
    card.classList.toggle('away', facing < 0.25 || scrolled > 0.35);
  }

  function paint(now) {
    globe.rotation.set(pitch, yaw, 0);
    layout();
    globe.updateMatrixWorld();
    placeCard();
    view.draw(now, active);
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    scrolled = Math.min(1, Math.max(0, scrollY / Math.max(1, stage.offsetHeight - height)));
    const since = now - changedAt;
    const ease = 1 - Math.exp(-Math.min(now - last, 100) / 520);
    last = now;

    if (!drag && now > restUntil) {
      const drift = Math.sin(now / 4200) * 0.05;
      yaw += (aim.yaw + drift - yaw) * ease;
      pitch += (aim.pitch - pitch) * ease;
    }
    uniforms.uBuild.value = Math.min(1, (now - began) / 2600);
    // The line lands first, then the ground ripples and the card opens
    arc.material.uniforms.uHead.value = since / 1100;
    uniforms.uRipple.value.set(...spots[active], Math.max(0, since - 900) / 1500);
    if (since > 1000 && !card.classList.contains('on')) fill();

    const busy = drag || hover !== null || now < restUntil || card.matches(':hover, :focus');
    if (busy) changedAt = Math.max(changedAt, now - HOLD + 1500);
    else if (since > HOLD && turns < articles.length) { turns++; show((active + 1) % articles.length, now); }

    trackPointer();
    if (hover !== null && hover !== active) show(hover, now, false);
    paint(now);
  }

  const onPage = e => e.target !== canvas;
  stage.addEventListener('pointerdown', e => {
    if (e.button || onPage(e)) return;
    drag = { x: e.clientX, y: e.clientY, yaw, pitch };
    dragged = false;
  });
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'touch') mouse = onPage(e) ? null : { x: e.clientX, y: e.clientY };
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) dragged = true;
    yaw = aim.yaw = drag.yaw + dx / 260;
    pitch = aim.pitch = Math.max(-1, Math.min(1, drag.pitch + dy / 260));
    if (still.matches) requestAnimationFrame(paint);
  }, { passive: true });
  const drop = () => { if (drag && dragged) restUntil = performance.now() + 5000; drag = null; };
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);
  stage.addEventListener('click', e => {
    if (!dragged && hover !== null && !onPage(e)) location.href = articles[hover].url;
  });

  function run() {
    cancelAnimationFrame(frame);
    if (still.matches) {
      lookAt(active);
      yaw = aim.yaw;
      pitch = aim.pitch;
      uniforms.uRipple.value.w = 9;
      uniforms.uBuild.value = 1;
      fill();
      requestAnimationFrame(paint);
    } else if (visible) frame = requestAnimationFrame(tick);
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); }).observe(stage);
  new ResizeObserver(resize).observe(canvas);
  still.addEventListener('change', run);
  addEventListener('blur', () => { mouse = null; });

  resize();
  // The first alert waits until the land is in place
  show(0, began + (still.matches ? 0 : 1300));
  canvas.classList.add('ready');
}
