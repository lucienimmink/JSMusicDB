import { get, set } from 'idb-keyval';

export const SK = 'sk';

export const getSK = () => get(SK);

export const setSk = (sk: string) => set(SK, sk);
