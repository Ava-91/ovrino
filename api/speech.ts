import { HttpSpeechProvider } from '../server/providers/http-provider';
import { SpeechValidationError, validateSpeechRequest } from '../server/validation';
import type { SpeechResponse } from '../server/types';

const providerEndpoint = process.env.TTS_PROVIDER_ENDPOINT;
const providerApiKey = process.env.TTS_PROVIDER_API_KEY;

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return json(405, { error: 'Method not allowed.' }, { Allow: 'POST' });
  }

  if (!request.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return json(415, { error: 'Content-Type must be application/json.' });
  }

  if (!providerEndpoint || !providerApiKey) {
    return json(503, { error: 'Speech service is not configured.' });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'Request body must contain valid JSON.' });
  }

  try {
    const speechRequest = validateSpeechRequest(body);
    const provider = new HttpSpeechProvider(providerEndpoint, providerApiKey);
    const result: SpeechResponse = await provider.synthesize({
      ...speechRequest,
      settings: speechRequest.settings ?? {},
    });

    return json(200, result);
  } catch (error) {
    if (error instanceof SpeechValidationError) {
      return json(400, { error: error.message });
    }
    return json(502, { error: 'Speech provider could not complete the request.' });
  }
}
