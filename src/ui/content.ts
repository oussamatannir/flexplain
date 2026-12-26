export { HOWTO } from '../content/howto.ts';
export { PHOTOS, WELCOME_PHOTO, type Photo } from '../content/photos.ts';
/** Turns a path in `public` into one that works from any folder. */
export const asset = (path: string) => import.meta.env.BASE_URL + path.replace(/^\//, '');
