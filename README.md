# Flexplain

**The trainer that shows why.** A strength training web app for home or a basic gym. It plans your week, picks today's weights, and opens every number so you can check how it got there.

**Try it: [flexplain.vercel.app](https://flexplain.vercel.app)**. No account needed. Press "Look around with example data" for a quick look.

![Today: four of six exercises go up, with the reason for each one](docs/today.jpg)

## What it does

- **Explains every number.** "50 kg last time, both sets reached 12 reps, so 52.5 kg today." The reasons always add up to the weight on the screen.
- **Shows the movement.** A 3D body performs 26 of the 27 exercises, with the working muscles coloured. You can turn it around.
- **Plans around your life.** Choose your goal, days, minutes and equipment. It only suggests weights you own. Short on time, missing equipment or something sore? It rebuilds today's workout and says what changed.
- **Finds your starting weights.** No testing day: the first workout works them out.
- **Runs the workout.** Large numbers, a rest timer, plates to load on each side, and it survives a reload in the middle of a set.
- **Shows what you trained.** Slide back through your recent weeks on the body.
- **Works offline** after the first visit, and can be added to the home screen.

| Plan | Body | Exercise |
|---|---|---|
| ![Calendar with weekly sets per muscle](docs/plan.jpg) | ![Recently trained muscles on the body](docs/body.jpg) | ![Back squat with steps and common mistakes](docs/exercises.jpg) |

<p><img src="docs/phone-today.jpg" width="240" alt="Today screen on a phone"> <img src="docs/phone-body.jpg" width="240" alt="Body screen on a phone"></p>

## Your data stays with you

There is no server, no account, no tracking and no outside request. Everything is stored in your own browser. The other side of that: clearing the browser's data deletes your training, so the app can save a backup file.

## Run it

You need [Node.js](https://nodejs.org) 24 or newer.

```sh
npm ci
npm run dev        # development, http://127.0.0.1:5173
```

```sh
npm run build
npm start          # the finished site with its security headers, http://127.0.0.1:4173
```

Press "Look around with example data" to see eight weeks of training without typing anything.

## Tests

```sh
npm test                                        # training rules, storage and movements
npx playwright install webkit                   # once, for the iPhone run
npm run build && npm run e2e                    # whole workouts in a browser
SITE=https://flexplain.vercel.app/ npm run e2e  # the same, on the published site
```

The browser tests use Microsoft Edge for the laptop and phone sizes, and Safari's engine for the iPhone size. They do a first workout with a reload in the middle, come back three days later, train with the network off, and fail if the page contacts any other site. The training rules are also checked against randomly generated training histories.

## How it works

| Part | What it does |
|---|---|
| `src/engine` | The training rules. Plain functions, no AI model: the same history always gives the same answer |
| `src/store` | Saves to the browser (IndexedDB), checks backups before importing them |
| `src/body3d` | The 3D body. Movements are worked out ahead of time and stored in one small file |
| `src/ui` | The screens |
| `src/offline` | Keeps the app working without a connection |
| `src/content` | Exercises, instructions, photos |

Built with React, TypeScript, three.js, Dexie and Zod.

The rules start from the American College of Sports Medicine's 2026 position stand on resistance training ([PMC12965823](https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/)). Where the research gives no exact number, the choice is mine, and the "How the rules work" page in the app says which is which.

## Limits

- General fitness information, not medical advice. No coach or physiotherapist has reviewed the movements.
- The slow lowering chin-up shows the normal chin-up movement. There is one body model, a male one.
- Tested in desktop browsers, including at phone sizes, but not yet on real phones or with a screen reader.
- Data does not sync between devices. Use a backup file to move it.

## Credits

Made by [Oussama Tannir](https://github.com/oussamatannir). The code is under the [MIT licence](LICENSE).

- **3D body:** human-muscle-rig © 2026 Robin Neubauer, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), adapted from BodyParts3D, © The Database Center for Life Science, CC Attribution 4.0 International. Changes are listed in [NOTICE.txt](public/body/NOTICE.txt).
- **Photos:** Wikimedia Commons. Every author and licence is on the Credits page of the app and in [photos.ts](src/content/photos.ts).
- **Font:** Archivo by Omnibus-Type, [SIL Open Font License 1.1](public/fonts/OFL.txt).
