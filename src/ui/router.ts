// Hash routes: the app works from any folder and without a server that knows its pages.
import { useSyncExternalStore } from 'react';

const read = () => location.hash.replace(/^#\/?/, '');
const subscribe = (fn: () => void) => {
  addEventListener('hashchange', fn);
  return () => removeEventListener('hashchange', fn);
};
export const useRoute = () => useSyncExternalStore(subscribe, read).split('/');
/** Current path, without the hash sign. */
export const here = () => read();
export const href = (path: string) => `#/${path}`;
export function go(path: string, replace = false) {
  if (read() === path) return;
  if (replace) {
    history.replaceState(null, '', href(path));
    dispatchEvent(new HashChangeEvent('hashchange'));
  } else location.hash = href(path);
}
