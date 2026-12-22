import * as THREE from 'three';

const rand = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const TAU = Math.PI * 2;

export function paint(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData.space = true;
  return t;
}

function spot(c, w, color, x, y, rx, ry = rx) {
  c.fillStyle = color;
  c.beginPath();
  for (const center of [x - w, x, x + w]) {
    if (center + rx < 0 || center - rx > w) continue;
    c.moveTo(center + rx, y);
    c.ellipse(center, y, rx, ry, 0, 0, TAU);
  }
  c.fill();
}

function bands(c, w, h, stops, seed, wave = 5) {
  const r = rand(seed);
  c.fillStyle = stops[0][1]; c.fillRect(0, 0, w, h);
  for (const [at, color] of stops.slice(1)) {
    const phase = r() * TAU;
    c.beginPath(); c.moveTo(-4, h);
    for (let x = -4; x <= w + 4; x += 4) {
      const t = TAU * x / w;
      const drift = Math.sin(t * 2 + phase) + 0.4 * Math.cos(t * 5 + phase) + 0.15 * Math.sin(t * 13);
      c.lineTo(x, h * at + drift * wave);
    }
    c.lineTo(w + 4, h);
    c.fillStyle = color; c.fill();
    c.strokeStyle = '#fff8db38'; c.lineWidth = 2; c.stroke();
  }
}

function clouds(c, w, h, seed, color, count, depth) {
  const r = rand(seed);
  c.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const start = r() * w, y = h * (0.17 + r() * 0.68);
    const length = 24 + r() * 62, dy = depth * (0.4 + r()), curl = (r() - 0.5) * 1.6 * dy;
    for (const x of [start - w, start]) {
      if (x + length < 0) continue;
      c.beginPath(); c.moveTo(x, y);
      c.bezierCurveTo(x + length * 0.36, y - dy * 1.7, x + length * 0.57, y + curl, x + length, y + curl);
      c.bezierCurveTo(x + length * 0.55, y + dy, x + length * 0.29, y - dy * 0.7, x, y);
      c.fill();
    }
  }
}

const CRATERED = { mercury: ['#b69880', 1, 62], moon: ['#e1e4f0', 4, 38] };

/** A light rim, a shaded wall and a paler floor. */
function crater(c, w, x, y, rx, size) {
  spot(c, w, '#fff3d990', x, y + size * 0.09, rx * 1.14, size * 1.14);
  spot(c, w, '#251b34a3', x, y, rx, size);
  spot(c, w, '#eee9df66', x + rx * 0.08, y + size * 0.15, rx * 0.86, size * 0.8);
}

/** flat: ground to stand on, not wrapped round a ball: craters all over it and round, too faint to be taken for one she counts. */
function craters(c, w, h, base, seed, count, flat = false) {
  const r = rand(seed);
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 80; i++) {
    spot(c, w, r() < 0.5 ? '#fff7de20' : '#3a224910', r() * w, r() * h, 5 + r() * 23);
  }
  if (flat) c.globalAlpha = 0.45;
  for (let i = 0; i < count; i++) {
    const x = r() * w, y = h * (flat ? r() : 0.18 + r() * 0.64), size = 3 + r() ** 2 * 16;
    const rx = flat ? size : size / Math.sin(y / h * Math.PI);
    crater(c, w, x, y, rx, size);
  }
}

function polygon(c, points) {
  c.beginPath(); c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
}

function earth(c, w, h) {
  const shorelines = [
    [-17, 16, -6, 35, 10, 37, 12, 33, 32, 31, 44, 12, 51, 12, 42, -2, 39, -16, 32, -23, 28, -33, 17, -35, 10, -16, 11, 2, 6, 6, -8, 4, -16, 10],
    [
      -10, 36, -10, 43, -2, 45, 4, 52, 13, 54, 26, 60, 22, 66, 12, 57, 5, 61, 24, 71, 42, 68, 45, 63,
      72, 73, 100, 77, 128, 71, 162, 69, 178, 65, 162, 55, 155, 59, 141, 49, 132, 43, 127, 36, 120, 40, 122, 30,
      109, 20, 106, 9, 98, 18, 103, 2, 90, 23, 80, 15, 77, 7, 69, 23, 53, 26, 58, 22, 45, 12, 35, 29,
      29, 37, 38, 41, 28, 43, 22, 36, 15, 43, 17, 38, 8, 44, 1, 43, -1, 37,
    ],
    [-7, 51, -5, 59, 1, 52],
    [-11, 52, -8, 56, -6, 52],
    [44, -24, 46, -15, 50, -12, 47, -25],
    [
      -168, 66, -148, 71, -115, 68, -94, 75, -80, 71, -87, 55, -77, 52, -74, 63, -55, 51, -76, 38, -81, 25, -85, 30,
      -96, 28, -97, 19, -82, 18, -77, 8, -91, 14, -107, 22, -124, 40, -126, 51, -147, 61, -164, 55,
    ],
    [-79, 9, -70, 12, -51, 3, -48, -2, -35, -6, -40, -18, -54, -26, -60, -40, -67, -52, -57, -55, -71, -55, -76, -39, -72, -17, -81, -5],
    [113, -22, 128, -14, 136, -16, 142, -10, 153, -26, 149, -37, 137, -34, 132, -30, 116, -35],
    [96, 5, 106, -5, 102, -5],
    [109, 1, 119, 7, 116, -4, 110, -4],
    [130, -2, 146, -5, 151, -10, 140, -7],
    [131, 32, 140, 42, 145, 44, 140, 35],
  ];
  c.fillStyle = '#177ddd'; c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w * 0.22, h / 2);
  c.scale(w / 360, -h / 180);
  c.lineJoin = 'round';
  c.strokeStyle = '#42d4ea'; c.lineWidth = 4;
  const green = c.createLinearGradient(0, -36, 0, 70);
  green.addColorStop(0, '#9fd943'); green.addColorStop(0.35, '#38b963');
  green.addColorStop(0.58, '#ead25e'); green.addColorStop(1, '#45c462');
  for (let i = 0; i < 2; i++) {
    c.fillStyle = green;
    for (const shore of shorelines) { polygon(c, shore); c.stroke(); c.fill(); }
    c.fillStyle = '#e6fcff';
    polygon(c, [-73, 77, -45, 84, -16, 80, -24, 69, -46, 59, -52, 70]); c.fill();
    c.translate(360, 0);
  }
  c.restore();
  c.fillStyle = '#e6fcff'; c.fillRect(0, h * 0.91, w, h);
  clouds(c, w, h, 3, '#ffffffbf', 36, 8);
}

const SKINS = {
  sun: (c, w, h) => {
    const r = rand(9);
    c.fillStyle = '#ffb11a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 550; i++) {
      const radius = 1 + r() ** 3 * 15;
      spot(c, w, r() < 0.7 ? '#ffef7285' : '#ff6b1155', r() * w, r() * h, radius * 1.5, radius);
    }
    clouds(c, w, h, 9, '#fff48083', 34, 15);
  },
  mercury: (c, w, h) => craters(c, w, h, ...CRATERED.mercury),
  pluto: (c, w, h) => {
    craters(c, w, h, '#c1a18c', 23, 8);
    c.fillStyle = '#fff0df';
    c.beginPath();
    c.moveTo(w * 0.28, h * 0.73);
    c.bezierCurveTo(w * 0.06, h * 0.5, w * 0.15, h * 0.26, w * 0.28, h * 0.44);
    c.bezierCurveTo(w * 0.43, h * 0.26, w * 0.51, h * 0.5, w * 0.28, h * 0.73);
    c.fill();
  },
  moon: (c, w, h) => {
    craters(c, w, h, ...CRATERED.moon);
    for (const [x, y, size] of [[86, 102, 29], [119, 88, 18], [155, 91, 13], [163, 109, 16], [102, 135, 14]]) {
      spot(c, w, '#6e719638', x, y, size * 1.1, size);
    }
  },
  venus: (c, w, h) => {
    bands(c, w, h, [[0, '#ffefbd'], [0.2, '#ffc45a'], [0.3, '#ffde8a'], [0.44, '#fff1be'], [0.55, '#ffbf57'], [0.73, '#ffe4a0']], 2, 13);
    clouds(c, w, h, 2, '#fff7df95', 84, 16);
  },
  earth,
  mars: (c, w, h) => {
    bands(c, w, h, [[0, '#fff7ed'], [0.09, '#ea6236'], [0.93, '#ffdfc7']], 5, 6);
    clouds(c, w, h, 5, '#ab382446', 55, 22);
    clouds(c, w, h, 7, '#ffad6069', 35, 18);
    c.fillStyle = '#af3725';
    polygon(c, [78, 131, 116, 135, 124, 126, 116, 138, 139, 133, 162, 138, 177, 136, 160, 142, 122, 144, 102, 139, 93, 141]); c.fill();
    c.fillStyle = '#ffb066';
    polygon(c, [89, 139, 122, 144, 160, 142, 122, 148]); c.fill();
  },
  jupiter: (c, w, h) => {
    bands(c, w, h, [[0, '#ce9668'], [0.18, '#ffe2ac'], [0.23, '#d79155'], [0.3, '#f8bf82'], [0.32, '#b45d39'],
      [0.4, '#ffc899'], [0.44, '#fff1d2'], [0.52, '#ffd79c'], [0.58, '#bf5f3b'], [0.65, '#e78a56'],
      [0.69, '#ffeec5'], [0.76, '#c47350'], [0.82, '#f7d2ab']], 7, 4);
    clouds(c, w, h, 7, '#fff5e75c', 80, 5);
    c.translate(w * 0.28, h * 0.61);
    spot(c, w, '#fff0cb', 0, 0, 35, 19);
    spot(c, w, '#ff562c', 0, 0, 28, 15);
    c.fillStyle = '#bc2c15';
    c.beginPath(); c.moveTo(-25, 0);
    c.bezierCurveTo(-13, -20, 38, -5, 16, 7);
    c.bezierCurveTo(0, 16, -23, 6, -7, -1);
    c.bezierCurveTo(-3, -3, 5, -2, 6, 1);
    c.bezierCurveTo(-13, -3, -1, 13, 13, 2);
    c.bezierCurveTo(22, -6, -7, -12, -25, 0);
    c.fill();
  },
  saturn: (c, w, h) => bands(c, w, h, [[0, '#f0d79a'], [0.18, '#e6c47a'], [0.34, '#f5e0a8'], [0.47, '#dcb062'], [0.58, '#f3dc9e'], [0.73, '#e2bd72'], [0.87, '#f0d79a']], 11, 3),
  uranus: (c, w, h) => bands(c, w, h, [[0, '#c3f6f7'], [0.25, '#a2f1f0'], [0.42, '#76dede'], [0.68, '#8ee8eb'], [0.8, '#b5fcf9']], 13, 2),
  neptune: (c, w, h) => {
    bands(c, w, h, [[0, '#8cdcff'], [0.2, '#60b6f0'], [0.36, '#398de0'], [0.46, '#55b6f8'], [0.6, '#2977d3'], [0.8, '#66bcf3']], 17, 4);
    spot(c, w, '#2665bf', w * 0.19, h * 0.55, 24, 10);
    clouds(c, w, h, 17, '#e6ffffbd', 24, 4);
  },
};

export function surface(kind) {
  return paint(1024, 512, (c) => {
    c.scale(2, 2);
    SKINS[kind](c, 512, 256);
  });
}

/** The same planet underfoot: its own colour and craters. */
export function ground(kind) {
  return paint(1024, 1024, (c) => {
    c.scale(2, 2);
    craters(c, 512, 512, ...CRATERED[kind], true);
  });
}

/** One more crater for a planet, on a patch of its own ground: laid on the ball it looks like the painted ones. The crater is 0.8 of the picture wide. */
export function newCrater(kind) {
  return paint(256, 256, (c, w) => {
    const size = w * 0.4;
    spot(c, w, CRATERED[kind][0], w / 2, w / 2 + size * 0.09, size * 1.14);
    crater(c, w, w / 2, w / 2, size, size);
  });
}

let stars = null;

/** The stars behind the Kosmos map and the games: painted once. */
export function starField() {
  return (stars ||= paint(2048, 1024, (c, w, h) => {
    const random = rand(47);
    const night = c.createLinearGradient(0, 0, 0, h);
    night.addColorStop(0, '#08143e');
    night.addColorStop(0.5, '#16215b');
    night.addColorStop(1, '#351960');
    c.fillStyle = night;
    c.fillRect(0, 0, w, h);
    const haze = (x, y, radius, color) => {
      const fog = c.createRadialGradient(x, y, 0, x, y, radius);
      fog.addColorStop(0, color);
      fog.addColorStop(1, color.slice(0, 7) + '00');
      c.fillStyle = fog;
      c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    };
    c.globalCompositeOperation = 'lighter';
    haze(1460, 285, 570, '#1366a559');
    haze(530, 580, 510, '#59279a66');
    for (let i = 0; i < 250; i++) {
      const x = random() * w;
      const y = 520 - (x - 1024) * 0.42 + Math.sin(x / 110) * 45 + (random() - 0.5) * 190;
      haze(x, y, 18 + random() * 140, x < 930 ? '#a648d20a' : '#417cdc0c');
    }
    for (let i = 0; i < 2400; i++) {
      const x = random() * w, y = random() * h, r = random();
      const bright = r > 0.964;
      c.globalAlpha = 0.22 + random() * 0.74;
      if (bright) haze(x, y, 12, '#7dcfff70');
      c.fillStyle = i % 4 ? '#e2f5ff' : '#ffe59d';
      c.beginPath();
      if (bright) {
        const d = 3 + random() * 4;
        c.moveTo(x, y - d);
        c.quadraticCurveTo(x, y, x + d * 0.8, y);
        c.quadraticCurveTo(x, y, x, y + d);
        c.quadraticCurveTo(x, y, x - d * 0.8, y);
        c.quadraticCurveTo(x, y, x, y - d);
      } else c.arc(x, y, 0.35 + r * r, 0, TAU);
      c.fill();
    }
  }));
}

let sky = null;

/**
 * The map's stars behind a game, filling the screen without stretching. dim: a share of their light, for a sky over
 * sunlit ground. Returns the picture, which the game frees on leaving (one on the GPU, whatever shows it).
 */
export function spaceSky(scene, dim = 1) {
  sky ||= makeSky();
  sky.material.uniforms.backgroundIntensity.value = dim;
  scene.add(sky);
  return sky.material.uniforms.t2D.value;
}

/** One for all games, so its shader compiles once. Not scene.background: three.js draws that without tone mapping, paler than the map's sky on a device with no effects. */
function makeSky() {
  const map = starField().clone();
  map.generateMipmaps = false; // (it fills the screen: smaller copies would only cost a third more memory)
  map.minFilter = THREE.LinearFilter;
  const { vertexShader, fragmentShader } = THREE.ShaderLib.background;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    vertexShader, fragmentShader, depthTest: false, depthWrite: false,
    uniforms: { t2D: { value: map }, uvTransform: { value: map.matrix }, backgroundIntensity: { value: 1 } },
  }));
  mesh.name = 'sky';
  mesh.geometry.userData.shared = mesh.userData.dynamic = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.onBeforeRender = (renderer, scene, camera) => {
    const { width, height } = map.image, shape = camera.aspect * height / width;
    map.repeat.set(Math.min(1, shape), Math.min(1, 1 / shape));
    map.offset.set((1 - map.repeat.x) / 2, (1 - map.repeat.y) / 2);
    map.updateMatrix();
  };
  return mesh;
}
