# How-to recipes

Commands start in the `flexplain` folder.

- [Install and run it](#install-and-run-it)
- [Run the finished site](#run-the-finished-site)
- [Run the unit tests](#run-the-unit-tests)
- [Run the browser tests](#run-the-browser-tests)
- [Move your training to another device](#move-your-training-to-another-device)
- [Link to an exercise](#link-to-an-exercise)
- [Change the text of an exercise](#change-the-text-of-an-exercise)
- [Change a movement](#change-a-movement)
- [Put it online](#put-it-online)
- [Fix common problems](#fix-common-problems)

## Install and run it

Needs [Node.js](https://nodejs.org) 24 or newer.

```sh
git clone https://github.com/oussamatannir/flexplain.git
cd flexplain
npm ci
npm run dev
```

Open http://127.0.0.1:5173/. The page updates by itself when you change a file. Press Ctrl + C to stop.

## Run the finished site

This is the version visitors get, with its security headers and offline support.

```sh
npm run build
npm start
```

Open http://127.0.0.1:4173/. To use another port:

```sh
npx vite preview --host 127.0.0.1 --port 9000
```

## Run the unit tests

```sh
npm test
```

They cover the training rules, storage and movements, and end with `164 passed`. To run one file:

```sh
npx vitest run src/engine/weights.test.ts
```

## Run the browser tests

The tests drive Microsoft Edge and Safari's engine through [Playwright](https://playwright.dev). Download Safari's engine once:

```sh
npx playwright install webkit
```

Then build and test. The tests start the site themselves, so stop `npm start` first.

```sh
npm run build
npm run e2e
```

They end with `15 passed`. To run one device, use `laptop`, `phone` or `iphone`:

```sh
npm run e2e -- --project=laptop
```

**Without Edge or a graphics card**, use Playwright's own Chromium. Download it once with `npx playwright install chromium`, then set `CI` before the tests:

| Terminal | Command |
| --- | --- |
| macOS or Linux | `export CI=1` |
| PowerShell | `$env:CI = '1'` |

**To test a site that is already online**, set `SITE` to its address, for example `$env:SITE = 'https://flexplain.vercel.app/'` in PowerShell or `export SITE=https://flexplain.vercel.app/` elsewhere.

## Move your training to another device

1. On the old device, open **Settings** (the gear) and press **Save a backup**.
2. Send the file `flexplain-backup-....json` to the new device.
3. There, open **Settings** and press **Restore a backup**.

The backup replaces the plan on the new device. Example data is not part of a backup.

## Link to an exercise

Add its name after `#/exercises/`:

```
https://flexplain.vercel.app/#/exercises/deadlift
```

The names are the file names in `src/content/movements/`, without `.json`.

## Change the text of an exercise

The steps and common mistakes are in `src/content/howto.ts`. A mistake has two parts with a colon between them: what goes wrong, then what to do instead. Save the file and look at the exercise with `npm run dev`.

## Change a movement

1. Edit its file in `src/content/movements/`, for example `squat.json`. Times are in seconds, places in metres and angles in degrees. `src/body3d/movement.ts` explains the rest.
2. Measure it. The check lists joint limits, balance and form, and ends with `all 1 passed`:

   ```sh
   node src/body3d/tools/check.mjs squat
   ```

3. Store the new poses. This takes about half a minute:

   ```sh
   node src/body3d/tools/bake.mjs
   ```

4. Draw the still pictures again. This needs Microsoft Edge and a graphics card. It redraws all of them, so keep the one you changed. `overview.jpg` shows them together, and you can delete it afterwards:

   ```sh
   node src/body3d/tools/stills.mjs public/stills overview.jpg
   ```

5. Run `npm test`. It fails if the stored poses do not match the movement files.

## Put it online

`npm run build` writes the whole site to `dist/`. Any static host can serve that folder, also from a subfolder. Offline use needs an `https` address.

On [Vercel](https://vercel.com/docs), import the repository. `vercel.json` already holds the build command and the security headers. On another host, copy the headers from that file into the host's own settings.

## Fix common problems

| Problem | What to do |
| --- | --- |
| `http://127.0.0.1:4173/ is already used` when the browser tests start | Stop the `npm start` that is still running |
| `Executable doesn't exist` | Run `npx playwright install webkit`, or `chromium` if you set `CI` |
| `Chromium distribution 'msedge' is not found` | Install Edge, or use `CI` as [described above](#run-the-browser-tests) |
| Still pictures instead of the moving body | The browser has no 3D graphics (WebGL). Turn on hardware acceleration in its settings, or try another browser. Training works either way |
| "This browser did not let Flexplain use its storage" | Private windows and strict settings often block it. Use a normal window |
| The body does not move | Turn off **Less motion** in Settings, and the reduced motion setting of your system |
| No sound when a rest ends | Check **Sound when a rest is over** in Settings and the volume of the device |
| An old version is still shown | Press **Update** when the app offers it. It does not ask during a workout |
