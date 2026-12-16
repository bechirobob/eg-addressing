'use client';

// Drifting cumulus over the footer's mountain, adapted from the Originkit "Cloud Sky" component
// (base preset). The canvas draws only the clouds, with premultiplied alpha, so it can sit between
// the mountain and the town. The sky colours only tint the clouds' shaded undersides; the sun glow
// is removed.

import { useEffect, useRef } from 'react';

import { useReducedMotion } from '../../lib/use-reduced-motion';

// The clouds are soft, so one canvas pixel per CSS pixel is enough, and it keeps the footer cheap.
const MAX_DPR = 1;
// They drift a few pixels a second, so 30 frames a second look smooth; skipping the rest keeps the
// shader from running at 120 Hz on high refresh screens.
const FRAME_MS = 1000 / 30;

// Found on a parameter grid; the look depends on these, so they are named.
const PUFF_UP = 0.34; // ellipse radius above the puff centre
const PUFF_DOWN = 0.19; // ...and below it. The gap is the flat cumulus base.
const ERODE = 0.7; // how hard the fbm eats into the blob edge
const SHADOW_STEP = 0.085; // how far above a pixel the self-shadow samples
const NEAR_CELL = 1.05; // cells across the short side, near layer
const FAR_CELL = 2.15; // ...and far layer
const FAR_FADE = 0.55; // aerial perspective: how much of the far layer the eye sees through
const NEAR_DRIFT = 0.055; // cells per second at speed 50
const FAR_DRIFT = 0.026;
const CIRRUS_DRIFT = 0.014;
// A puff's half-width in cells, capped so the 5x5 neighbourhood in blobs() always reaches it.
const PUFF_WMAX = 2.15;
// Sharpness of the soft-max that blends each puff's height; winner-take-all creases the cloud body.
const SHADE_BLEND = 12.0;

const VERT_SRC = `
attribute vec2 a_pos;
void main(){ gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

const FRAG_SRC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 uRes;
uniform float uNearX, uFarX, uCirrusX;
uniform float uCoverage, uSize, uSoftness, uShadow, uCirrus;
uniform vec3 uZenith, uHorizon, uCloud;
uniform vec2 uParallax;

vec2 hash22(vec2 p){
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}

float hash12(vec2 p){
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float vnoise(vec2 x){
  vec2 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}

float fbm(vec2 p){
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++){
    s += a * vnoise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return s;
}

// One hashed puff cluster per cell, walked over a 5x5 neighbourhood so a puff near an edge is
// still drawn by the cell next door. Most cells are empty, which leaves sky between the clouds.
// Returns (coverage, height within the puff: -1 at its base, +1 at its crown), the height blended
// over every puff with an online soft-max so it never jumps where two puffs overlap.
vec2 blobs(vec2 uv, float seed){
  vec2 id = floor(uv), f = fract(uv);
  float best = -1e4;
  float wsum = 0.0, ysum = 0.0;
  float wMax = min(${PUFF_WMAX.toFixed(3)}, 0.72 * uSize);
  float reach = min(2.0, ceil(wMax + 0.85) - 1.0);
  for (int j = -2; j <= 2; j++){
    for (int i = -2; i <= 2; i++){
      vec2 o = vec2(float(i), float(j));
      if (max(abs(o.x), abs(o.y)) > reach) continue;
      vec2 h = hash22(id + o + seed);
      if (fract(h.x * 37.1) > uCoverage) continue;
      vec2 c = o + 0.15 + h * 0.7;
      float w = min(${PUFF_WMAX.toFixed(3)}, (0.30 + 0.42 * fract(h.y * 19.7)) * uSize);
      vec2 d = f - c;
      // Tall above the centre, short below: the flat base a cumulus has.
      float ry = (d.y > 0.0 ? ${PUFF_UP.toFixed(3)} : ${PUFF_DOWN.toFixed(3)}) * uSize * (0.8 + 0.5 * fract(h.y * 7.3));
      float e = length(vec2(d.x / max(w, 1e-3), d.y / max(ry, 1e-3)));
      float val = 1.0 - e;
      float yN = d.y / max(ry, 1e-3);
      if (val > best){
        float k = exp(${SHADE_BLEND.toFixed(1)} * (best - val));
        wsum = wsum * k + 1.0;
        ysum = ysum * k + yN;
        best = val;
      } else {
        float g = exp(${SHADE_BLEND.toFixed(1)} * (val - best));
        wsum += g;
        ysum += g * yN;
      }
    }
  }
  return vec2(best, ysum / max(wsum, 1e-4));
}

// Blobs decide where; two bands of noise dent the outline into lobes and fray its edge.
vec2 cloudField(vec2 uv, float seed, float detailScale){
  vec2 b = blobs(uv, seed);
  float n = fbm(uv * detailScale + seed * 3.1) * 0.72
          + fbm(uv * detailScale * 3.3 + seed * 7.7) * 0.28;
  return vec2(b.x - (1.0 - n) * ${ERODE.toFixed(3)}, b.y);
}

// Lit from above: white crown, underside a cool grey tinted by the sky around it. A neutral grey
// reads warm next to a saturated blue, so the shade leans blue.
vec3 shadeCloud(float dyNorm, vec3 sky){
  float t = smoothstep(-0.95, 0.25, dyNorm);
  vec3 base = mix(uCloud * 0.7, sky * 0.85, 0.5);
  return mix(mix(uCloud, base, uShadow), uCloud, t);
}

void main(){
  vec2 p = gl_FragCoord.xy / max(uRes.y, 1.0); // y in [0,1], x in [0,aspect]
  vec3 sky = mix(uHorizon, uZenith, smoothstep(-0.15, 1.05, p.y));

  // Premultiplied colour and coverage, layered back to front over a transparent canvas.
  vec3 col = vec3(0.0);
  float alpha = 0.0;

  if (uCirrus > 0.0) {
    vec2 cuv = vec2(p.x * 1.4 + uCirrusX, p.y * 5.5);
    float veil = fbm(cuv) * fbm(cuv * 2.3 + 9.0);
    veil = smoothstep(0.24, 0.55, veil) * smoothstep(0.15, 0.7, p.y);
    float a = veil * uCirrus * 0.5;
    col = col * (1.0 - a) + uCloud * a;
    alpha = alpha * (1.0 - a) + a;
  }

  vec2 fuv = vec2(p.x + uFarX, p.y) * ${FAR_CELL.toFixed(3)} + uParallax * 0.4;
  vec2 fd = cloudField(fuv, 17.0, 11.0);
  // Aerial perspective as transparency, not as a tint toward the sky colour: the canvas lies over
  // the mountain as well as the sky, and a far cloud over the mountain is mist, not a blue patch.
  float fa = clamp(fd.x * uSoftness, 0.0, 1.0) * (1.0 - ${FAR_FADE.toFixed(3)});
  if (fa > 0.0) {
    vec3 far = shadeCloud(fd.y, sky);
    col = col * (1.0 - fa) + far * fa;
    alpha = alpha * (1.0 - fa) + fa;
  }

  vec2 nuv = vec2(p.x + uNearX, p.y) * ${NEAR_CELL.toFixed(3)} + uParallax;
  vec2 nd = cloudField(nuv, 3.0, 8.5);
  float na = clamp(nd.x * uSoftness, 0.0, 1.0);
  if (na > 0.0) {
    vec3 lit = shadeCloud(nd.y, sky);
    // A billow standing over this one dims it beyond its own top-lit gradient.
    float above = clamp(cloudField(nuv + vec2(0.0, ${SHADOW_STEP.toFixed(3)}), 3.0, 8.5).x * uSoftness, 0.0, 1.0);
    lit *= 1.0 - 0.18 * uShadow * above;
    col = col * (1.0 - na) + lit * na;
    alpha = alpha * (1.0 - na) + na;
  }

  gl_FragColor = vec4(col, alpha);
}
`;

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function rgb(hex: string): [number, number, number] {
  const value = parseInt(hex.replace('#', ''), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

export type CloudSkyColours = { zenith: string; horizon: string; cloud: string };

type CloudSkyProps = {
  className?: string;
  colours: CloudSkyColours;
  /** Share of grid cells that hold a cloud, 0 to 100. */
  density?: number;
  /** Drift speed; 50 is the reference pace. */
  speed?: number;
  /** Puff size in percent, 20 to 300. */
  size?: number;
  /** Edge softness in percent, 20 to 300. */
  softness?: number;
  /** Strength of the grey under the billows, 0 to 200. */
  shadow?: number;
  /** Thin high veil, 0 to 100. */
  cirrus?: number;
  /** How far the two layers slide apart as the pointer moves, 0 to 300. */
  parallax?: number;
  /** How much the pointer's horizontal position speeds up or reverses the drift, 0 to 300. */
  wind?: number;
  /** How quickly the pointer's influence settles, 1 to 100. */
  damping?: number;
};

/**
 * A transparent canvas of drifting cumulus. It draws only while on screen, follows the pointer over
 * its parent element, and holds still when the visitor asks for reduced motion.
 */
export function CloudSky({
  className,
  colours,
  density = 55,
  speed = 40,
  size = 75,
  softness = 200,
  shadow = 70,
  cirrus = 40,
  parallax = 300,
  wind = 300,
  damping = 50,
}: CloudSkyProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const redraw = useRef<() => void>(() => {});
  const reduce = useReducedMotion();

  // Read inside the loop through a ref, so a prop change never rebuilds the GL context.
  const settings = useRef({ colours, density, speed, size, softness, shadow, cirrus, parallax, wind, damping, reduce });
  settings.current = { colours, density, speed, size, softness, shadow, cirrus, parallax, wind, damping, reduce };

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
    if (!gl) return;

    const vertex = compile(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    const program = gl.createProgram();
    if (!vertex || !fragment || !program) return;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    // One triangle that covers the whole canvas.
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const locations = new Map<string, WebGLUniformLocation | null>();
    const uniform = (name: string) => {
      if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
      return locations.get(name) ?? null;
    };

    const pointer = { x: 0, y: 0, inside: false };
    // Each layer keeps its own offset, so a change of speed never makes the sky jump.
    let nearX = 0;
    let farX = 0;
    let cirrusX = 0;
    let leanX = 0;
    let leanY = 0;
    let frame = 0;
    let last = performance.now();
    let visible = false;

    const draw = (now: number) => {
      const s = settings.current;
      // The 2 ms of slack keeps a 60 Hz screen, whose frames land 33.3 ms apart, at a steady 30.
      if (!s.reduce && now - last < FRAME_MS - 2) {
        frame = visible ? requestAnimationFrame(draw) : 0;
        return;
      }
      const elapsed = Math.min(0.05, (now - last) / 1000);
      last = now;
      const step = s.reduce ? 0 : elapsed;

      const ease = 1 - Math.exp(-Math.min(100, Math.max(1, s.damping)) * 0.12 * step);
      leanX += ((pointer.inside ? pointer.x : 0) - leanX) * ease;
      leanY += ((pointer.inside ? pointer.y : 0) - leanY) * ease;

      // The pointer's horizontal offset adds to the wind: one side speeds the drift, the other reverses it.
      const rate = (Math.min(100, Math.max(0, s.speed)) / 50) * (1 + leanX * (s.wind / 100));
      nearX = (nearX - NEAR_DRIFT * rate * step) % 1000;
      farX = (farX - FAR_DRIFT * rate * step) % 1000;
      cirrusX = (cirrusX - CIRRUS_DRIFT * rate * step) % 1000;

      const ratio = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);

      const [zr, zg, zb] = rgb(s.colours.zenith);
      const [hr, hg, hb] = rgb(s.colours.horizon);
      const [cr, cg, cb] = rgb(s.colours.cloud);
      gl.uniform2f(uniform('uRes'), width, height);
      gl.uniform1f(uniform('uNearX'), nearX);
      gl.uniform1f(uniform('uFarX'), farX);
      gl.uniform1f(uniform('uCirrusX'), cirrusX);
      gl.uniform1f(uniform('uCoverage'), Math.min(100, Math.max(0, s.density)) / 100);
      gl.uniform1f(uniform('uSize'), Math.min(300, Math.max(20, s.size)) / 100);
      gl.uniform1f(uniform('uSoftness'), 4.5 / Math.max(0.15, Math.min(300, Math.max(20, s.softness)) / 100));
      gl.uniform1f(uniform('uShadow'), Math.min(200, Math.max(0, s.shadow)) / 100);
      gl.uniform1f(uniform('uCirrus'), Math.min(100, Math.max(0, s.cirrus)) / 100);
      gl.uniform2f(uniform('uParallax'), -leanX * (s.parallax / 100) * 0.07, -leanY * (s.parallax / 100) * 0.05);
      gl.uniform3f(uniform('uZenith'), zr, zg, zb);
      gl.uniform3f(uniform('uHorizon'), hr, hg, hb);
      gl.uniform3f(uniform('uCloud'), cr, cg, cb);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      frame = visible && !s.reduce ? requestAnimationFrame(draw) : 0;
    };

    const start = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(draw);
    };

    redraw.current = () => {
      if (visible) start();
    };

    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
    });
    visibility.observe(canvas);

    // A still sky still has to be redrawn at its new size.
    const resize = new ResizeObserver(() => {
      if (visible) start();
    });
    resize.observe(canvas);

    const track = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const box = host.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return;
      pointer.x = ((event.clientX - box.left) / box.width) * 2 - 1;
      pointer.y = 1 - ((event.clientY - box.top) / box.height) * 2;
      pointer.inside = true;
    };
    const leave = () => {
      pointer.inside = false;
    };
    host.addEventListener('pointermove', track);
    host.addEventListener('pointerenter', track);
    host.addEventListener('pointerleave', leave);

    return () => {
      cancelAnimationFrame(frame);
      visibility.disconnect();
      resize.disconnect();
      host.removeEventListener('pointermove', track);
      host.removeEventListener('pointerenter', track);
      host.removeEventListener('pointerleave', leave);
    };
  }, []);

  // When the visitor's motion preference changes, draw again: the loop starts or stops by itself.
  useEffect(() => {
    redraw.current();
  }, [reduce]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
