import type { SpeechRequest } from './types';

export const MAX_TEXT_LENGTH = 5000;
const MAX_VOICE_ID_LENGTH = 256;
const MAX_STYLE_LENGTH = 64;
const MIN_RATE = 0.25;
const MAX_RATE = 2;
const MIN_PITCH = 0.5;
const MAX_PITCH = 2;

export class SpeechValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SpeechValidationError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function boundedNumber(
  value: unknown,
  fallback: number,
  label: string,
  minimum: number,
  maximum: number,
): number {
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw new SpeechValidationError(`${label} must be a finite number between ${minimum} and ${maximum}.`);
  }
  return value;
}

export function validateSpeechRequest(input: unknown): SpeechRequest {
  if (!isRecord(input)) {
    throw new SpeechValidationError('Request body must be a JSON object.');
  }

  const text = typeof input.text === 'string' ? input.text.trim() : '';
  if (!text) {
    throw new SpeechValidationError('Text is required.');
  }
  if (text.length > MAX_TEXT_LENGTH) {
    throw new SpeechValidationError(`Text must be ${MAX_TEXT_LENGTH} characters or fewer.`);
  }

  const voiceId = typeof input.voiceId === 'string' ? input.voiceId.trim() : '';
  if (!voiceId) {
    throw new SpeechValidationError('voiceId is required.');
  }
  if (voiceId.length > MAX_VOICE_ID_LENGTH) {
    throw new SpeechValidationError(`voiceId must be ${MAX_VOICE_ID_LENGTH} characters or fewer.`);
  }

  const rawSettings = input.settings;
  if (rawSettings !== undefined && !isRecord(rawSettings)) {
    throw new SpeechValidationError('settings must be a JSON object.');
  }
  const settings = rawSettings ?? {};
  const rate = boundedNumber(settings.rate, 1, 'rate', MIN_RATE, MAX_RATE);
  const pitch = boundedNumber(settings.pitch, 1, 'pitch', MIN_PITCH, MAX_PITCH);

  let style: string | undefined;
  if (settings.style !== undefined) {
    if (typeof settings.style !== 'string' || settings.style.trim().length > MAX_STYLE_LENGTH) {
      throw new SpeechValidationError(`style must be a string of at most ${MAX_STYLE_LENGTH} characters.`);
    }
    style = settings.style.trim() || undefined;
  }

  return {
    text,
    voiceId,
    settings: { rate, pitch, ...(style ? { style } : {}) },
  };
}
