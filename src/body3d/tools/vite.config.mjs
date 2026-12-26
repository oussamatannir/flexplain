// Development page for the 3D movements, on its own port and cache: npx vite -c src/body3d/tools/vite.config.mjs
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
export default {
  root: at('.'), publicDir: at('../../../public'), cacheDir: join(tmpdir(), 'flexplain-body-preview'),
  server: { host: '127.0.0.1', port: 5181, strictPort: true, hmr: false, watch: null, fs: { allow: [at('../../..')] } },
};
