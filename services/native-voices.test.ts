import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-speech', () => ({
  getAvailableVoicesAsync: vi.fn(),
}));

import { buildVoiceOptions, chooseNativeVoice, languageMatches, normalizeLanguage } from './native-voices';

describe('native voice matching', () => {
  it('prefers an exact installed identifier', () => {
    const voices = [{ identifier: 'en-us-1', name: 'US', language: 'en-US', quality: 'Default' }, { identifier: 'en-gb-1', name: 'GB', language: 'en-GB', quality: 'Enhanced' }];
    expect(chooseNativeVoice(voices, 'en-US', 'en-us-1')?.identifier).toBe('en-us-1');
  });
  it('prefers Enhanced within the requested language', () => {
    const voices = [{ identifier: 'en-us-1', name: 'US', language: 'en-US', quality: 'Default' }, { identifier: 'en-us-2', name: 'US Enhanced', language: 'en-US', quality: 'Enhanced' }];
    expect(chooseNativeVoice(voices, 'en-US')?.identifier).toBe('en-us-2');
  });
  it('does not match unrelated languages', () => {
    const voices = [{ identifier: 'fa-1', name: 'Persian', language: 'fa-IR' }];
    expect(chooseNativeVoice(voices, 'en-US')).toBeUndefined();
  });
});

describe('voice language helpers', () => {
  it('normalizes underscores and casing in locale identifiers', () => {
    expect(normalizeLanguage(' EN_us ')).toBe('en-us');
  });

  it('matches a base language and its regional variants', () => {
    expect(languageMatches('en-US', 'en')).toBe(true);
    expect(languageMatches('en', 'en-GB')).toBe(true);
    expect(languageMatches('fa-IR', 'en')).toBe(false);
  });

  it('falls back to the first matching voice when no enhanced voice exists', () => {
    const voices = [
      { identifier: 'en-us-1', name: 'First', language: 'en-US', quality: 'Default' },
      { identifier: 'en-gb-1', name: 'Second', language: 'en-GB', quality: 'Default' },
    ];
    expect(chooseNativeVoice(voices, 'en')?.identifier).toBe('en-us-1');
  });

  it('returns no voice for an empty installed voice list', () => {
    expect(chooseNativeVoice([], 'en-US')).toBeUndefined();
  });

  it('maps installed voice metadata into app voice options', () => {
    const options = buildVoiceOptions([
      { identifier: 'fa-1', name: 'Persian', language: 'fa-IR', quality: 'Enhanced', requiresNetwork: false },
      { identifier: 'en-1', name: 'English', language: 'en-US', requiresNetwork: true },
    ]);
    expect(options).toHaveLength(2);
    expect(options[0]).toMatchObject({ id: 'fa-1', nativeLanguage: 'fa-IR', requiresNetwork: false, available: true });
    expect(options[1]).toMatchObject({ id: 'en-1', requiresNetwork: true, available: true });
  });
});
