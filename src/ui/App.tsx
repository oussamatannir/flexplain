import { Component, useEffect, useState, type ReactNode } from 'react';
import { EXERCISES } from '../content/exercises.ts';
import type { ExerciseId } from '../contracts/types.ts';
import { startOffline, type Offline } from '../offline/index.ts';
import { Icon, useSystemCalm } from './bits.tsx';
import { go, href, useRoute } from './router.ts';
import { Body } from './screens/Body.tsx';
import { Change } from './screens/Change.tsx';
import { Credits } from './screens/Credits.tsx';
import { ExerciseDetail, Exercises } from './screens/Exercises.tsx';
import { Finish } from './screens/Finish.tsx';
import { Plan } from './screens/Plan.tsx';
import { Rules } from './screens/Rules.tsx';
import { Settings } from './screens/Settings.tsx';
import { Setup } from './screens/Setup.tsx';
import { Today } from './screens/Today.tsx';
import { Train } from './screens/Train.tsx';
import { Welcome } from './screens/Welcome.tsx';
import { activeSession } from './session.ts';
import { Hall } from './stage.tsx';
import { boot, change, clearProblem, removeExample, unsay, useApp } from './state.ts';

const NAV = [['today', 'Today'], ['plan', 'Plan'], ['body', 'Body'], ['exercises', 'Exercises']] as const;
const TITLES: Record<string, string> = { today: 'Today', plan: 'Plan', body: 'Body', exercises: 'Exercises', settings: 'Settings', setup: 'Setup', change: 'Change today', finish: 'Workout done', rules: 'How the rules work', credits: 'Credits' };
/** Screens that work before there is a plan. */
const OPEN = new Set(['welcome', 'setup', 'exercises', 'settings', 'rules', 'credits']);

export function App() {
  const { loaded, space, snap, problem, said } = useApp();
  const route = useRoute();
  const [offline, setOffline] = useState<Offline | null>(null);
  const systemCalm = useSystemCalm();
  const calm = systemCalm || snap?.settings.motion === 'reduced';
  const [first = '', second] = route;
  const screen = !loaded ? 'loading' : snap ? (first && (first in TITLES || first === 'train' || first === 'welcome') ? first : 'today') : OPEN.has(first) ? first : 'welcome';

  useEffect(() => { void boot(); }, []);
  useEffect(() => { if (loaded) void startOffline((o) => setOffline(o)); }, [loaded]);
  useEffect(() => { document.documentElement.dataset.motion = calm ? 'calm' : 'full'; }, [calm]);
  useEffect(() => {
    scrollTo(0, 0);
    if (screen !== 'train') document.title = TITLES[screen] ? `${TITLES[screen]} · Flexplain` : 'Flexplain, the trainer that shows why';
  }, [screen, second]);

  const id = EXERCISES.some((e) => e.id === second) ? (second as ExerciseId) : null;
  const training = snap ? activeSession(snap) !== null : false;
  let view: ReactNode = null;
  if (screen === 'welcome') view = <Welcome own={snap !== null && space === 'mine'} />;
  else if (screen === 'setup') view = <Setup mine={space === 'mine' ? snap : null} />;
  else if (screen === 'exercises') view = id ? <ExerciseDetail key={id} id={id} snap={snap} /> : <Exercises />;
  else if (screen === 'settings') view = <Settings snap={snap} space={space} />;
  else if (screen === 'rules') view = <Rules />;
  else if (screen === 'credits') view = <Credits />;
  else if (snap && screen === 'today') view = <Today snap={snap} picked={second} />;
  else if (snap && screen === 'change') view = <Change snap={snap} />;
  else if (snap && screen === 'train') view = <Train snap={snap} />;
  else if (snap && screen === 'finish') view = <Finish snap={snap} id={second && decodeURIComponent(second)} example={space === 'example'} />;
  else if (snap && screen === 'plan') view = <Plan snap={snap} />;
  else if (snap && screen === 'body') view = <Body snap={snap} picked={second} />;

  const here = screen === 'change' || screen === 'finish' ? 'today' : screen;
  return (
    <div className="app" data-screen={id ? 'exercise' : screen}>
      <Hall body={snap?.profile.body ?? 'male'} calm={calm} />
      {screen !== 'train' && (
        <header className="top">
          <a className="brand" href={href(snap ? 'today' : 'welcome')}>Flexplain</a>
          {snap && screen !== 'welcome' && screen !== 'setup' && (
            <nav className="main-nav" aria-label="Main">{NAV.map(([to, text]) => <a key={to} href={href(to)} aria-current={here === to ? 'page' : undefined}>{text}</a>)}</nav>
          )}
          <div className="top-end">
            {space === 'example' && snap && screen !== 'welcome' && screen !== 'setup' && <p className="sample">Example data<button onClick={async () => { go((await removeExample()) ? 'today' : 'welcome'); }}>Remove</button></p>}
            {loaded && screen !== 'setup' && <a className="icon-btn" href={href('settings')} aria-label="Settings" aria-current={screen === 'settings' ? 'page' : undefined}><Icon name="gear" /></a>}
          </div>
        </header>
      )}
      {problem && (
        <div className="banner" role="alert">
          <p>{problem.text}</p>
          {problem.kind === 'damaged' && !snap ? <><a className="btn slim" href={href('settings')}>Bring back a backup</a>{screen !== 'setup' && <a className="btn slim" href={href('setup')}>Start again</a>}</>
            : snap ? <button className="btn slim" onClick={() => void change((s) => s)}>Try again</button> : <a className="btn slim" href={href('settings')}>Open settings</a>}
          <button className="icon-btn" onClick={clearProblem} aria-label="Close this message"><Icon name="close" /></button>
        </div>
      )}
      {offline && !training && screen !== 'train' && !problem && (
        <div className="banner quiet" role="status"><p>A new version of Flexplain is here.</p><button className="btn slim" onClick={() => offline.update()}>Update</button></div>
      )}
      {view}
      <div className="said" role="status" data-on={said ? '' : undefined}>
        {said && <><p>{said.text}</p>{said.undo && <button className="link" onClick={() => { said.undo?.(); unsay(); }}>Undo</button>}</>}
      </div>
    </div>
  );
}

/** Last net: a broken screen never hides the data. */
export class Net extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  override render() {
    return this.state.broken ? (
      <main className="broken">
        <h1>This screen stopped working.</h1>
        <p>Your workouts are still saved in this browser. Loading the app again usually helps.</p>
        <button className="btn go" onClick={() => { location.hash = ''; location.reload(); }}>Load again</button>
      </main>
    ) : this.props.children;
  }
}
