import { describe, expect, it } from 'vitest';
import { MAX_TEXT_LENGTH, SpeechValidationError, validateSpeechRequest } from './validation';

describe('validateSpeechRequest', () => {
  it('normalizes valid text and applies safe defaults', () => {
    expect(validateSpeechRequest({ text: '  Hello.  ', voiceId: ' en-US ' })).toEqual({
      text: 'Hello.',
      voiceId: 'en-US',
      settings: { rate: 1, pitch: 1 },
    });
  });

  it('accepts supported speech settings and trims style', () => {
    expect(validateSpeechRequest({
      text: 'Hello.',
      voiceId: 'voice-1',
      settings: { rate: 0.75, pitch: 1.25, style: '  calm  ' },
    }).settings).toEqual({ rate: 0.75, pitch: 1.25, style: 'calm' });
  });

  it.each([null, [], 'hello', 42])('rejects non-object request bodies: %s', (input) => {
    expect(() => validateSpeechRequest(input)).toThrow(SpeechValidationError);
  });

  it('rejects empty text and text over the limit', () => {
    expect(() => validateSpeechRequest({ text: '  ', voiceId: 'voice-1' })).toThrow('Text is required');
    expect(() => validateSpeechRequest({ text: 'x'.repeat(MAX_TEXT_LENGTH + 1), voiceId: 'voice-1' })).toThrow('5000');
  });

  it('rejects missing or oversized voice identifiers', () => {
    expect(() => validateSpeechRequest({ text: 'Hello.' })).toThrow('voiceId is required');
    expect(() => validateSpeechRequest({ text: 'Hello.', voiceId: 'v'.repeat(257) })).toThrow('256');
  });

  it.each([
    { rate: 0.2 },
    { rate: 2.1 },
    { rate: Number.NaN },
    { pitch: 0.4 },
    { pitch: 2.1 },
    { pitch: Number.POSITIVE_INFINITY },
  ])('rejects out-of-range or non-finite settings: %o', (settings) => {
    expect(() => validateSpeechRequest({ text: 'Hello.', voiceId: 'voice-1', settings })).toThrow(SpeechValidationError);
  });

  it('rejects settings arrays and invalid styles', () => {
    expect(() => validateSpeechRequest({ text: 'Hello.', voiceId: 'voice-1', settings: [] })).toThrow('settings');
    expect(() => validateSpeechRequest({ text: 'Hello.', voiceId: 'voice-1', settings: { style: 12 } })).toThrow('style');
    expect(() => validateSpeechRequest({ text: 'Hello.', voiceId: 'voice-1', settings: { style: 'x'.repeat(65) } })).toThrow('64');
  });
});
