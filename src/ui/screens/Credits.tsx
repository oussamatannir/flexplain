import { exercise } from '../../content/exercises.ts';
import type { ExerciseId } from '../../contracts/types.ts';
import { Title } from '../bits.tsx';
import { PHOTOS, WELCOME_PHOTO, type Photo } from '../content.ts';
import { useScene } from '../stage.tsx';

const Out = ({ to, children }: { to: string; children: string }) => <a className="link" href={to} target="_blank" rel="noopener noreferrer">{children}</a>;
const PARTS = [
  ['React', 'MIT', 'https://github.com/facebook/react'], ['three.js', 'MIT', 'https://github.com/mrdoob/three.js'],
  ['Dexie', 'Apache 2.0', 'https://github.com/dexie/Dexie.js'], ['Zod', 'MIT', 'https://github.com/colinhacks/zod'],
] as const;

export function Credits() {
  useScene({ away: true });
  const all: [string, Photo][] = [['Welcome', WELCOME_PHOTO], ...(Object.entries(PHOTOS) as [ExerciseId, Photo][]).map(([id, p]): [string, Photo] => [exercise(id).name, p])];
  return (
    <main className="credits">
      <Title>Credits and licences</Title>
      <div className="credits-grid">
        <section>
          <h2>The 3D body</h2>
          <p>human-muscle-rig © 2026 Robin Neubauer, licensed under <Out to="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out>. Adapted from BodyParts3D, © The Database Center for Life Science licensed under <Out to="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/">CC Attribution 4.0 International</Out>. Changed here: colours, file size, movements and equipment.</p>
          <h2>Letters</h2>
          <p>Archivo by Omnibus-Type, <Out to="https://openfontlicense.org/">SIL Open Font License 1.1</Out>.</p>
          <h2>Training rules</h2>
          <p>Based on the American College of Sports Medicine position stand of 2026, <Out to="https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/">PMC12965823</Out>.</p>
          <h2>Software</h2>
          <ul className="mini">{PARTS.map(([n, l, u]) => <li key={n}><Out to={u}>{n}</Out><small>{l}</small></li>)}</ul>
        </section>
        <section>
          <h2>Photos</h2>
          <ul className="photo-list">{all.map(([where, p]) => (
            <li key={where}><b>{where}</b><span><Out to={p.page}>{p.title}</Out> by {p.author}, <Out to={p.licenceUrl}>{p.licence}</Out>. {p.changes}</span></li>
          ))}</ul>
        </section>
      </div>
    </main>
  );
}
