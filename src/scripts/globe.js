import {
  AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight,
  Float32BufferAttribute, Group, HemisphereLight, InstancedBufferAttribute, InstancedMesh, LinearFilter, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Points, QuadraticBezierCurve3, Quaternion, RingGeometry,
  Scene, ShaderMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, Vector4, WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COUNT, LAND } from './land.js';
import { CITIES, RANGES, ROUTES } from './places.js';

// The 3D globe itself: land built from hexagonal tiles that rise around the
// pointer and ripple outwards from an alert, with a day side and a night side
// where the cities light up. stage.js decides what it does.
const SUN = new Vector3(-0.8, 0.58, 0.1).normalize();
const ALERT = new Color('#ff5a3c');
const UP = new Vector3(0, 1, 0);

export function toVector(lat, lon, radius = 1) {
  const a = lat * Math.PI / 180, b = lon * Math.PI / 180;
  return new Vector3(Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)).multiplyScalar(radius);
}

const spread = n => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

function landSpots() {
  const bits = Uint8Array.from(atob(LAND), c => c.charCodeAt(0));
  const turn = 180 * (3 - Math.sqrt(5));
  const spots = [];
  for (let i = 0; i < COUNT; i++) {
    if (bits[i >> 3] & 1 << (i & 7)) spots.push([Math.asin(1 - 2 * (i + 0.5) / COUNT) * 180 / Math.PI, (i * turn + 180) % 360 - 180]);
  }
  return spots;
}

// How high each tile stands and how brightly it is lit at night
function survey(spots) {
  const peaks = RANGES.flatMap(([height, ...line]) => line.slice(1).flatMap((to, i) => {
    const a = toVector(...line[i]), b = toVector(...to);
    const steps = Math.ceil(a.angleTo(b) / 0.03);
    return Array.from({ length: steps + 1 }, (_, n) => [a.clone().lerp(b, n / steps).normalize(), height]);
  }));
  const cities = CITIES.map(([lat, lon, size]) => [toVector(lat, lon), size]);
  const data = new Float32Array(spots.length * 4);
  spots.forEach(([lat, lon], i) => {
    const v = toVector(lat, lon), chance = spread(i + 1);
    let height = 0, city = 0, near = 0;
    for (const [p, h] of peaks) height = Math.max(height, h * Math.exp(-v.distanceToSquared(p) / 0.0016));
    for (const [c, size] of cities) {
      const d = v.distanceToSquared(c);
      if (d > 0.12) continue;
      city = Math.max(city, size * Math.exp(-d / 0.0007));
      near += size * Math.exp(-d / 0.012);
    }
    // Towns scattered around the big cities
    if (chance < near * 0.28) city = Math.max(city, 0.2 + spread(i + 7) * 0.45);
    const ice = lat < -62 || (lat > 60 && lon > -58 && lon < -18) ? 1 : 0;
    data.set([height * (0.6 + chance * 0.55), city, chance, ice], i * 4);
  });
  return data;
}

function landTiles(spots, uniforms) {
  const tile = new CylinderGeometry(0.0069, 0.0077, 0.014, 6);
  tile.setAttribute('aTile', new InstancedBufferAttribute(survey(spots), 4));
  const material = new MeshStandardMaterial({ color: '#7f9ade', roughness: 0.62, metalness: 0.12, flatShading: true });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aTile; uniform vec4 uPointer; uniform vec4 uRipple; uniform float uBuild; uniform vec3 uSun;
        varying vec2 vGlow; varying vec4 vTile; varying float vNight;`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = position;
        vec3 spot = normalize(instanceMatrix[3].xyz);
        float near = smoothstep(0.3, 0.0, distance(spot, uPointer.xyz)) * uPointer.w;
        float away = acos(clamp(dot(spot, uRipple.xyz), -1.0, 1.0));
        float ring = exp(-pow((away - uRipple.w) * 15.0, 2.0)) * smoothstep(1.1, 0.1, uRipple.w);
        if (position.y > 0.0) transformed.y += aTile.x * 0.05 + near * (0.045 + aTile.z * 0.04) + ring * 0.075;
        // On load every tile drops into place, north to south
        float land = clamp(uBuild * 2.4 - (1.0 - spot.y) * 0.5 - aTile.z * 0.4, 0.0, 1.0);
        land = 1.0 - pow(1.0 - land, 3.0);
        transformed.xz *= land;
        transformed.y += (1.0 - land) * (0.25 + aTile.z * 0.5);
        vGlow = vec2(near + (1.0 - land), ring);
        vTile = aTile;
        vNight = smoothstep(0.12, -0.22, dot(normalize(mat3(modelMatrix) * spot), uSun));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGlow; varying vec4 vTile; varying float vNight;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= 0.72 + vTile.z * 0.4;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.82, 1.0), clamp(vTile.x * 0.75 + vTile.w * 0.5, 0.0, 1.0));
        diffuseColor.rgb *= (1.0 - 0.92 * clamp(vGlow.y, 0.0, 1.0)) * (1.0 - 0.85 * vNight * min(vTile.y * 2.0, 1.0));`)
      .replace('#include <emissivemap_fragment>', `
        totalEmissiveRadiance += vec3(0.14, 0.34, 1.0) * vGlow.x * 0.5 + vec3(1.0, 0.13, 0.05) * vGlow.y * 0.95
          + vec3(1.0, 0.47, 0.11) * vTile.y * vNight * 1.5 * (1.0 - clamp(vGlow.y, 0.0, 1.0))
          + vec3(0.008, 0.018, 0.055) * vNight;`);
  };

  const mesh = new InstancedMesh(tile, material, spots.length);
  const m = new Matrix4(), q = new Quaternion(), one = new Vector3(1, 1, 1);
  spots.forEach(([lat, lon], i) => {
    const v = toVector(lat, lon);
    mesh.setMatrixAt(i, m.compose(v, q.setFromUnitVectors(UP, v), one));
  });
  mesh.frustumCulled = false;
  return mesh;
}

// A blurred map of the land, so the sea can brighten towards the coast
function shallows(spots) {
  const soft = document.createElement('canvas');
  soft.width = soft.height = 32;
  let c = soft.getContext('2d');
  const fade = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  fade.addColorStop(0, 'rgb(255 255 255 / 0.2)');
  fade.addColorStop(1, 'rgb(255 255 255 / 0)');
  c.fillStyle = fade;
  c.fillRect(0, 0, 32, 32);
  const map = document.createElement('canvas');
  map.width = 1024;
  map.height = 512;
  c = map.getContext('2d');
  c.fillRect(0, 0, 1024, 512);
  for (const [lat, lon] of spots) {
    const w = Math.min(500, 26 / Math.max(0.05, Math.cos(lat * Math.PI / 180)));
    const x = (lon + 180) / 360 * 1024 - w / 2, y = (90 - lat) / 180 * 512 - 13;
    for (const shift of [-1024, 0, 1024]) if (x + shift < 1024 && x + shift + w > 0) c.drawImage(soft, x + shift, y, w, 26);
  }
  const texture = new CanvasTexture(map);
  texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
  return texture;
}

function sea(spots, uniforms) {
  return new Mesh(new SphereGeometry(0.998, 128, 96), new ShaderMaterial({
    uniforms: { ...uniforms, uMap: { value: shallows(spots) } },
    vertexShader: `varying vec3 vSpot; varying vec3 vN; varying vec3 vW;
      void main() { vSpot = position; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vSpot; varying vec3 vN; varying vec3 vW;
      uniform sampler2D uMap; uniform vec3 uSun; uniform vec4 uRipple; uniform float uBuild;
      void main() {
        vec3 s = normalize(vSpot), n = normalize(vN), eye = normalize(cameraPosition - vW);
        float lon = atan(s.x, s.z), lat = asin(clamp(s.y, -1.0, 1.0));
        float coast = texture2D(uMap, vec2(lon / 6.2831853 + 0.5, lat / 3.14159265 + 0.5)).r;
        float day = smoothstep(-0.25, 0.75, dot(n, uSun));
        vec3 color = mix(vec3(0.012, 0.018, 0.042), vec3(0.03, 0.085, 0.21), day);
        color += vec3(0.05, 0.3, 0.72) * coast * (0.09 + 0.5 * day) * uBuild;
        // Lines every 15 degrees
        vec2 cell = vec2(lon * cos(lat), lat) , step15 = vec2(0.2617994 * cos(lat), 0.2617994);
        vec2 off = abs(mod(cell + step15 * 0.5, step15) - step15 * 0.5);
        float line = max(smoothstep(0.0022, 0.0, off.x) * step(abs(lat), 1.4), smoothstep(0.0022, 0.0, off.y));
        color += vec3(0.16, 0.34, 0.8) * line * (0.1 + 0.16 * day);
        // Sunlight on the water
        color += vec3(0.3, 0.55, 1.0) * pow(max(dot(reflect(-uSun, n), eye), 0.0), 7.0) * 0.16;
        // Air, thickest at the edge
        color += vec3(0.18, 0.42, 1.0) * pow(1.0 - max(dot(n, eye), 0.0), 3.2) * (0.1 + day * 0.95);
        float away = acos(clamp(dot(s, uRipple.xyz), -1.0, 1.0));
        color += vec3(1.0, 0.24, 0.12) * exp(-pow((away - uRipple.w) * 34.0, 2.0)) * smoothstep(1.1, 0.1, uRipple.w) * 0.5;
        gl_FragColor = vec4(color, 1.0);
      }`,
  }));
}

function atmosphere(uniforms) {
  return new Mesh(new SphereGeometry(1.2, 96, 64), new ShaderMaterial({
    uniforms, side: BackSide, transparent: true, blending: AdditiveBlending, depthWrite: false,
    vertexShader: `varying vec3 vN; varying vec3 vW;
      void main() { vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vW; uniform vec3 uSun;
      void main() {
        vec3 n = normalize(vN);
        float edge = clamp(dot(n, normalize(vW - cameraPosition)) / 0.553, 0.0, 1.0);
        float day = smoothstep(-0.55, 0.75, dot(n, uSun));
        float a = (pow(edge, 9.0) * 0.75 + pow(edge, 2.6) * 0.34) * (0.05 + day);
        gl_FragColor = vec4(mix(vec3(0.16, 0.36, 1.0), vec3(0.45, 0.72, 1.0), pow(edge, 9.0) * day), a);
      }`,
  }));
}

// A soft halo over each city, seen only at night
function cityHalos(uniforms) {
  const geometry = new BufferGeometry().setFromPoints(CITIES.map(([lat, lon]) => toVector(lat, lon, 1.012)));
  geometry.setAttribute('aSize', new Float32BufferAttribute(CITIES.map(c => c[2]), 1));
  return new Points(geometry, new ShaderMaterial({
    uniforms, transparent: true, blending: AdditiveBlending, depthWrite: false,
    vertexShader: `attribute float aSize; uniform vec3 uSun; uniform float uPixels; uniform float uBuild; varying float vA;
      void main() {
        vec3 n = normalize(mat3(modelMatrix) * position);
        vec4 w = modelMatrix * vec4(position, 1.0);
        vA = smoothstep(0.1, -0.25, dot(n, uSun)) * aSize * smoothstep(0.0, 0.35, dot(n, normalize(cameraPosition - w.xyz))) * smoothstep(0.7, 1.0, uBuild);
        gl_Position = projectionMatrix * viewMatrix * w;
        gl_PointSize = (0.05 + aSize * 0.07) * length(modelMatrix[0].xyz) * uPixels / gl_Position.w;
      }`,
    fragmentShader: `varying float vA;
      void main() { float d = 1.0 - min(length(gl_PointCoord - 0.5) * 2.0, 1.0); gl_FragColor = vec4(1.0, 0.58, 0.22, d * d * d * vA * 0.7); }`,
  }));
}

function stars(uniforms) {
  const spots = [], shine = [];
  for (let i = 0; i < 3500; i++) {
    const y = spread(i + 0.3) * 2 - 1, a = spread(i + 0.6) * 6.2832, r = Math.sqrt(1 - y * y);
    spots.push(new Vector3(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(14));
    shine.push(Math.pow(spread(i + 0.9), 5));
  }
  const geometry = new BufferGeometry().setFromPoints(spots);
  geometry.setAttribute('aShine', new Float32BufferAttribute(shine, 1));
  return new Points(geometry, new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute float aShine; uniform float uTime; uniform float uPixels; varying float vA;
      void main() {
        vA = (0.22 + aShine * 0.78) * (0.8 + 0.2 * sin(uTime * (0.6 + aShine) + position.x * 9.0));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = (1.3 + aShine * 1.9) * uPixels / 1270.0;
      }`,
    fragmentShader: `varying float vA;
      void main() { gl_FragColor = vec4(0.78, 0.86, 1.0, smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5)) * vA); }`,
  }));
}

function curve(from, to, lift) {
  const a = toVector(...from), b = toVector(...to), mid = a.clone().add(b);
  if (mid.length() < 0.1) mid.set(0, 1, 0);
  mid.normalize().multiplyScalar(1 + a.angleTo(b) * lift);
  return new QuadraticBezierCurve3(a.multiplyScalar(1.015), mid, b.multiplyScalar(1.015));
}

function traffic(uniforms) {
  const lines = ROUTES.map(([from, to], i) => {
    const line = new TubeGeometry(curve(from, to, 0.42), 48, 0.0017, 4);
    line.setAttribute('aStart', new Float32BufferAttribute(new Float32Array(line.attributes.position.count).fill(spread(i + 3)), 1));
    return line;
  });
  return new Mesh(mergeGeometries(lines), new ShaderMaterial({
    uniforms, transparent: true, blending: AdditiveBlending, depthWrite: false,
    vertexShader: `attribute float aStart; varying float vX; varying float vStart;
      void main() { vX = uv.x; vStart = aStart; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying float vX; varying float vStart; uniform float uTime; uniform float uBuild;
      void main() {
        float d = fract(uTime * 0.11 + vStart) * 1.7 - vX;
        float a = (d < 0.0 ? 0.0 : exp(-d * 7.0)) + 0.07;
        gl_FragColor = vec4(0.36, 0.66, 1.0, a * 0.85 * smoothstep(0.8, 1.0, uBuild));
      }`,
  }));
}

// A satellite with its track fading out behind it
function satellite(radius, tiltX, tiltZ) {
  const tilt = new Group(), spin = new Group(), craft = new Group();
  tilt.rotation.set(tiltX, 0, tiltZ);
  const track = new Mesh(new TorusGeometry(radius, 0.0013, 4, 160), new ShaderMaterial({
    transparent: true, blending: AdditiveBlending, depthWrite: false,
    vertexShader: 'varying float vX; void main() { vX = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vX; void main() { gl_FragColor = vec4(0.55, 0.76, 1.0, exp((vX - 1.0) * 5.0) * 0.75); }',
  }));
  const body = new Mesh(new BoxGeometry(0.014, 0.02, 0.014), new MeshStandardMaterial({ color: '#e8eefc', roughness: 0.4 }));
  const panels = new Mesh(new BoxGeometry(0.002, 0.013, 0.07), new MeshStandardMaterial({ color: '#4d7dff', roughness: 0.3, emissive: '#1b3f9c' }));
  craft.add(body, panels);
  craft.position.x = radius;
  spin.add(track, craft);
  tilt.add(spin);
  return { tilt, spin };
}

function makeAlert(position) {
  const group = new Group();
  group.position.copy(position);
  group.quaternion.setFromUnitVectors(UP, position.clone().normalize());
  const dot = new Mesh(new SphereGeometry(0.013, 16, 12), new MeshBasicMaterial({ color: ALERT }));
  dot.position.y = 0.035;
  const beam = new Mesh(new CylinderGeometry(0.0022, 0.0045, 1, 8, 1, true).translate(0, 0.5, 0), new ShaderMaterial({
    transparent: true, blending: AdditiveBlending, depthWrite: false,
    vertexShader: 'varying float vY; void main() { vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vY; void main() { gl_FragColor = vec4(1.0, 0.36, 0.2, 1.0) * (1.0 - vY); }',
  }));
  const ring = new Mesh(new RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({
    color: ALERT, transparent: true, depthWrite: false, blending: AdditiveBlending,
  }));
  ring.position.y = 0.03;
  group.add(dot, beam, ring);
  return { group, dot, beam, ring, size: 0 };
}

export function createGlobe(canvas, places) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.1, 30);
  camera.position.z = 4.2;

  const uniforms = {
    uPointer: { value: new Vector4(0, 0, 1, 0) }, uRipple: { value: new Vector4(0, 0, 1, 9) },
    uSun: { value: SUN }, uTime: { value: 0 }, uPixels: { value: 1 }, uBuild: { value: 1 },
  };
  const globe = new Group();
  const spots = landSpots();
  const alerts = places.map(p => makeAlert(toVector(...p)));
  const arc = new Mesh(undefined, new ShaderMaterial({
    transparent: true, blending: AdditiveBlending, depthWrite: false,
    uniforms: { uHead: { value: 2 } },
    vertexShader: 'varying float vX; void main() { vX = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying float vX; uniform float uHead;
      void main() { float d = uHead - vX; float a = d < 0.0 ? 0.0 : exp(-d * 3.4); gl_FragColor = vec4(vec3(1.0, 0.42, 0.24) * a, a); }`,
  }));
  arc.visible = false;
  globe.add(sea(spots, uniforms), landTiles(spots, uniforms), cityHalos(uniforms), traffic(uniforms), arc, ...alerts.map(a => a.group));

  const key = new DirectionalLight('#e6edff', 3.6);
  key.position.copy(SUN);
  const back = new DirectionalLight('#3f6dff', 0.3);
  back.position.set(3, 0.5, -1.5);
  // Everything that stays put while the globe turns
  const around = new Group();
  const satellites = [satellite(1.17, 1.15, 0.35), satellite(1.23, 1.9, -0.6), satellite(1.13, 0.5, 1.2)];
  around.add(atmosphere(uniforms), ...satellites.map(s => s.tilt));
  const sky = stars(uniforms);
  scene.add(sky, globe, around, key, back, new HemisphereLight('#5a78c8', '#05070c', 0.32));

  return {
    globe, camera, uniforms, arc,
    resize(width, height, dpr) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      uniforms.uPixels.value = height * dpr / 2 / Math.tan(17.5 * Math.PI / 180);
    },
    place(x, y, scale) {
      globe.position.set(x, y, 0);
      globe.scale.setScalar(scale);
      around.position.copy(globe.position);
      around.scale.setScalar(scale);
    },
    connect(from, to) {
      arc.geometry.dispose();
      arc.geometry = new TubeGeometry(curve(places[from], places[to], 0.62), 80, 0.0036, 6);
      arc.visible = true;
    },
    draw(time, active) {
      uniforms.uTime.value = time / 1000;
      satellites.forEach((s, i) => { s.spin.rotation.z = time / 1000 * (0.2 - i * 0.045) + i * 2.4; });
      sky.rotation.set(globe.rotation.x * 0.12, globe.rotation.y * 0.12 + time / 400000, 0);
      alerts.forEach((a, i) => {
        a.size += ((i === active ? 1 : 0) - a.size) * 0.08;
        a.dot.scale.setScalar(0.8 + a.size * 0.7);
        a.beam.scale.y = 0.09 + a.size * 0.24;
        const wave = (time / 2400 + i * 0.37) % 1;
        a.ring.scale.setScalar(0.012 + wave * (0.045 + a.size * 0.06));
        a.ring.material.opacity = (1 - wave) * 0.9;
      });
      renderer.render(scene, camera);
    },
  };
}
