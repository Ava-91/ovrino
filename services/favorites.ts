import { readJsonFile, updateJsonFile } from './local-storage';
import { normalizeFavorites, type FavoriteState } from './storage-schemas';

export type { FavoriteState } from './storage-schemas';

const EMPTY_FAVORITES: FavoriteState = { voices: [], history: [] };
const validateFavorites = (value: unknown) => normalizeFavorites(value);

export async function readFavorites(): Promise<FavoriteState> {
  return readJsonFile('favorites', EMPTY_FAVORITES, validateFavorites);
}

export function setFavorite(kind: keyof FavoriteState, id: string, favorite: boolean): Promise<FavoriteState> {
  return updateJsonFile('favorites', EMPTY_FAVORITES, validateFavorites, (current) => {
    const values = new Set(current[kind]);
    if (favorite) values.add(id);
    else values.delete(id);
    return { ...current, [kind]: [...values] };
  });
}

export function clearHistoryFavorites(): Promise<FavoriteState> {
  return updateJsonFile('favorites', EMPTY_FAVORITES, validateFavorites, (current) => ({
    ...current,
    history: [],
  }));
}
