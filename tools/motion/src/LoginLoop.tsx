import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion';
import { createScene, type Scene } from './scene';

export const LOOP_SECONDS = 10;

/**
 * The club's dolphins under water, a seamless loop. Every frame is computed from its number
 * alone (`Scene.renderAt`), so a render is the same video every time and frame 300 is frame 0.
 */
export function LoginLoop() {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [setup] = useState(() => delayRender('three.js scene'));

  useEffect(() => {
    const s = createScene(canvas.current!, width, height, LOOP_SECONDS);
    setScene(s);
    continueRender(setup);
    return () => s.dispose();
  }, [width, height, setup]);

  // Drawn before Remotion takes the frame: the canvas keeps its buffer for the screenshot.
  useLayoutEffect(() => {
    scene?.renderAt(frame / fps);
  }, [scene, frame, fps]);

  return (
    <AbsoluteFill style={{ backgroundColor: '#06182b' }}>
      <canvas ref={canvas} width={width} height={height} style={{ width, height }} />
    </AbsoluteFill>
  );
}
