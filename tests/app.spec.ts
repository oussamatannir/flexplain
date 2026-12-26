import { expect, test as base, type Page } from '@playwright/test';

/** Pictures are saved a few seconds after the first visit, so they may be missing if the network goes before that. Nothing else may be. */
let offlineEarly = false;

/** Every test fails if the page reports an error or asks another site for anything. */
const test = base.extend<{ watched: string[] }>({
  watched: [async ({ context, page, baseURL }, use) => {
    offlineEarly = false;
    const problems: string[] = [];
    context.on('request', (r) => { if (/^https?:|^wss?:/.test(r.url()) && !r.url().startsWith(baseURL!)) problems.push(`outside request: ${r.url()}`); });
    page.on('pageerror', (e) => problems.push(String(e)));
    page.on('console', (m) => { const said = `${m.text()} ${m.location().url}`; if (m.type() === 'error' && !(offlineEarly && /\/(photos|stills)\/[\w-]+\.webp/.test(said))) problems.push(said); });
    await use(problems);
    expect(problems).toEqual([]);
  }, { auto: true }],
});

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first().click();
const pick = (page: Page, text: string) => page.locator('label').filter({ has: page.getByText(text, { exact: true }) }).first().click();

async function setUp(page: Page) {
  await page.goto('/');
  await press(page, 'Build my plan');
  await pick(page, 'Build muscle');
  await press(page, 'Next');
  await pick(page, '3 days');
  await press(page, 'Next');
  await pick(page, 'Kilograms');
  await page.getByRole('switch', { name: 'Dumbbells' }).click();
  await press(page, 'Next');
  await pick(page, 'Some months');
  await press(page, 'Show my workout');
  await expect(page.locator('.lift').first()).toBeVisible();
}

async function train(page: Page, reloadAfter = -1) {
  await press(page, 'Start workout');
  const screen = page.locator('.train');
  await expect(screen).toBeVisible();
  let sets = 0;
  for (let step = 0; step < 150; step++) {
    const phase = await screen.getAttribute('data-phase');
    if (phase === 'over') break;
    if (phase === 'work') await screen.locator('.act .btn.go').first().click();
    else if (phase === 'hold') await press(page, 'Stop');
    else if (phase === 'rest') await press(page, 'Start next set');
    else if (phase === 'log') {
      const hold = page.getByRole('button', { name: 'Save hold' });
      if (await hold.count()) await hold.click(); else await page.getByRole('button', { name: '3 more', exact: true }).click();
      await expect(page.locator('.train:not([data-phase=log])')).toBeVisible();
      if (++sets === reloadAfter) { await page.reload(); await expect(screen).toBeVisible(); }
    }
  }
  await press(page, 'Finish workout');
  await expect(page.locator('.finish')).toBeVisible();
  return sets;
}

/** Whether every number on Today equals last time plus its reasons. */
async function sumsOnToday(page: Page) {
  const rows = await page.locator('.lift').count();
  let checked = 0;
  for (let i = 0; i < rows; i++) {
    if (await page.locator('.lift').nth(i).getAttribute('aria-expanded') !== 'true') await page.locator('.lift').nth(i).click();
    await expect(page.locator('.lift').nth(i)).toHaveAttribute('aria-expanded', 'true');
    const was = (await page.locator('.was').allInnerTexts())[0] ?? ''; // a new exercise has no last time
    const from = was.match(/: (-?[\d.]+) (kg|reps|s)$/);
    if (!from) continue;
    const deltas = await page.locator('.reasons .delta').allInnerTexts();
    const sum = deltas.reduce((n, t) => n + (Number(t.replace('−', '-').match(/[-+]?[\d.]+/)?.[0] ?? 0)), Number(from[1]));
    const end = Number((await page.locator('.reason-line .end, svg .end').first().textContent())!.match(/[\d.]+/)![0]);
    expect(sum).toBeCloseTo(end, 2);
    checked++;
  }
  return checked;
}

test('a first workout is saved through a reload, and the next one explains itself', async ({ page }) => {
  await page.addInitScript(() => {
    const Real = Date;
    const shift = () => Number(localStorage.getItem('test-shift') ?? 0);
    window.Date = class extends Real {
      constructor(...a: unknown[]) { if (a.length) super(...(a as [number])); else super(Real.now() + shift()); }
      static override now() { return Real.now() + shift(); }
    } as DateConstructor;
  });
  await setUp(page);
  const sets = await train(page, 2);
  expect(sets).toBeGreaterThan(8);
  await page.evaluate(() => localStorage.setItem('test-shift', String(3 * 864e5)));
  await page.goto('/');
  await expect(page.locator('.lift').first()).toBeVisible();
  expect(await sumsOnToday(page)).toBeGreaterThan(2);
});

test('works with the network off after the first visit', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).length), { timeout: 30_000 }).toBeGreaterThan(0);
  offlineEarly = true;
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.hall[data-live]')).toBeAttached({ timeout: 30_000 });
  await setUp(page);
  expect(await train(page)).toBeGreaterThan(8);
});

test('pictures also work with the network off, once they are saved', async ({ page, context }) => {
  await page.goto('/');
  const pictures = () => page.evaluate(async () => {
    const urls = (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat();
    return urls.filter((u) => /\/(photos|stills)\//.test(u)).length;
  });
  await expect.poll(pictures, { timeout: 40_000 }).toBeGreaterThanOrEqual(38); // 12 photos and 26 stills
  await context.setOffline(true);
  await page.goto('/#/exercises/deadlift');
  await page.reload();
  const photo = page.locator('img.photo');
  await photo.scrollIntoViewIfNeeded();
  await expect.poll(() => photo.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
});

test('the example person is labelled, adds up, and goes away in one press', async ({ page }) => {
  await page.goto('/');
  await press(page, 'Look around with example data');
  await expect(page.locator('.sample')).toContainText('Example data');
  expect(await sumsOnToday(page)).toBeGreaterThan(3);
  for (const screen of ['plan', 'body', 'exercises']) {
    await page.goto(`/#/${screen}`);
    await expect(page.locator('h1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await press(page, 'Remove');
  await expect(page.getByRole('button', { name: 'Build my plan' })).toBeVisible();
});

test('the site sends its security headers', async ({ request }) => {
  const headers = (await request.get('/')).headers();
  expect(headers['content-security-policy']).toContain("default-src 'none'");
  expect(headers['content-security-policy']).not.toContain('unsafe-inline');
  expect(headers['x-content-type-options']).toBe('nosniff');
});
