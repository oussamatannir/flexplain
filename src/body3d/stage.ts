// One canvas with the body on it: camera, light, floor, playing and blending movements, tapping muscles.
import {
  Color, DirectionalLight, Group, HemisphereLight, MathUtils, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, Scene, Vector3,
  WebGLRenderer, WebGLRenderTarget,
} from 'three';
import type { PlayOptions, Stage, StageOptions, View } from '../contracts/body3d.ts';
import type { ExerciseId, MuscleId } from '../contracts/types.ts';
import type { Body } from './body.ts';
import { type Clip, Frame } from './clip.ts';
import { BACKGROUND, Hall } from './hall.ts';
import type { Poses } from './poses.ts';
import { build, drop, load } from './props.ts';
import { Shade } from './shade.ts';

const FOV = 22, BLEND = 0.75, TAN = Math.tan(MathUtils.degToRad(FOV / 2));
const { clamp, lerp, degToRad, smoothstep } = MathUtils;

/** How the camera frames a movement. `size` is the height of the room it sees at the figure, in metres. */
interface Shot { x: number; y: number; z: number; size: number; rise: number }

export function stageOf(canvas: HTMLCanvasElement, options: StageOptions, body: Body, poses: Poses): Stage {
  const calm = options.reducedMotion, hall = options.scene === 'hall';
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = hall;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene(), camera = new PerspectiveCamera(FOV, 1, 0.1, 60);
  if (hall) scene.background = new Color(BACKGROUND);
  const sun = new DirectionalLight('#ffffff', 2.6);
  sun.position.set(2.4, 5, 3.4);
  sun.castShadow = hall;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -1.7, right: 1.7, top: 2.2, bottom: -1.5, near: 1, far: 9 });
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0005;
  scene.add(new HemisphereLight('#ffffff', '#1c6a5e', 2), sun);
  const floor = hall ? new Hall(scene) : null, shade = hall ? new Shade(body.object) : null;
  /** `turntable` turns under the camera, `figure` stands on it so that the movement is centred. */
  const turntable = new Group(), figure = new Group();
  figure.add(body.object);
  turntable.add(figure);
  scene.add(turntable);
  if (shade) scene.add(shade.mesh);

  // ---- what is shown
  const joints = body.rig.joints.length;
  let clip: Clip = poses.clip('stand'), equipment: Group[] = [];
  let shown = new Frame(joints, 0), goal = new Frame(joints, 0), before = new Frame(joints, 0);
  let time = 0, blend = 1, paused = false, began = false;

  // ---- where it is seen from
  let turn = 0, turnGoal = 0, across = 0.5, zoom = 1, width = 1, height = 1, sway = 0, ratio = Math.min(devicePixelRatio, 1.5);
  let shot: Shot = { x: 0, y: 0.86, z: 0, size: 2.15, rise: 8.5 }, shotGoal = shot, box = clip.info;

  function frameIt() {
    const { low, high } = box, tall = high[1], wide = Math.hypot(high[0] - low[0], high[2] - low[2]) * 0.96;
    const rise = lerp(19, 8.5, clamp((tall - 0.7) / 0.9, 0, 1)), slope = Math.sin(degToRad(rise));
    const room = Math.max(0.3, 2 * Math.min(across, 1 - across)) * (width / Math.max(1, height));
    const size = Math.max(1.5, tall / 0.8, (tall + wide * slope * 0.8) / 0.92, Math.min(wide, 1.9) / room / 0.94);
    shotGoal = { x: (low[0] + high[0]) / 2, y: tall * 0.5, z: (low[2] + high[2]) / 2, size, rise };
  }
  function aimCamera(w: number, h: number, at: number, size = shot.size / zoom) {
    const distance = size / (2 * TAN), rise = degToRad(shot.rise);
    camera.aspect = w / h;
    camera.position.set(0, shot.y + Math.sin(rise) * distance, Math.cos(rise) * distance);
    camera.lookAt(0, shot.y, 0);
    camera.setViewOffset(w, h, (0.5 - at) * w, 0, w, h);
    camera.updateMatrixWorld();
    if (scene.fog && 'near' in scene.fog) { scene.fog.near = distance + 1.5; scene.fog.far = distance + 11.5; }
  }

  function play(id: ExerciseId | null, { plates = 'big' }: PlayOptions = {}) {
    const next = poses.clip(id ?? 'stand');
    if (next === clip && began) { for (const e of equipment) load(e, plates); wake(); return; }
    clip = next;
    box = clip.info;
    frameIt();
    for (const e of equipment) drop(e);
    const props = clip.info.props;
    equipment = props.map((p) => build(p));
    for (const e of equipment) load(e, plates);
    if (equipment.length) figure.add(...equipment);
    before = new Frame(joints, props.length);
    before.turns.set(shown.turns); before.hips.copy(shown.hips);
    goal = new Frame(joints, props.length); shown = new Frame(joints, props.length);
    time = calm ? clip.info.still : 0;
    blend = began && !calm ? 0 : 1;
    if (id !== null) turnTo(clip.info.turn);
    if (blend === 1) shot = shotGoal;
    began = true;
    wake();
  }
  /** Turns the short way round. */
  function turnTo(degrees: number) {
    turnGoal = turn + MathUtils.euclideanModulo(degrees - turn + 180, 360) - 180;
    if (calm) turn = turnGoal;
  }

  function pose(dt: number) {
    if (!paused && !calm) time += dt;
    clip.sample(time, goal);
    if (blend < 1) {
      blend = Math.min(1, blend + dt / BLEND);
      const k = smoothstep(blend, 0, 1);
      before.props.forEach((p, i) => { p.position.copy(goal.props[i]!.position); p.rotation.copy(goal.props[i]!.rotation); });
      shown.mix(before, goal, k);
    } else shown.mix(goal, goal, 0);
    body.show(shown);
    const grown = Math.max(0.001, smoothstep(blend, 0.35, 1));
    equipment.forEach((e, i) => {
      e.position.copy(shown.props[i]!.position); e.quaternion.copy(shown.props[i]!.rotation); e.scale.setScalar(grown);
    });
  }

  // ---- drawing
  let request = 0, last = 0, visible = true, dirty = true, slow = 0, counted = 0;
  const running = () => visible && !document.hidden;
  function wake() { dirty = true; if (!request && running()) { last = performance.now(); request = requestAnimationFrame(tick); } }

  function place() {
    figure.position.set(-shot.x, 0, -shot.z);
    turntable.rotation.y = degToRad(-(turn + sway));
    turntable.updateMatrixWorld();
    shade?.follow();
  }
  function draw() {
    aimCamera(width, height, across);
    renderer.render(scene, camera);
  }
  function tick(now: number) {
    request = 0;
    if (gone || !running()) return;
    const real = (now - last) / 1000, dt = Math.min(0.05, real);
    last = now;
    const colours = body.palette.advance(dt), lines = floor?.advance(dt) ?? false;
    const moving = !calm && !paused, turning = Math.abs(turnGoal - turn) > 0.02;
    const settle = 1 - Math.exp(-dt * 6);
    turn = turning ? lerp(turn, turnGoal, 1 - Math.exp(-dt * (drag ? 22 : 6))) : turnGoal;
    if (moving && !drag) { swayTime += dt; sway = Math.sin(swayTime * 0.35) * 6; }
    const framing = Math.abs(shotGoal.size - shot.size) + Math.abs(shotGoal.y - shot.y) + Math.abs(shotGoal.z - shot.z) > 1e-3;
    shot = framing ? {
      x: lerp(shot.x, shotGoal.x, settle), y: lerp(shot.y, shotGoal.y, settle), z: lerp(shot.z, shotGoal.z, settle),
      size: lerp(shot.size, shotGoal.size, settle), rise: lerp(shot.rise, shotGoal.rise, settle),
    } : shotGoal;
    if (dirty || colours || lines || moving || turning || framing || blend < 1) {
      dirty = false;
      pose(dt);
      place();
      draw();
      pace(real);
    }
    request = requestAnimationFrame(tick);
  }
  let swayTime = 0;
  /** Draws fewer pixels when the device cannot keep up. */
  function pace(seconds: number) {
    if (seconds > 0.2) return; // came back from the background
    counted++; if (seconds > 0.024) slow++;
    if (counted < 60) return;
    if (slow > 30 && ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.8); resize(); }
    counted = slow = 0;
  }

  // ---- size, drag and tap
  function resize() {
    width = canvas.clientWidth || 1; height = canvas.clientHeight || 1;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    frameIt();
    if (!began || calm) shot = shotGoal;
    dirty = true;
    if (began && !request) wake();
    else if (began) draw(); // a resized canvas is empty until it is drawn again
  }
  let drag: { x: number; y: number; turn: number; moved: boolean } | null = null, picked: ((id: MuscleId | null) => void) | null = null;
  canvas.style.touchAction = 'pan-y';
  const down = (e: PointerEvent) => { if (e.button === 0) { drag = { x: e.clientX, y: e.clientY, turn: turnGoal, moved: false }; canvas.setPointerCapture(e.pointerId); } };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) drag.moved = true;
    if (drag.moved) { turnGoal = drag.turn - (e.clientX - drag.x) * 0.55; if (calm) turn = turnGoal; wake(); }
  };
  const up = (e: PointerEvent) => {
    const was = drag;
    drag = null;
    if (!was || was.moved || e.type !== 'pointerup' || !picked) return;
    const r = canvas.getBoundingClientRect();
    picked(pick(e.clientX - r.left, e.clientY - r.top));
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  const pixel = new WebGLRenderTarget(1, 1), numbers = new MeshBasicMaterial({ map: body.palette.ids, fog: false });
  /** Draws the one pixel under the finger with the number of its muscle as colour. */
  function pick(x: number, y: number): MuscleId | null {
    const others = [...equipment, ...(floor ? [floor.group] : [])], background = scene.background, materials = body.meshes.map((m) => m.material);
    for (const o of others) o.visible = false;
    body.meshes.forEach((m) => { m.material = numbers; });
    scene.background = null;
    aimCamera(width, height, across);
    camera.setViewOffset(width, height, (0.5 - across) * width + x, y, 1, 1);
    renderer.setRenderTarget(pixel);
    renderer.setClearAlpha(0);
    renderer.clear();
    renderer.render(scene, camera);
    const got = new Uint8Array(4);
    renderer.readRenderTargetPixels(pixel, 0, 0, 1, 1, got);
    renderer.setRenderTarget(null);
    scene.background = background;
    body.meshes.forEach((m, i) => { m.material = materials[i]!; });
    for (const o of others) o.visible = true;
    aimCamera(width, height, across);
    return got[0] ? body.palette.muscles[got[0] - 1] ?? null : null;
  }

  const sized = new ResizeObserver(resize);
  sized.observe(canvas);
  const seen = new IntersectionObserver(([entry]) => { visible = entry?.isIntersecting ?? true; wake(); });
  seen.observe(canvas);
  document.addEventListener('visibilitychange', wake);
  let gone = false;
  resize();
  play(null);

  return {
    play,
    pause(on) { paused = on; wake(); },
    tint(muscles) { body.palette.tint(muscles, calm); wake(); },
    line(slot) { floor?.line(slot, calm); wake(); },
    view(v: View) {
      if (v.turn !== undefined) turnTo(v.turn);
      if (v.across !== undefined) across = v.across;
      if (v.zoom !== undefined) zoom = v.zoom;
      frameIt();
      if (calm) shot = shotGoal;
      wake();
    },
    onPick(fn) { picked = fn; canvas.style.cursor = fn ? 'pointer' : 'grab'; },
    where(id) {
      const eye = camera.position;
      let best: { x: number; y: number } | null = null, most = 0.2;
      for (const { point, normal } of body.spotsOf(id)) {
        const facing = normal.dot(new Vector3().subVectors(eye, point).normalize());
        if (facing <= most) continue;
        most = facing;
        const p = point.project(camera);
        best = { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height };
      }
      return best;
    },
    async snapshot(w, h) {
      const background = scene.background, paper = document.createElement('canvas');
      paper.width = w; paper.height = h;
      scene.background = null;
      if (floor) floor.group.visible = false;
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      const { low, high } = box, wide = Math.hypot(high[0] - low[0], high[2] - low[2]) * 0.96;
      aimCamera(w, h, 0.5, Math.max((high[1]) / 0.9, (Math.min(wide, 1.9) * h) / w / 0.94));
      renderer.setClearAlpha(0);
      renderer.render(scene, camera);
      paper.getContext('2d')!.drawImage(canvas, 0, 0);
      scene.background = background;
      if (floor) floor.group.visible = true;
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      draw();
      return new Promise((done, fail) => paper.toBlob((b) => (b ? done(b) : fail(new Error('The picture could not be made'))), 'image/png'));
    },
    dispose() {
      gone = true;
      cancelAnimationFrame(request);
      sized.disconnect(); seen.disconnect();
      document.removeEventListener('visibilitychange', wake);
      for (const [type, fn] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]] as const) canvas.removeEventListener(type, fn);
      for (const e of equipment) drop(e);
      floor?.dispose(); shade?.dispose(); body.dispose(); pixel.dispose(); numbers.dispose(); renderer.dispose();
    },
  };
}
