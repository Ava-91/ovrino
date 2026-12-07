import { readJsonFile, writeJsonFile } from './local-storage';
import { normalizeSettings, type SpeechSettings } from './storage-schemas';

export type { SpeechSettings } from './storage-schemas';

const EMPTY_SETTINGS: Partial<SpeechSettings> = {};
const validateSettings = (value: unknown) => normalizeSettings(value);

export async function readSpeechSettings(): Promise<Partial<SpeechSettings>> {
  return readJsonFile('settings', EMPTY_SETTINGS, validateSettings);
}

export function saveSpeechSettings(settings: SpeechSettings): Promise<void> {
  return writeJsonFile('settings', settings);
}
