// What `src/body3d/index.ts` exports. Loaded on demand (dynamic import), because it brings three.js.
import type { ExerciseId, MuscleId, Slot } from './types.ts';

export interface StageOptions {
  body: 'male' | 'female';
  /** Stops all movement except what the user drags. */
  reducedMotion: boolean;
  /** `hall`: painted sports hall floor with court lines. `plain`: no floor, transparent background. */
  scene: 'hall' | 'plain';
}
export interface View {
  /** Turn in degrees; 0 looks at the front, 180 at the back. */
  turn?: number;
  /** Where the body stands across the canvas, 0 to 1. Default 0.5. */
  across?: number;
  /** 1 = whole body fills about 80 percent of the height. */
  zoom?: number;
}
export interface PlayOptions {
  /** What is on the bar in barbell moves. Default 'big'. Changing it does not restart the movement. */
  plates?: 'none' | 'small' | 'big';
}
export interface Stage {
  /** Plays a movement, or stands still with quiet breathing for null. Blends from the current pose. */
  play(id: ExerciseId | null, options?: PlayOptions): void;
  pause(paused: boolean): void;
  /** 0 to 1 per muscle. `strong` for main muscles or heavy recent work. Blends over about half a second. */
  tint(muscles: Partial<Record<MuscleId, number>>): void;
  /** Lights up the painted court line of this kind of exercise, null for none. Hall scene only. */
  line(slot: Slot | null): void;
  view(v: View): void;
  /** Called when the user taps a muscle. */
  onPick(fn: ((id: MuscleId | null) => void) | null): void;
  /** Screen position inside the canvas of a muscle's middle, or null if it faces away. */
  where(id: MuscleId): { x: number; y: number } | null;
  /** PNG of the current picture without the floor, for the share card. */
  snapshot(width: number, height: number): Promise<Blob>;
  dispose(): void;
}
export interface Body3d {
  /** False when there is no usable graphics support; show the still pictures instead. */
  supported(): boolean;
  /** Rejects if the model cannot be loaded. The stage follows the size of the canvas and stops drawing when hidden. */
  createStage(canvas: HTMLCanvasElement, options: StageOptions): Promise<Stage>;
  /** Moves that passed the quality check. Others must not be offered to users. */
  readyMoves: readonly ExerciseId[];
}
/** Court line colours. Yellow is not among them: it is kept for buttons. */
export const LINE_COLOURS: Record<Slot, string> = {
  squat: '#ff8468', hinge: '#8fd0f2', push: '#f5a8dc', pull: '#ffffff', 'single-leg': '#c3b5ff', core: '#a8e07c', small: '#6fe0d2',
};
/** Relative, so the app works from any folder. Still pictures made from the same model, always present for every ready move. */
export const stillOf = (id: ExerciseId) => `stills/${id}.webp`;
