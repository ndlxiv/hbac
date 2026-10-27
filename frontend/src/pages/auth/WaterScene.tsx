import { useEffect, useRef } from 'react';
import {
  ACESFilmicToneMapping, AdditiveBlending, Color, DirectionalLight, DynamicDrawUsage, Float32BufferAttribute, HemisphereLight,
  InstancedBufferAttribute, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, Scene,
  ShaderMaterial, SphereGeometry, BufferGeometry, WebGLRenderer,
} from 'three';
import { dolphinGeometry } from '../../public/dolphins/dolphin-3d';
import { DOLPHIN_LENGTH } from '../../public/dolphins/shape';
import { burst, createSchool, resize, schoolSize, step, TUNING, type School } from '../../public/dolphins/school';

/**
 * A trial (Plan BQ): the sign-in screen's water and dolphins drawn live with three.js. The very
 * school of the home page (`school.ts`: boids, pointer, click) drives real extruded dolphins that
 * roll over as they turn and beat their tails (a vertex bend), over a water shader: depth colour,
 * caustics near the surface and drifting light shafts. Shown with /login?scene=3d only; if WebGL
 * is missing it tells its parent, which falls back to the canvas school.
 */

const CAPACITY = 160;
const BUBBLES = 64;
const DISTANCE = 1500;

const WATER_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

// Caustics after the classic tileable water-light pattern, two scales, brighter near the surface.
const WATER_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform vec2 uRes;
  varying vec2 vUv;
  float caustic(vec2 uv, float t) {
    vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
    vec2 i = p;
    float c = 1.0;
    float inten = 0.005;
    for (int n = 0; n < 4; n++) {
      float tt = t * (1.0 - (3.5 / float(n + 1)));
      i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
      c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
    }
    c /= 4.0;
    c = 1.17 - pow(c, 1.4);
    return pow(abs(c), 8.0);
  }
  void main() {
    float depth = 1.0 - vUv.y;
    vec3 top = vec3(0.114, 0.353, 0.525);
    vec3 mid = vec3(0.059, 0.208, 0.345);
    vec3 low = vec3(0.024, 0.094, 0.169);
    vec3 col = mix(top, mid, smoothstep(0.0, 0.4, depth));
    col = mix(col, low, smoothstep(0.35, 1.0, depth));
    float fall = smoothstep(1.0, 0.2, depth);
    vec2 uv = vec2(vUv.x * uRes.x / uRes.y, vUv.y) * 0.9;
    float c = caustic(uv, uTime * 0.5) + 0.6 * caustic(uv * 1.7 + 3.1, uTime * 0.35 + 2.0);
    col += vec3(0.45, 0.78, 0.95) * c * 0.32 * fall;
    float shafts = 0.0;
    for (int k = 0; k < 4; k++) {
      float f = float(k);
      float x = 0.12 + 0.24 * f + 0.03 * sin(uTime * 0.3 + f * 2.0);
      float d = (vUv.x - x) + (vUv.y - 1.0) * 0.3;
      shafts += exp(-d * d * 700.0) * (0.55 + 0.45 * sin(uTime * 0.5 + f * 1.7));
    }
    col += vec3(0.55, 0.85, 1.0) * shafts * 0.11 * fall;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export default function WaterScene({ paused = false, onFail }: { paused?: boolean; onFail?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const runRef = useRef<() => void>(() => {});
  const failRef = useRef(onFail);
  failRef.current = onFail;

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    } catch {
      failRef.current?.();
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr);
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    const scene = new Scene();
    const camera = new PerspectiveCamera(30, 1, 100, 6000);

    // The water: one triangle covering the screen, drawn first and behind everything.
    const clock = { value: 0 };
    const res = { value: { x: 1, y: 1 } };
    const waterGeo = new BufferGeometry();
    waterGeo.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const water = new Mesh(
      waterGeo,
      new ShaderMaterial({ vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT, uniforms: { uTime: clock, uRes: res }, depthTest: false, depthWrite: false }),
    );
    water.frustumCulled = false;
    water.renderOrder = -1;
    scene.add(water);

    scene.add(new HemisphereLight(0xbae6fd, 0x0a2540, 1.5));
    const sun = new DirectionalLight(0xe0f2fe, 2.4);
    sun.position.set(-300, 900, 700);
    scene.add(sun);
    const rim = new DirectionalLight(0x38bdf8, 1.3);
    rim.position.set(500, -200, -600);
    scene.add(rim);

    // The school: one instanced mesh, one draw call; the tail bends in the vertex shader.
    const { geo, half } = dolphinGeometry();
    const phases = new Float32Array(CAPACITY);
    for (let i = 0; i < CAPACITY; i++) phases[i] = Math.random() * 6.28;
    geo.setAttribute('aPhase', new InstancedBufferAttribute(phases, 1));
    const skin = new MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0 });
    skin.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = clock;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute float aPhase;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float tailT = clamp((${half.toFixed(1)} - transformed.x) / ${(half * 2).toFixed(1)}, 0.0, 1.0);
           transformed.y += sin(uTime * 6.0 + aPhase - tailT * 4.0) * 16.0 * tailT * tailT;`,
        );
    };
    const fish = new InstancedMesh(geo, skin, CAPACITY);
    fish.instanceMatrix.setUsage(DynamicDrawUsage);
    fish.frustumCulled = false;
    fish.setColorAt(0, new Color(1, 1, 1));
    scene.add(fish);

    const bubbleMesh = new InstancedMesh(
      new SphereGeometry(1, 10, 8),
      new MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.4, depthWrite: false, blending: AdditiveBlending }),
      BUBBLES,
    );
    bubbleMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    bubbleMesh.frustumCulled = false;
    scene.add(bubbleMesh);

    const dummy = new Object3D();
    const tint = new Color();
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let school: School | null = null;
    let w = 0;
    let h = 0;

    const fit = () => {
      w = host.clientWidth;
      h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      const fov = (2 * Math.atan(h / 2 / DISTANCE) * 180) / Math.PI;
      camera.fov = fov;
      camera.aspect = w / h;
      camera.position.set(w / 2, h / 2, DISTANCE);
      camera.lookAt(w / 2, h / 2, 0);
      camera.updateProjectionMatrix();
      res.value.x = w;
      res.value.y = h;
      const n = Math.min(CAPACITY, schoolSize(w));
      if (!school) school = createSchool(n, w, h, Math.random, TUNING);
      else resize(school, w, h, n);
      if (still) {
        for (let i = 0; i < 90; i++) step(school, 1 / 30);
        draw();
      }
    };

    const draw = () => {
      if (!school) return;
      clock.value = school.time;
      const list = school.dolphins;
      const count = Math.min(CAPACITY, list.length);
      for (let i = 0; i < count; i++) {
        const d = list[i]!;
        dummy.position.set(d.x, h - d.y, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.rotateZ(-d.angle);
        // Heading left it rolls over (flip 1 to -1) so its back stays up: a real roll, not a mirror.
        dummy.rotateX(((1 - d.flip) * Math.PI) / 2);
        dummy.scale.setScalar(d.size / DOLPHIN_LENGTH);
        dummy.updateMatrix();
        fish.setMatrixAt(i, dummy.matrix);
        fish.setColorAt(i, tint.setScalar(0.55 + 0.45 * d.alpha));
      }
      fish.count = count;
      fish.instanceMatrix.needsUpdate = true;
      if (fish.instanceColor) fish.instanceColor.needsUpdate = true;
      const bubbles = school.bubbles;
      const bc = Math.min(BUBBLES, bubbles.length);
      for (let i = 0; i < bc; i++) {
        const b = bubbles[i]!;
        dummy.position.set(b.x, h - b.y, 40);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(b.r);
        dummy.updateMatrix();
        bubbleMesh.setMatrixAt(i, dummy.matrix);
      }
      bubbleMesh.count = bc;
      bubbleMesh.instanceMatrix.needsUpdate = true;
      renderer.render(scene, camera);
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(host);

    let raf = 0;
    let last = 0;
    let onScreen = true;
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      if (!school) return;
      step(school, last ? (t - last) / 1000 : 1 / 60);
      draw();
      last = t;
    };
    const run = () => {
      if (still) return;
      const go = onScreen && document.visibilityState === 'visible' && !pausedRef.current;
      if (go && !raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      } else if (!go && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    runRef.current = run;

    // The pointer parts the school and a click scatters it, as on the home page.
    const at = (e: PointerEvent | MouseEvent) => {
      const r = host.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onMove = (e: PointerEvent) => {
      if (school && e.pointerType !== 'touch') school.pointer = { ...at(e), still: 0 };
    };
    const onLeave = () => {
      if (school) school.pointer = null;
    };
    const onTap = (e: MouseEvent) => {
      if (school) burst(school, at(e).x, at(e).y);
    };
    if (!still) {
      host.addEventListener('pointermove', onMove, { passive: true });
      host.addEventListener('pointerleave', onLeave, { passive: true });
      host.addEventListener('click', onTap, { passive: true });
    }
    const io = new IntersectionObserver(([e]) => {
      onScreen = Boolean(e?.isIntersecting);
      run();
    });
    io.observe(host);
    document.addEventListener('visibilitychange', run);
    run();

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', run);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      host.removeEventListener('click', onTap);
      geo.dispose();
      skin.dispose();
      waterGeo.dispose();
      bubbleMesh.geometry.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    };
  }, []);
  useEffect(() => runRef.current(), [paused]);

  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
