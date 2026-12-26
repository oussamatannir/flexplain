import { useState, type ReactNode } from 'react';
import { Title, useWide } from '../bits.tsx';
import { useScene } from '../stage.tsx';

type Source = 'research' | 'ours' | 'both';
const TAG: Record<Source, string> = { research: 'From research', ours: 'Our choice', both: 'Research and our choice' };
const TOPICS: { title: string; source: Source; body: ReactNode }[] = [
  { title: 'Where it comes from', source: 'research', body: (
    <>
      <p>The plan follows the 2026 position stand of the American College of Sports Medicine, which reviewed 137 systematic reviews. The points used here:</p>
      <ul>
        <li>Train every main muscle group at least twice a week, with at least two sets per exercise.</li>
        <li>For muscle growth, about ten or more sets a week per muscle. Past about 18 to 20, little is added.</li>
        <li>For strength, heavier weights, about 80 percent of the most you can lift.</li>
        <li>Stopping with 2 to 3 reps left is enough. You do not need to go until nothing moves.</li>
      </ul>
      <p>Read it: <a className="link" href="https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/" target="_blank" rel="noopener noreferrer">open article</a>, doi 10.1249/mss.0000000000003897.</p>
    </>) },
  { title: 'Goals', source: 'both', body: (
    <>
      <table><thead><tr><th scope="col">Goal</th><th scope="col">Reps</th><th scope="col">Sets a week per muscle</th></tr></thead><tbody>
        <tr><th scope="row">Get stronger</th><td>4 to 6 with a barbell, 6 to 8 otherwise</td><td>6</td></tr>
        <tr><th scope="row">Build muscle</th><td>8 to 12</td><td>10</td></tr>
        <tr><th scope="row">Stay fit</th><td>8 to 12</td><td>6</td></tr></tbody></table>
      <p>Only the ten sets for growth come from research. The other numbers are our choice. A main muscle counts one per set, a helping muscle half. Beginners start at 60 percent and add one set per muscle a week.</p>
      <p>Rests are our choice too: 45 seconds to 3 minutes, longer for heavy barbell exercises and for strength.</p>
    </>) },
  { title: 'The next weight', source: 'ours', body: (
    <>
      <ul>
        <li><b>Up one step</b> when every set reached the reps you needed, with 2 or more left.</li>
        <li><b>Up a second step</b> when 4 or more were left on the last set, as long as the whole rise stays within 10 percent.</li>
        <li><b>Same weight</b> when you are not there yet. Aim for one more rep.</li>
        <li><b>Down one step</b> when two or more sets were under the range, or when you went lighter during the session because it was too heavy.</li>
        <li><b>10 percent less</b> after 14 to 27 days away, <b>20 percent less</b> after 28 days or more.</li>
      </ul>
      <p>The result is always rounded down to a weight you can make. If your next weight is a big jump, you need more reps first: 3 more for a jump above 10 percent, 6 more above 25 percent. Above 50 percent the weight never rises by itself, unless you managed it before.</p>
      <p>A weight that was too heavy asks for 2 more reps before you try it again. After three times it no longer rises by itself.</p>
    </>) },
  { title: 'Without weights', source: 'ours', body: (
    <><p>Bodyweight exercises grow by reps first, then by sets up to four, then by a harder version. After two sessions under the range you get the easier one. Holds grow by 5 seconds, up to 45.</p>
      <p>Push-ups go from raised hands, to the floor, to pike push-ups. Chin-ups go from slow lowering, to full chin-ups, to pull-ups.</p></>) },
  { title: 'The first weight', source: 'ours', body: (
    <p>If you do not know your weight, the first session finds it. You start light, do 8 reps and say how many more you had. With 4 or more left you go up and try again, five tries at most. With 3 or fewer left, that is your weight.</p>) },
  { title: 'Missed and moved days', source: 'ours', body: (
    <><p>Workouts wait in a line. A missed one stays next, and the others move back. Nothing is doubled.</p>
      <p>Sessions that train the same muscles are planned at least two days apart, or three when you train twice a week. You can still move them closer yourself. No seven days hold more workouts than you asked for.</p></>) },
  { title: 'Less time today', source: 'ours', body: (
    <><p>A rep counts as 3 seconds. Add the rests, and one minute to set up each exercise. To fit your time, small moves go first, then core work, then sets go down to two, then the main move whose muscles you trained last.</p>
      <p>What is left out moves to the next workout if there is room. If not, the app tells you.</p></>) },
  { title: 'The steady range', source: 'ours', body: (
    <p>The painted lane on the Plan screen runs from 80 to 120 percent of your average weekly sets over the last four weeks. In the beginning it comes from the plan itself. It is only a picture. It says nothing about injuries and never changes your plan.</p>) },
  { title: 'Colours on the body', source: 'ours', body: (
    <p>Each set counts one for a main muscle and half for a helping muscle, and fades by half every 48 hours. From 3 on it says trained hard, from 1 on trained lightly, and below that rested. The colour shows where your training went. It cannot tell how your muscles feel. Only you can.</p>) },
];

export function Rules() {
  const wide = useWide();
  const [at, setAt] = useState(0);
  useScene({ away: true });
  const t = TOPICS[at]!;
  const article = <article className="panel rule" aria-live="polite" key={at}><h2>{t.title}</h2><p className="was">{TAG[t.source]}</p>{t.body}</article>;
  return (
    <main className="rules">
      <Title>How the rules work</Title>
      <p className="meta">Plain rules, no guessing. The same answers always give the same plan.</p>
      <div className="rules-grid">
        <ul className="topics">{TOPICS.map((x, i) => <li key={x.title}><button aria-pressed={i === at} onClick={() => setAt(i)}><b>{x.title}</b><small>{TAG[x.source]}</small></button>{!wide && i === at && article}</li>)}</ul>
        {wide && article}
      </div>
    </main>
  );
}
