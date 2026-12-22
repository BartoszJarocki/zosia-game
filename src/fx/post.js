// Post-processing: bloom (glowy stars, sirens, sparkles), tilt-shift (toy-diorama look),
// and a final colour grade + vignette.
// Quality adapts to the device: it watches the frame rate and steps down if needed (fx/quality.js).
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CopyShader } from 'three/examples/jsm/shaders/CopyShader.js';
import { QUALITY, createWatch, judgeFrame, createRate, measureRate } from './quality.js';

const TiltShader = {
  uniforms: { tDiffuse: { value: null }, delta: { value: new THREE.Vector2() }, focus: { value: 0.5 }, band: { value: 0.18 }, amount: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 delta; uniform float focus; uniform float band; uniform float amount; varying vec2 vUv;
    void main(){
      float d = abs(vUv.y - focus);
      float b = amount * smoothstep(band, band + 0.32, d);
      vec4 sum = vec4(0.0); float total = 0.0;
      for (int i = -4; i <= 4; i++) {
        float fi = float(i);
        float w = 1.0 - abs(fi) / 5.0;
        sum += texture2D(tDiffuse, vUv + delta * fi * b) * w;
        total += w;
      }
      gl_FragColor = sum / total;
    }`,
};

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, saturation: { value: 1.12 }, contrast: { value: 1.04 }, warmth: { value: 0.015 }, vignette: { value: 0.28 } },
  vertexShader: TiltShader.vertexShader,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float saturation; uniform float contrast; uniform float warmth; uniform float vignette; varying vec2 vUv;
    void main(){
      vec4 t = texture2D(tDiffuse, vUv);
      vec3 c = t.rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, saturation);
      c = (c - 0.5) * contrast + 0.5;
      c.r += warmth; c.b -= warmth * 0.6;
      vec2 p = vUv - 0.5;
      c *= 1.0 - vignette * dot(p, p) * 1.6;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), t.a);
    }`,
};

// Only the scene has edges to smooth. The passes after it fill the screen, where samples cost time and change nothing.
class SmoothedRenderPass extends RenderPass {
  constructor(camera) {
    super(null, camera);
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, resolveDepthBuffer: false });
    this.copy = new ShaderPass(CopyShader);
  }

  setSize(width, height) { this.target.setSize(width, height); }

  render(renderer, writeBuffer, readBuffer) {
    super.render(renderer, writeBuffer, this.target); // (three resolves the samples as this draw ends)
    this.copy.render(renderer, readBuffer, this.target);
  }

  dispose() {
    this.target.dispose();
    this.copy.dispose();
  }
}

// (-v2: the first watcher took the calm 30 fps for a slow device, so what it stored, its lock included, is dropped)
const QKEY = 'pup-patrol-quality-v2';
const DAYKEY = 'pup-patrol-quality-day'; // when that was last used, as the device's local date
const today = () => new Date().toDateString();
const FPSKEY = 'pup-patrol-frame-rate';
const KEPT_WINDOWS = 20; // about a minute of busy play

/** The stored frame-rate windows, oldest first: [{ fps, tier }]. Anything unreadable reads as none. */
function rateWindows() {
  try {
    const all = JSON.parse(localStorage.getItem(FPSKEY));
    return Array.isArray(all) ? all.filter((x) => Number.isFinite(x?.fps)) : [];
  } catch { return []; }
}

/**
 * For the grown-ups' page, which can be open with no game loop: the tier in use and the frame rate at it. The median,
 * because the way to that page goes through a scene change and the map, which are not how the game plays.
 */
export function graphicsReport() {
  let saved;
  try { saved = localStorage.getItem(QKEY); } catch {}
  const { tier } = Object.hasOwn(QUALITY, saved) ? QUALITY[saved] : QUALITY.medium;
  const fps = rateWindows().filter((x) => x.tier === tier).map((x) => x.fps).sort((a, b) => a - b), n = fps.length;
  const rate = n ? { median: Math.round((fps[(n - 1) >> 1] + fps[n >> 1]) / 2), lowest: fps[0], windows: n } : null;
  return { tier, rate };
}

/** The stored quality, moved on by its newDay at the first start of a new day. */
function startingQuality() {
  let quality;
  try {
    quality = localStorage.getItem(QKEY);
    const day = localStorage.getItem(DAYKEY);
    localStorage.setItem(DAYKEY, today()); // (first: a day that cannot be kept must not give a new try at every start)
    const retry = day && day !== today() && QUALITY[quality]?.newDay;
    if (retry) localStorage.setItem(QKEY, (quality = retry));
  } catch {}
  return quality;
}

export class Post {
  constructor(renderer, camera, preferred = 'auto') {
    this.renderer = renderer;
    this.camera = camera;
    this.scene = null;
    this.auto = preferred === 'auto';
    const quality = this.auto ? startingQuality() : preferred;
    this.quality = Object.hasOwn(QUALITY, quality) ? quality : 'medium';
    this.watcher = createWatch();
    this.rate = createRate();
    this.build();
  }

  get tier() { return QUALITY[this.quality].tier; }

  build() {
    const r = this.renderer;
    const dpr = window.devicePixelRatio || 1;
    r.setPixelRatio({ low: 1, sharp: Math.min(dpr, 2), medium: Math.min(dpr, 1.5), high: Math.min(dpr, 2) }[this.tier]);
    if (this.composer) {
      for (const pass of this.composer.passes) pass.dispose();
      this.bloom.materialHighPassFilter.dispose(); // Three r186 omits it from UnrealBloomPass.dispose().
      this.composer.dispose();
      this.composer = this.renderPass = this.bloom = this.tiltH = this.tiltV = null;
    }
    const w = window.innerWidth, h = window.innerHeight;
    r.setSize(w, h);
    if (this.tier === 'low' || this.tier === 'sharp') return;

    const rt = new THREE.WebGLRenderTarget(w * r.getPixelRatio(), h * r.getPixelRatio(), { type: THREE.HalfFloatType, depthBuffer: false });
    const c = (this.composer = new EffectComposer(r, rt));
    this.renderPass = new SmoothedRenderPass(this.camera);
    c.addPass(this.renderPass);
    // high threshold: only truly bright things (stars, sparkles, lamps) glow
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.45, 0.35, 2.4);
    c.addPass(this.bloom);
    this.tiltH = new ShaderPass(TiltShader);
    this.tiltV = new ShaderPass(TiltShader);
    c.addPass(this.tiltH);
    c.addPass(this.tiltV);
    c.addPass(new OutputPass());
    c.addPass(new ShaderPass(GradeShader));
    this.setScene(this.scene, this.opts);
    this.resize();
  }

  setScene(scene, opts = {}) {
    this.scene = scene;
    this.opts = { tilt: 0, focus: 0.5, band: 0.18, ...opts };
    if (!this.composer) return;
    this.renderPass.scene = scene;
    for (const p of [this.tiltH, this.tiltV]) {
      p.uniforms.amount.value = this.opts.tilt;
      p.uniforms.focus.value = this.opts.focus;
      p.uniforms.band.value = this.opts.band;
      p.enabled = this.opts.tilt > 0;
    }
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h);
    if (!this.composer) return;
    this.composer.setSize(w, h);
    const px = 3.2 / this.renderer.getPixelRatio();
    this.tiltH.uniforms.delta.value.set(px / w, 0);
    this.tiltV.uniforms.delta.value.set(0, px / h);
  }

  /** full: this frame and the one before were rendered at full rate (not the calm 30 fps). elapsed: dt before the engine's cap. */
  render(dt, full, elapsed) {
    if (!this.scene) return;
    this.watch(dt, full, elapsed); // (first: a tier change blanks the canvas, and this frame must still fill it)
    if (this.composer) {
      this.bloom.enabled = this.opts.bloom?.() ?? true;
      this.composer.render(dt);
    } else this.renderer.render(this.scene, this.camera);
  }

  // adapt quality to the device (only in 'auto')
  watch(dt, full, elapsed = dt) {
    if (!this.auto) return;
    const fps = measureRate(this.rate, elapsed, full);
    if (fps && !globalThis.document?.querySelector('.parent-view')) { // (the game draws on behind the grown-ups' page: that is not play)
      const windows = [...rateWindows(), { fps: Math.round(fps), tier: this.tier }].slice(-KEPT_WINDOWS);
      try { localStorage.setItem(FPSKEY, JSON.stringify(windows)); } catch {}
    }
    const verdict = judgeFrame(this.watcher, dt, full);
    const next = verdict && QUALITY[this.quality][verdict];
    if (!next) return;
    this.quality = next;
    this.rate = createRate(); // (a rate belongs to one tier)
    try { localStorage.setItem(QKEY, next); localStorage.setItem(DAYKEY, today()); } catch {}
    this.build();
  }
}
