// The real stage with a button per movement, and `sheet`, which draws one movement from many sides into one picture.
import { Color, DirectionalLight, GridHelper, Group, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { EXERCISES, exercise } from '../../content/exercises.ts';
import { movementOf } from '../../content/movements/index.ts';
import { READY } from '../../content/movements/ready.ts';
import { bake } from '../bake.ts';
import { Body } from '../body.ts';
import { Frame } from '../clip.ts';
import { createStage } from '../index.ts';
import male from '../male.json';
import { build, drop } from '../props.ts';

export const tintOf = (id) => { const e = exercise(id); return Object.fromEntries([...e.help.map((m) => [m, 0.45]), ...e.main.map((m) => [m, 1])]); };
const query = new URLSearchParams(location.search);
if (!query.has('bare')) {
  const stage = await createStage(document.querySelector('#c'), { body: 'male', reducedMotion: query.has('calm'), scene: query.get('scene') ?? 'hall' });
  for (const e of EXERCISES) {
    const b = document.createElement('button');
    b.textContent = e.name;
    b.onclick = () => { stage.play(e.id); stage.tint(tintOf(e.id)); stage.line(e.slot); };
    document.querySelector('nav').append(b);
  }
  Object.assign(window, { stage, tintOf, exercise });
}

let studio;
async function studioOf() {
  const canvas = document.createElement('canvas'), renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  const body = await Body.load(male), scene = new Scene(), turntable = new Group(), figure = new Group();
  const sun = new DirectionalLight('#ffffff', 2.6); sun.position.set(2.4, 5, 3.4);
  figure.add(body.object); turntable.add(figure);
  scene.add(new HemisphereLight('#ffffff', '#1c6a5e', 2), sun, turntable);
  return { canvas, renderer, body, scene, turntable, figure, clips: new Map() };
}
/** tiles: { id, time, turn, rise } each; `size` in pixels, `across` tiles per row. Returns a data address. */
window.sheet = async (tiles, { size = 300, across = 4, back = '#0c5148', type = 'image/jpeg', quality = 0.85, grid = true, zoom = 1, raise = 0, room, only } = {}) => {
  studio ??= await studioOf();
  const { canvas, renderer, body, scene, turntable, figure, clips } = studio, rows = Math.ceil(tiles.length / across);
  renderer.setPixelRatio(1); renderer.setSize(size * across, size * rows, false); renderer.setScissorTest(true);
  scene.background = back ? new Color(back) : null;
  const lines = new GridHelper(4, 16, '#2f7d71', '#1f6a5f'); if (grid) turntable.add(lines);
  let props = [], shown = '';
  const camera = new PerspectiveCamera(22, 1, 0.1, 60);
  tiles.forEach((tile, i) => {
    let clip = clips.get(tile.id); if (!clip) clips.set(tile.id, (clip = bake(body.rig, movementOf(tile.id))));
    const kinds = clip.info.props, frame = new Frame(body.rig.joints.length, kinds.length);
    if (shown !== tile.id) { props.forEach(drop); props = kinds.map(build); if (props.length) figure.add(...props); body.palette.tint(tintOf(tile.id), true); shown = tile.id; }
    clip.sample(tile.time, frame); body.show(frame);
    props.forEach((p, k) => { p.position.copy(frame.props[k].position); p.quaternion.copy(frame.props[k].rotation); p.visible = only !== 'body'; });
    const { low, high } = clip.info, tall = high[1], wide = Math.hypot(high[0] - low[0], high[2] - low[2]), rise = ((tile.rise ?? 10) * Math.PI) / 180;
    const high_ = room ?? Math.max(tall / 0.92, wide / 1.0), distance = high_ / zoom / (2 * Math.tan((11 * Math.PI) / 180)), y = tall / 2 + raise;
    figure.position.set(-(low[0] + high[0]) / 2, 0, -(low[2] + high[2]) / 2);
    turntable.rotation.y = (-tile.turn * Math.PI) / 180;
    camera.position.set(0, y + Math.sin(rise) * distance, Math.cos(rise) * distance); camera.lookAt(0, y, 0);
    const x = (i % across) * size, top = (rows - 1 - Math.floor(i / across)) * size;
    renderer.setViewport(x, top, size, size); renderer.setScissor(x, top, size, size); renderer.render(scene, camera);
  });
  turntable.remove(lines); props.forEach(drop);
  return canvas.toDataURL(type, quality);
};
window.timesOf = (id) => { const m = movementOf(id); return { duration: m.duration, still: m.still, turn: m.turn, missing: m.id !== id }; };
window.readyIds = READY;
window.ready = true;
