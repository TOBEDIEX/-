// Shared timing for the page (animation) and the renderer (audio mix).
export const FPS = 30;
export const DURATION = 20.5;
export const WIDTH = 720;
export const HEIGHT = 1280;

// Dialogue start times in seconds. Text and voice come from story.json.
export const LINE_STARTS = [0.4, 4.0, 9.9, 12.9, 15.9];

// Key moments, used by both the animation and the sound effects.
export const BEATS = {
  jump: 8.0,
  land: 9.0,
  fall: 14.0,
  splash: 14.55,
  endFade: 18.4,
};
