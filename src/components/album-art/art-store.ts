import { createStore } from 'idb-keyval';

/** The art URLs found, shared by every album-art: one database connection. */
export const artStore = createStore('album-art-db', 'album-art-store');
