# Flexplain

A strength training web app that plans your week, picks today's weights, and shows the reason behind every number.

**Try it: https://flexplain.vercel.app/** No account needed. Press **Look around with example data** for a quick tour.

![Opening the reason for a bench press weight and for one more lunge, shortening today's workout to 30 minutes, then logging the first set of squats](docs/images/play.gif)

**First visit?** Read the [guide](docs/GUIDE.md). **Want to run it?** See [quick start](#quick-start) or the [how-to recipes](docs/HOW-TO.md). **Curious about the code?** See the [architecture](docs/ARCHITECTURE.md).

Many training apps hand you a number. This one opens it: "50 kg last time, both sets reached 12 reps with 2 or more left, so 52.5 kg today." The reasons always add up to the weight on the screen.

## Features

- **Every number explained**, with last time's result, each reason and what it added or took away.
- **A 3D body that shows the movement.** It performs 26 of the 27 exercises with the working muscles coloured, and you can turn it around.
- **A plan around your life.** Choose your goal, days, minutes and equipment. It only suggests weights you own.
- **A different day, a different workout.** Short on time, other equipment or something sore? It rebuilds today and says what changed.
- **Starting weights without a testing day.** The first workout finds them with you.
- **A calm workout screen** with large numbers, a rest timer and the plates for each side of the bar. A reload in the middle of a workout loses nothing.
- **A look back.** Slide through your recent weeks and see on the body what you trained.
- **Private and offline.** No account, no tracking, no requests to other sites. After the first visit it works without a connection.

## Screenshots

| Today, with the reason for each weight | What changed today? |
| --- | --- |
| ![Six exercises with their weights, and a panel showing why the back squat goes from 50 to 52.5 kg](docs/images/today.jpg) | ![The planned workout beside a 20 minute version, with lines joining the exercises that stay](docs/images/change.jpg) |
| **During a set** | **After the workout** |
| ![A large 52.5 kg, 8 to 12 reps, the plates for each side and the body squatting](docs/images/train.jpg) | ![Fifteen sets done, the weights for next time and a picture to save](docs/images/finish.jpg) |
| **The plan** | **What you trained** |
| ![A calendar of workouts, a chart of sets per week and the weekly sets for each muscle](docs/images/plan.jpg) | ![The body with recently trained muscles coloured, above a slider that goes back 56 days](docs/images/body.jpg) |

![Four phone screens: today's workout, a set of squats, the trained muscles and the back squat instructions](docs/images/phone.jpg)

## Quick start

You need [Node.js](https://nodejs.org) 24 or newer.

```sh
git clone https://github.com/oussamatannir/flexplain.git
cd flexplain
npm ci
npm run dev
```

Then open http://127.0.0.1:5173/ and press **Look around with example data** to see eight weeks of training without typing anything. Press Ctrl + C in the terminal to stop.

## How it works

Everything runs in the browser. There is no server and no AI model: the training rules are plain functions, so the same history always gives the same answer.

```mermaid
flowchart TD
  A[Your answers: goal, time, equipment] --> E
  H[(Workouts saved in this browser)] --> E[Training rules]
  E --> P[Today's weights, each with its reasons]
  P --> S[Screens and 3D body]
  S -- every finished set --> H
```

| Folder | What it does |
| --- | --- |
| `src/engine` | The training rules: planning, the next weight, missed days, shorter workouts |
| `src/store` | Saves to the browser's database and checks backups before importing them |
| `src/body3d` | The 3D body and its movements |
| `src/ui` | The screens |
| `src/offline` | Keeps the app working without a connection |
| `src/content` | Exercises, instructions, movements and photos |
| `tests` | Whole workouts played in a real browser |

Built with [React](https://react.dev), [TypeScript](https://www.typescriptlang.org), [three.js](https://threejs.org/docs/), [Dexie](https://dexie.org) and [Zod](https://zod.dev). [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) covers the parts and the reasons behind the main choices.

The rules start from the American College of Sports Medicine's [2026 position stand on resistance training](https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/). It does not give a number for everything. The page **How the rules work** in the app marks each rule as research or as a choice made for this app.

## Tests

```sh
npm test                      # training rules, storage and movements

npx playwright install webkit # once
npm run build
npm run e2e                   # whole workouts in a browser
```

The first command also trains randomly generated people for 30 weeks and checks that the reasons add up and every weight can be made with what they own. The browser tests finish a first workout with a reload in the middle, come back three days later, train with the network off, and fail if the page contacts another site. They run at laptop and phone size in Microsoft Edge, and at iPhone size in Safari's engine. [GitHub Actions](.github/workflows/tests.yml) runs everything on every push.

## Limits

- This is general fitness information, not medical advice. No coach or physiotherapist has reviewed the movements.
- There is one body model, a male one. The slow lowering chin-up shows the normal chin-up movement.
- It has been tested in desktop browsers, including at phone sizes, but not yet on real phones or with a screen reader.
- Data stays in one browser. Clearing the browser's data deletes it, so save a backup file now and then.
- The app is in English only.

## Credits

Made by [Oussama Tannir](https://github.com/oussamatannir).

## More

- [Guide](docs/GUIDE.md): from the first visit to the second workout, with pictures
- [How-to recipes](docs/HOW-TO.md): install, run, test, back up, change a movement, fix common problems
- [Architecture](docs/ARCHITECTURE.md): the parts, the data between them, and why
- [Notices](NOTICES.md): sources and licences of the 3D body, the photos and the font
- [Security](SECURITY.md): how to report a problem privately
- [MIT licence](LICENSE): free to use, change and share
