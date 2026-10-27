import { BufferGeometry, BufferAttribute, Color, ExtrudeGeometry, Shape, Vector3 } from 'three';
import { DOLPHIN_PATH, DOLPHIN_TILT } from './shape';

/** The logo's outline as a shape (absolute M, C and L only), y flipped for three's y-up world. */
function logoShape(): Shape {
  const s = new Shape();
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

/**
 * The logo's dolphin, extruded and bevelled into a rounded body (as tools/motion drew it for the
 * video): nose along +x, centred, back light and belly deep sky in vertex colours. Fewer segments
 * than the video's, since a school of them is drawn live.
 */
export function dolphinGeometry(): { geo: BufferGeometry; half: number } {
  const geo = new ExtrudeGeometry(logoShape(), { depth: 30, bevelEnabled: true, bevelThickness: 30, bevelSize: 11, bevelSegments: 6, curveSegments: 16 });
  geo.translate(0, 0, -15);
  geo.rotateZ(-DOLPHIN_TILT);
  geo.computeBoundingBox();
  const centre = new Vector3();
  geo.boundingBox!.getCenter(centre);
  geo.translate(-centre.x, -centre.y, 0);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  const pos = geo.attributes.position!;
  const y0 = geo.boundingBox!.min.y;
  const y1 = geo.boundingBox!.max.y;
  const top = new Color('#bae6fd');
  const bottom = new Color('#0369a1');
  const c = new Color();
  const colours = new Float32Array(pos.count * 3);
  for (let k = 0; k < pos.count; k++) {
    c.copy(bottom).lerp(top, Math.pow((pos.getY(k) - y0) / (y1 - y0), 0.8));
    colours.set([c.r, c.g, c.b], k * 3);
  }
  geo.setAttribute('color', new BufferAttribute(colours, 3));
  return { geo, half: (geo.boundingBox!.max.x - geo.boundingBox!.min.x) / 2 };
}
