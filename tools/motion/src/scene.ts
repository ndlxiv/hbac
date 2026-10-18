import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { DOLPHIN_PATH, DOLPHIN_TILT } from '../../../frontend/src/public/dolphins/shape';

export interface Scene {
  /** Draws the scene at `t` seconds; the loop repeats every `loop` seconds. */
  renderAt(t: number): void;
  dispose(): void;
}

/** The logo's outline as a shape (absolute M, C and L only), y flipped for three's y-up world. */
function logoShape(): THREE.Shape {
  const s = new THREE.Shape();
  const tok = DOLPHIN_PATH.match(/[MCL]|-?\d*\.?\d+/g)!;
  let i = 0;
  let cmd = '';
  const n = () => Number(tok[i++]);
  while (i < tok.length) {
    if (/[MCL]/.test(tok[i]!)) cmd = tok[i++]!;
    if (cmd === 'M') {
      s.moveTo(n(), -n());
      cmd = 'L';
    } else if (cmd === 'L') s.lineTo(n(), -n());
    else if (cmd === 'C') {
      const a = n(), b = -n(), c = n(), d = -n(), e = n(), f = -n();
      s.bezierCurveTo(a, b, c, d, e, f);
    }
  }
  return s;
}

/** A canvas painted by `paint`, for gradients three cannot make by itself. */
function canvasTexture(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  return new THREE.CanvasTexture(c);
}

/** The logo's dolphin, extruded and bevelled into a rounded body: nose along +x, centred, back light, belly deep sky. */
function dolphinGeometry(): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(logoShape(), { depth: 30, bevelEnabled: true, bevelThickness: 30, bevelSize: 11, bevelSegments: 12, curveSegments: 28 });
  geo.translate(0, 0, -15);
  geo.rotateZ(-DOLPHIN_TILT);
  geo.computeBoundingBox();
  const centre = new THREE.Vector3();
  geo.boundingBox!.getCenter(centre);
  geo.translate(-centre.x, -centre.y, 0);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  const pos = geo.attributes.position!;
  const y0 = geo.boundingBox!.min.y;
  const y1 = geo.boundingBox!.max.y;
  const top = new THREE.Color('#bae6fd');
  const bottom = new THREE.Color('#0369a1');
  const c = new THREE.Color();
  const colours = new Float32Array(pos.count * 3);
  for (let k = 0; k < pos.count; k++) {
    c.copy(bottom).lerp(top, Math.pow((pos.getY(k) - y0) / (y1 - y0), 0.8));
    colours.set([c.r, c.g, c.b], k * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geo;
}

/** A seeded generator, so the bubbles fall in the same places on every render. */
function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function createScene(canvas: HTMLCanvasElement, width: number, height: number, loop: number): Scene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  // Water, lighter towards the surface.
  const water = canvasTexture(4, 512, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, '#1d5a86');
    gr.addColorStop(0.35, '#0f3558');
    gr.addColorStop(0.75, '#0a2540');
    gr.addColorStop(1, '#06182b');
    g.fillStyle = gr;
    g.fillRect(0, 0, 4, 512);
  });
  water.colorSpace = THREE.SRGBColorSpace;
  scene.background = water;
  scene.fog = new THREE.Fog(0x0b2a47, 1500, 3400);

  const camera = new THREE.PerspectiveCamera(38, width / height, 10, 5000);
  camera.position.set(0, 0, 1400);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.HemisphereLight(0xbae6fd, 0x0a2540, 1.3));
  const sun = new THREE.DirectionalLight(0xe0f2fe, 2.2);
  sun.position.set(-300, 900, 600);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x38bdf8, 1.4);
  rim.position.set(400, -200, -500);
  scene.add(rim);

  const geo = dolphinGeometry();
  const skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.2, sheen: 0.25, sheenColor: new THREE.Color('#bae6fd') });
  const dolphin = (scale: number) => {
    const mesh = new THREE.Mesh(geo, skin);
    mesh.scale.setScalar(scale);
    const g = new THREE.Group();
    g.add(mesh);
    scene.add(g);
    return g;
  };

  // Light from the surface: soft additive shafts, brightening and dimming in turn.
  const shaft = canvasTexture(64, 256, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(186,230,253,0.55)');
    gr.addColorStop(1, 'rgba(186,230,253,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 256);
    const img = g.getImageData(0, 0, 64, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) img.data[(y * 64 + x) * 4 + 3]! *= Math.sin((Math.PI * x) / 63) ** 2;
    g.putImageData(img, 0, 0);
  });
  const rays = ([[-260, 170, 0.22, 0], [-60, 120, 0.28, 2], [170, 210, 0.2, 4], [330, 140, 0.25, 6]] as const).map(([x, w, rot, phase]) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, 1500),
      new THREE.MeshBasicMaterial({ map: shaft, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
    );
    m.position.set(x, 300, -400);
    m.rotation.z = rot;
    scene.add(m);
    return { m, phase };
  });

  // Bubbles rising, each a whole number of times per loop.
  const rnd = seeded(7);
  const bubbleGeo = new THREE.SphereGeometry(1, 16, 12);
  const bubbleMat = new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.35, roughness: 0.05, clearcoat: 1, depthWrite: false });
  const bubbles = Array.from({ length: 34 }, () => {
    const m = new THREE.Mesh(bubbleGeo, bubbleMat);
    m.scale.setScalar(3 + rnd() * 7);
    scene.add(m);
    return { m, x: -420 + rnd() * 840, z: -300 + rnd() * 500, phase: rnd(), k: 1 + Math.floor(rnd() * 2), sway: rnd() * 6.28 };
  });

  // The school, far and middle: each crosses a whole number of times per loop, the far pair the other way.
  const school = [
    { s: 0.36, y: 260, z: -500, k: 1, phase: 0.0, amp: 40, dir: 1 },
    { s: 0.3, y: 360, z: -700, k: 1, phase: 0.12, amp: 30, dir: 1 },
    { s: 0.42, y: 160, z: -350, k: 1, phase: 0.3, amp: 50, dir: 1 },
    { s: 0.32, y: 420, z: -650, k: 1, phase: 0.55, amp: 35, dir: 1 },
    { s: 0.38, y: 60, z: -450, k: 1, phase: 0.72, amp: 45, dir: 1 },
    { s: 0.26, y: -60, z: -1000, k: 2, phase: 0.4, amp: 30, dir: -1 },
    { s: 0.24, y: 0, z: -1150, k: 2, phase: 0.85, amp: 25, dir: -1 },
  ].map((o) => ({ ...o, g: dolphin(o.s) }));
  const hero = dolphin(0.72);

  const along = (o: (typeof school)[number], u: number) => {
    const span = 1900;
    return [o.dir * (-span / 2 + span * u), o.y + o.amp * Math.sin(u * Math.PI * 4 + o.phase * 9)] as const;
  };

  return {
    renderAt(t) {
      const p = (((t % loop) + loop) % loop) / loop;
      for (const o of school) {
        const u = (p * o.k + o.phase) % 1;
        const [x, y] = along(o, u);
        const [x2, y2] = along(o, (u + 0.002) % 1);
        const head = Math.atan2(y2 - y, x2 - x);
        o.g.position.set(x, y, o.z);
        o.g.rotation.set(0, 0, 0);
        o.g.rotateY(o.dir < 0 ? Math.PI : 0);
        o.g.rotateZ(o.dir < 0 ? Math.PI - head : head);
        o.g.rotateX(0.35 * Math.sin(u * Math.PI * 4 + o.phase * 5)); // a gentle roll shows the body's depth
      }
      // The hero comes up from the deep at the lower left, arcs across in front turning its body, and goes.
      const a = Math.min(1, Math.max(0, (p - 0.04) / 0.7));
      const e = a * a * (3 - 2 * a);
      const arc = (v: number) => [-720 + 1500 * v, -520 + 760 * Math.sin(Math.PI * v) - 120 * v] as const;
      const [hx, hy] = arc(e);
      const [nx, ny] = arc(Math.min(1, e + 0.01));
      hero.visible = a > 0 && a < 1;
      hero.position.set(hx, hy, 150 - 250 * Math.sin(Math.PI * e));
      hero.rotation.set(0, 0, 0);
      hero.rotateZ(Math.atan2(ny - hy, nx - hx));
      hero.rotateY(-0.5 + e);
      hero.rotateX(0.6 * Math.sin(Math.PI * 2 * e));
      for (const r of rays) (r.m.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.45 * Math.sin(p * 2 * Math.PI + r.phase);
      for (const b of bubbles) {
        const v = (p * b.k + b.phase) % 1;
        b.m.position.set(b.x + 14 * Math.sin(v * 12 + b.sway), -620 + 1300 * v, b.z);
      }
      renderer.render(scene, camera);
    },
    dispose() {
      renderer.dispose();
      pmrem.dispose();
    },
  };
}
