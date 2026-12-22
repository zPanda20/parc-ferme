/**
 * The places in rooms this browser can go back to.
 *
 * Each tab remembers its own place (sessionStorage), so a reload returns to it and two tabs can
 * be two players. The whole list is in localStorage, so a new tab can offer to rejoin.
 */
export interface Place {
  code: string;
  token: string;
  name: string;
}

const TAB_KEY = 'parc-ferme.place';
const LIST_KEY = 'parc-ferme.places';
const KEEP = 8;

function read<T>(storage: Storage, key: string, empty: T): T {
  try {
    return (JSON.parse(storage.getItem(key) ?? 'null') as T | null) ?? empty;
  } catch {
    return empty;
  }
}

export const tabPlace = (): Place | null => read<Place | null>(sessionStorage, TAB_KEY, null);
export const savedPlaces = (): Place[] => read<Place[]>(localStorage, LIST_KEY, []);

const others = (token: string) => savedPlaces().filter((p) => p.token !== token);

export function savePlace(place: Place): void {
  sessionStorage.setItem(TAB_KEY, JSON.stringify(place));
  localStorage.setItem(LIST_KEY, JSON.stringify([place, ...others(place.token)].slice(0, KEEP)));
}

export function forgetPlace(token: string): void {
  if (tabPlace()?.token === token) sessionStorage.removeItem(TAB_KEY);
  localStorage.setItem(LIST_KEY, JSON.stringify(others(token)));
}
