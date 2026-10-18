# Motion

The sign-in screen's left half is a video: the club's dolphin, the logo's own outline
(`frontend/src/public/dolphins/shape.ts`) extruded into a rounded 3D body with three.js,
swimming under water in a 10-second loop. This folder renders it with
[Remotion](https://www.remotion.dev) (free for non-profits such as the club).

It is **not** an npm workspace: `npm ci` at the root never installs it, and the app ships
only the files it renders.

```bash
cd tools/motion
npm ci
npm run studio   # preview and scrub frames in the browser
npm run render   # writes frontend/public/motion/login-loop.{webm,mp4,jpg}
```

- `src/scene.ts` is the scene. Every frame is computed from its time alone, and every
  movement repeats a whole number of times in 10 s, so the last frame meets the first and
  a render is the same video each time.
- `render.mjs` writes WebM (VP9, ~420 KB), MP4 (H.264, ~820 KB, for Safari) and a JPEG
  poster from frame 90 (the large dolphin mid-arc), which the screen shows at once and on
  its own under reduced motion.
- Rendering needs WebGL in headless Chrome (`--gl=angle`); Remotion downloads its own
  Chrome on the first run.
- Commit the three rendered files with the change that made them.
