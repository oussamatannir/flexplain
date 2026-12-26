import type { Store } from '../contracts/store.ts';
import { createStore } from './create.ts';

export const store: Store = createStore();
