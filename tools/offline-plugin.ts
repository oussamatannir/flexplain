import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';

const filesIn = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? filesIn(path) : [path];
});

/** After the build: writes `sw.js` with the exact list of files and a version made from their contents. */
export function offline(): Plugin {
  let out = 'dist';
  return {
    name: 'flexplain-offline', apply: 'build',
    configResolved(config) { out = config.build.outDir; },
    closeBundle() {
      const files = filesIn(out).map((path) => ({ path, url: relative(out, path).replaceAll('\\', '/') }))
        .filter(({ url }) => url !== 'sw.js' && !/\.(md|txt|map)$/.test(url)).sort((a, b) => (a.url < b.url ? -1 : 1));
      const version = createHash('sha256');
      for (const { path, url } of files) version.update(url).update(readFileSync(path));
      const later = (url: string) => /^(photos|stills)\//.test(url) || url.includes('female');
      const core = ['./', ...files.map((f) => f.url).filter((u) => u !== 'index.html' && !later(u))];
      const worker = readFileSync('src/offline/worker.js', 'utf8').replace('__VERSION__', version.digest('hex').slice(0, 12))
        .replace('__CORE__', JSON.stringify(core)).replace('__REST__', JSON.stringify(files.map((f) => f.url).filter(later)));
      writeFileSync(join(out, 'sw.js'), worker);
    },
  };
}
