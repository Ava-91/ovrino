import { readJsonFile, updateJsonFile, writeJsonFile } from './local-storage';
import { normalizeHistory, type SpeechHistoryItem } from './storage-schemas';

export type { SpeechHistoryItem } from './storage-schemas';

const EMPTY_HISTORY: SpeechHistoryItem[] = [];
const validateHistory = (value: unknown) => normalizeHistory(value);

export async function readHistory(): Promise<SpeechHistoryItem[]> {
  return readJsonFile('history', EMPTY_HISTORY, validateHistory);
}

export function saveHistoryItem(item: SpeechHistoryItem): Promise<SpeechHistoryItem[]> {
  return updateJsonFile('history', EMPTY_HISTORY, validateHistory, (current) => [
    item,
    ...current.filter((entry) => entry.id !== item.id),
  ].slice(0, 50));
}

export function deleteHistoryItem(id: string): Promise<SpeechHistoryItem[]> {
  return updateJsonFile('history', EMPTY_HISTORY, validateHistory, (current) =>
    current.filter((entry) => entry.id !== id));
}

export async function clearHistory(): Promise<void> {
  await writeJsonFile('history', EMPTY_HISTORY);
}
