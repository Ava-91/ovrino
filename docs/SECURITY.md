# Security and deployment notes

## Default product architecture

Ovrino's shipped MVP uses device-native text-to-speech and local device storage. It does not need the optional server route, a user account, a cloud speech provider, or a network credential.

## Optional `POST /api/speech` route

The route is a server-to-server integration point, not a mobile-client API. It requires all three server-side environment variables:

- `TTS_PROVIDER_ENDPOINT`: trusted HTTPS provider endpoint.
- `TTS_PROVIDER_API_KEY`: provider credential; never expose it to the app.
- `TTS_API_ACCESS_TOKEN`: high-entropy bearer token used by a trusted server-side caller.

Never put `TTS_API_ACCESS_TOKEN` or `TTS_PROVIDER_API_KEY` in app configuration, a mobile bundle, source control, or client requests. If the application later needs user-facing cloud speech, add real user authentication and authorization rather than shipping a shared service token.

The route rejects non-JSON requests, bodies over 16 KiB, invalid speech payloads, and requests without the configured bearer token. Provider error details are not returned to callers.

## Rate limiting limitation

The existing usage guard is an in-memory policy helper. It is not connected to the HTTP route and is not a durable multi-instance rate limiter. No Redis, database, or platform rate-limit service is configured in this repository.

Therefore, do not expose the optional route to the public internet until a durable, shared per-user or per-client rate limiter is provided by the deployment environment. A process-local counter is not an adequate substitute on serverless or horizontally scaled infrastructure.

## Data handling

History, favorites, and speech settings are stored locally. Storage writes use a temporary file and a last-known-good backup; invalid primary JSON is quarantined rather than silently overwritten. Users should still treat device storage as user data and maintain device backups where appropriate.
