import { Composition } from 'remotion';
import { LoginLoop, LOOP_SECONDS } from './LoginLoop';

const FPS = 30;

/** 4:5, the shape of the sign-in screen's left half on a 1440 × 900 laptop; wider screens crop its sides. */
export function Root() {
  return <Composition id="LoginLoop" component={LoginLoop} durationInFrames={LOOP_SECONDS * FPS} fps={FPS} width={1080} height={1350} />;
}
