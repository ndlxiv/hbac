#!/usr/bin/env node
/**
 * Renders the sign-in screen's loop into frontend/public/motion/: WebM (VP9, what most
 * browsers play), MP4 (H.264, for Safari) and a JPEG poster, shown at once and on its own
 * under reduced motion. Run from tools/motion after `npm ci`; see README.md.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const out = join(import.meta.dirname, '../../frontend/public/motion');
mkdirSync(out, { recursive: true });
const remotion = (...args) => execFileSync('npx', ['remotion', ...args, '--gl=angle', '--log=warn'], { stdio: 'inherit', cwd: import.meta.dirname });

remotion('render', 'src/index.ts', 'LoginLoop', join(out, 'login-loop.webm'), '--codec=vp9', '--crf=40');
remotion('render', 'src/index.ts', 'LoginLoop', join(out, 'login-loop.mp4'), '--codec=h264', '--crf=26');
// Frame 90: the large dolphin mid-arc, the school spread out.
remotion('still', 'src/index.ts', 'LoginLoop', join(out, 'login-loop.jpg'), '--frame=90', '--image-format=jpeg', '--jpeg-quality=82');

for (const f of ['login-loop.webm', 'login-loop.mp4', 'login-loop.jpg']) console.log(f.padEnd(18), `${(statSync(join(out, f)).size / 1024).toFixed(0)} KB`);
