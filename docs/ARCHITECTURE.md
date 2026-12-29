# Architecture

The [README](../README.md#how-it-works) has the overview. This page covers the parts, the data that moves between them, and the reasons behind the main choices.

## The parts

| Folder in `src/` | Job |
| --- | --- |
| `contracts/` | The shared types, and what each part promises the others |
| `engine/` | The training rules, as pure functions: no clock, no storage, no screen |
| `store/` | Reads, checks, merges and saves the data in the browser's database |
| `body3d/` | The 3D body, its movements and equipment. It is loaded separately, because it brings three.js |
| `content/` | The 27 exercises, their instructions, movements and photos |
| `offline/` | The service worker that keeps the app working without a connection |
| `ui/` | The screens, in React |

Outside `src/`: `public/` holds the body, photos, still pictures and font. `tests/` plays the app in a browser. `tools/offline-plugin.ts` writes the list of files for offline use after each build. `vercel.json` holds the security headers of the live site.

The parts meet only through `contracts/`. The rules do not know that a screen exists, and the screens do not decide a weight.

## What happens when you log a set

```mermaid
flowchart TD
  U[You say: 12 reps, 2 or more left] --> C[state.ts takes a lock and reads the latest data]
  C --> R[The set is added to the open workout]
  R --> V{Shape checked with Zod}
  V -- wrong --> X[Not saved, earlier data stays]
  V -- right --> D[(Saved in one transaction)]
  D --> T[Other open tabs are told to read again]
  D --> N[Engine: rest, next set or next exercise]
  N --> S[Screen and 3D body]
```

Your training is one stored record, called a snapshot: answers, equipment, plan, workouts and settings. Weights for coming workouts are not stored, except when you change today's workout yourself. They are worked out from your past workouts each time you open the app.

## The training rules

| File in `src/engine/` | Question it answers |
| --- | --- |
| `plan.ts` | Which exercises, in which workout, for how many sets? |
| `schedule.ts` | On which day? Workouts are a queue, and days are worked out from what was done |
| `weighted.ts` | What is the next weight, and why? |
| `bodyweight.ts` | More reps, more sets or a harder version? |
| `gear.ts` | Which weights can be made with these dumbbells and plates? |
| `sets.ts` | What comes next inside one exercise, also while finding a first weight? |
| `rebuild.ts` | What stays when there is less time, other equipment or something sore? |
| `review.ts` | What did the training add up to? |
| `example.ts` | The made-up person, trained for eight weeks by the same rules |

**A reason is part of the result.** In `weighted.ts`, every step that moves the weight adds a title, a sentence and the difference it made. The sentence on the screen is therefore not written afterwards to fit the number: both come from the same step, and the differences add up to the total.

The page **How the rules work** in the app lists the rules and their source. The research behind them is the American College of Sports Medicine's [2026 position stand](https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/).

## The 3D body

A movement is a small text file in `src/content/movements/`: where the hips are, how the trunk bends, and where hands and feet are held at a few key moments.

```mermaid
flowchart TD
  J[Movement file with key moments] --> M[movement.ts finds every joint angle]
  M --> K[check.mjs measures joints, balance and form]
  M --> B[bake.mjs stores the poses]
  B --> P[(poses.bin, 250 KB for 27 movements)]
  P --> A[The app plays them on the body]
```

The hard part, placing hands and feet and keeping every joint within its limit, is done ahead of time. The app only plays stored poses, so the browser has little to work out. `check.mjs` measures each movement on the body's surface, for example that the bar of a deadlift stays over the middle of the foot. A unit test fails when the stored poses no longer match the movement files.

If the browser cannot draw 3D, the app shows still pictures of the same body. Everything else keeps working.

## Where data lives

| Data | Place |
| --- | --- |
| Your training and the example person | IndexedDB, in two separate records |
| Your place inside the current set | `localStorage`, only to carry on after a reload |
| The app's own files | The browser's cache, for offline use |
| Backups | A `.json` file you save yourself |

**Two tabs.** Changes are made under a lock on the latest data. If two tabs still differ, `merge.ts` compares both with what each last knew, so no set is lost.

**Backups are not trusted.** A file is checked against the exact expected shape in `schema.ts`, with limits on every number, text and list, and at most 25 MB. Anything unknown is refused, and a refused file changes nothing.

## Security

- The live site sends a strict content security policy: scripts, styles and connections only from the site itself, and no inline code. `npm start` sends the same headers, so the browser tests run under the real rules.
- React writes all text safely. The code contains no raw HTML.
- There are no accounts, cookies or requests to other sites. A test fails if the page contacts one.

## Why it is built this way

**Rules, not an AI model.** A weight you cannot check is a weight you have to believe. Plain rules give the same answer every time, work offline and can be tested.

**No server.** Training data is personal. Keeping it in the browser means there is nothing to sign up for and nothing to leak. The price is that devices do not sync, which is why backups exist.

**Checked with random people.** `rules.property.test.ts` invents people, equipment and effort, trains them for 30 weeks and checks what must hold for everyone: reasons add up, weights can be made, and a shorter workout is never longer than asked. This finds cases that nobody would think of writing down.

**Hash addresses.** Screens have addresses such as `#/exercises/deadlift`. Back, reload and links work from any folder on any static host.

**Updates wait for you.** A new version is downloaded in the background and offered with a button, but never during a workout.
