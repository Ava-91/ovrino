import { describe, expect, it } from 'vitest';
import { normalizeFavorites, normalizeHistory, normalizeSettings } from './storage-schemas';

describe('local persistence schemas', () => {
  it('rejects malformed top-level values so recovery can use a backup', () => {
    expect(normalizeHistory({ items: [] })).toBeNull();
    expect(normalizeFavorites(null)).toBeNull();
    expect(normalizeSettings([])).toBeNull();
  });

  it('keeps valid history entries and drops malformed or duplicate records', () => {
    const valid = {
      id: 'history-1',
      text: 'Hello world',
      voiceId: 'voice-1',
      voiceName: 'English voice',
      createdAt: '2026-12-07T10:00:00.000Z',
      rate: 1,
      pitch: 1,
    };
    expect(normalizeHistory([valid, { ...valid, id: '' }, valid])).toEqual([valid]);
  });

  it('caps recovered history at the application retention limit', () => {
    const items = Array.from({ length: 55 }, (_, index) => ({
      id: `history-${index}`,
      text: 'Hello',
      voiceId: 'voice-1',
      voiceName: 'English voice',
      createdAt: '2026-12-07T10:00:00.000Z',
      rate: 1,
      pitch: 1,
    }));
    expect(normalizeHistory(items)).toHaveLength(50);
  });

  it('deduplicates favorites and removes non-string identifiers', () => {
    expect(normalizeFavorites({ voices: ['a', 'a', 2], history: ['b', null, 'b'] })).toEqual({
      voices: ['a'],
      history: ['b'],
    });
  });

  it('rejects non-finite and out-of-range saved speech settings', () => {
    expect(normalizeSettings({ rate: Number.NaN, pitch: 3, voiceId: 'voice-1' })).toEqual({ voiceId: 'voice-1' });
    expect(normalizeSettings({ rate: 1.25, pitch: 0.8 })).toEqual({ rate: 1.25, pitch: 0.8 });
  });
});
