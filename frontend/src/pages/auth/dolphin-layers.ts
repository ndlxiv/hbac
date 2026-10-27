import {
  AnimationMixer, Box3, Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, MeshStandardMaterial, MeshPhongMaterial, Object3D, SkinnedMesh, Vector3,
  type AnimationClip, type BufferGeometry, type Scene,
} from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { dolphinGeometry } from '../../public/dolphins/dolphin-3d';
import { DOLPHIN_LENGTH } from '../../public/dolphins/shape';
import type { Dolphin } from '../../public/dolphins/school';

/**
 * What draws the school's dolphins in the three.js trial (Plan BQ). The simulation (school.ts) says
 * where each is, which way it heads and how far it has rolled; a layer puts a body there.
 * `time` is the shared clock the tail bend reads.
 */
export interface DolphinLayer {
  /** The most dolphins it can draw. */
  cap: number;
  update(list: Dolphin[], h: number, dt: number): void;
  dispose(): void;
}

/** The logo's own outline, extruded: one instanced mesh, the tail bends in the vertex shader. */
export function logoLayer(scene: Scene, time: { value: number }): DolphinLayer {
  const cap = 160;
  const { geo, half } = dolphinGeometry();
  const phases = new Float32Array(cap);
  for (let i = 0; i < cap; i++) phases[i] = Math.random() * 6.28;
  geo.setAttribute('aPhase', new InstancedBufferAttribute(phases, 1));
  const skin = new MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0 });
  skin.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute float aPhase;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float tailT = clamp((${half.toFixed(1)} - transformed.x) / ${(half * 2).toFixed(1)}, 0.0, 1.0);
         transformed.y += sin(uTime * 6.0 + aPhase - tailT * 4.0) * 16.0 * tailT * tailT;`,
      );
  };
  const fish = new InstancedMesh(geo, skin, cap);
  fish.instanceMatrix.setUsage(DynamicDrawUsage);
  fish.frustumCulled = false;
  fish.setColorAt(0, new Color(1, 1, 1));
  scene.add(fish);
  const dummy = new Object3D();
  const tint = new Color();
  return {
    cap,
    update(list, h) {
      const count = Math.min(cap, list.length);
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
    },
    dispose() {
      scene.remove(fish);
      geo.dispose();
      skin.dispose();
    },
  };
}

const MODEL_URL = '/models/dolphin.fbx';
/** The file has its nose along +z and its back along +y; a quarter turn about y puts the nose along +x. */
const MODEL_TURN: [number, number, number] = [0, Math.PI / 2, 0];

/** The body is drawn a little larger than the simulation's length: the detail is worth seeing. */
const MODEL_SCALE = 1.5;

/**
 * The file lists its triangles with the two materials interleaved, so the loader cuts the mesh into
 * dozens of runs, each its own draw call (1,100 calls for 26 swimmers). Put the triangles of each
 * material together: two runs, two calls.
 */
function groupByMaterial(geo: BufferGeometry) {
  const count = geo.index ? geo.index.count : geo.attributes.position!.count;
  const at = (i: number) => (geo.index ? geo.index.getX(i) : i);
  const per = new Map<number, number[]>();
  for (const g of geo.groups.length ? geo.groups : [{ start: 0, count, materialIndex: 0 }]) {
    const list = per.get(g.materialIndex ?? 0) ?? [];
    for (let i = g.start; i < g.start + g.count; i++) list.push(at(i));
    per.set(g.materialIndex ?? 0, list);
  }
  const out: number[] = [];
  const groups: { start: number; count: number; materialIndex: number }[] = [];
  for (const [materialIndex, list] of [...per].sort((a, b) => a[0] - b[0])) {
    groups.push({ start: out.length, count: list.length, materialIndex });
    for (const v of list) out.push(v);
  }
  geo.setIndex(out);
  geo.clearGroups();
  for (const g of groups) geo.addGroup(g.start, g.count, g.materialIndex);
}

/**
 * A finished dolphin, not one drawn by us: "Dolphin" from Quaternius's Animated Fish Pack (CC0, public
 * domain), a rigged low-poly body with its own swimming clip, loaded from /models/dolphin.fbx. Each
 * swimmer is a skinned clone with its own animation clock, so tails beat out of step; the model is
 * turned to put its nose along +x and its back up, and scaled to the simulation's length.
 */
export async function modelLayer(scene: Scene): Promise<DolphinLayer> {
  const root = await new FBXLoader().loadAsync(MODEL_URL);
  const clips: AnimationClip[] = root.animations;
  root.traverse((o) => {
    if ((o as SkinnedMesh).isSkinnedMesh) groupByMaterial((o as SkinnedMesh).geometry);
  });
  const box = new Box3().setFromObject(root, true);
  // The file's greys are muted for a game; here the back takes the club's sky blue and the belly its pale one.
  const back = new Color('#38bdf8');
  const belly = new Color('#e0f2fe');
  root.traverse((o) => {
    const m = (o as SkinnedMesh).material;
    if (!m) return;
    for (const x of Array.isArray(m) ? m : [m]) {
      const mat = x as MeshPhongMaterial;
      mat.color.copy(mat.name === 'Top' ? back : belly);
      mat.emissive.copy(mat.color).multiplyScalar(0.28);
      mat.shininess = 40;
    }
  });
  const size = box.getSize(new Vector3());
  const centre = box.getCenter(new Vector3());
  // Longest side is its length; the model is wrapped so its middle sits at the origin.
  const length = Math.max(size.x, size.y, size.z);
  const cap = 26;
  const holders: Group[] = [];
  const mixers: AnimationMixer[] = [];
  const speeds: number[] = [];
  for (let i = 0; i < cap; i++) {
    const body = clone(root);
    body.position.set(-centre.x, -centre.y, -centre.z);
    const inner = new Group();
    inner.add(body);
    inner.rotation.set(...MODEL_TURN);
    const holder = new Group();
    holder.add(inner);
    holder.visible = false;
    scene.add(holder);
    holders.push(holder);
    if (clips[0]) {
      const mixer = new AnimationMixer(body);
      const action = mixer.clipAction(clips[0]);
      action.time = Math.random() * clips[0].duration;
      action.play();
      mixers.push(mixer);
    }
    speeds.push(0.85 + Math.random() * 0.4);
  }
  return {
    cap,
    update(list, h, dt) {
      for (let i = 0; i < cap; i++) {
        const holder = holders[i]!;
        const d = list[i];
        if (!d) {
          holder.visible = false;
          continue;
        }
        holder.visible = true;
        holder.position.set(d.x, h - d.y, 0);
        holder.rotation.set(0, 0, 0);
        holder.rotateZ(-d.angle);
        holder.rotateX(((1 - d.flip) * Math.PI) / 2);
        holder.scale.setScalar((d.size * MODEL_SCALE) / length);
        mixers[i]?.update(dt * speeds[i]!);
      }
    },
    dispose() {
      for (const h of holders) scene.remove(h);
      root.traverse((o) => {
        const m = o as { geometry?: { dispose(): void }; material?: { dispose(): void } | { dispose(): void }[] };
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((x) => x.dispose());
        else m.material?.dispose();
      });
    },
  };
}

