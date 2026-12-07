export type SpeechHistoryItem = {
  id: string;
  text: string;
  voiceId: string;
  voiceName: string;
  createdAt: string;
  rate: number;
  pitch: number;
};

export type FavoriteState = { voices: string[]; history: string[] };
export type SpeechSettings = { voiceId: string; rate: number; pitch: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isHistoryItem(value: unknown): value is SpeechHistoryItem {
  if (!isRecord(value)) return false;
  return typeof value.id === 'string' && value.id.length > 0
    && typeof value.text === 'string' && value.text.length > 0 && value.text.length <= 5000
    && typeof value.voiceId === 'string' && value.voiceId.length > 0
    && typeof value.voiceName === 'string' && value.voiceName.length > 0
    && typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt))
    && validNumber(value.rate, 0.25, 2)
    && validNumber(value.pitch, 0.5, 2);
}

export function normalizeHistory(value: unknown): SpeechHistoryItem[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  const items = value.filter(isHistoryItem).filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
  return items.slice(0, 50);
}

export function normalizeFavorites(value: unknown): FavoriteState | null {
  if (!isRecord(value)) return null;
  const voices = Array.isArray(value.voices) ? value.voices.filter((id): id is string => typeof id === 'string' && id.length > 0) : [];
  const history = Array.isArray(value.history) ? value.history.filter((id): id is string => typeof id === 'string' && id.length > 0) : [];
  return { voices: [...new Set(voices)], history: [...new Set(history)] };
}

export function normalizeSettings(value: unknown): Partial<SpeechSettings> | null {
  if (!isRecord(value)) return null;
  return {
    ...(typeof value.voiceId === 'string' && value.voiceId.length > 0 ? { voiceId: value.voiceId } : {}),
    ...(validNumber(value.rate, 0.25, 2) ? { rate: value.rate } : {}),
    ...(validNumber(value.pitch, 0.5, 2) ? { pitch: value.pitch } : {}),
  };
}
