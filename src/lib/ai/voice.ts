import { buildMediaPath } from '@/lib/storage/upload-media'
import { mediaProxyUrl } from '@/lib/storage/media-ref'

/**
 * AI voice replies.
 *
 * When `AI_VOICE_REPLIES_ENABLED=true`, the auto-reply bot sends its
 * answer as a WhatsApp voice note instead of a text message. The text
 * Claude wrote is turned into speech by Guardify's own voice server
 * (Kokoro TTS, voice `af_heart`) running on the Windows VPS, which
 * returns an OGG/Opus file. WhatsApp renders OGG/Opus audio as a real
 * voice note (waveform), not a file attachment.
 *
 * Env:
 *   AI_VOICE_REPLIES_ENABLED  "true" to turn voice replies on
 *   AI_VOICE_TTS_URL          e.g. http://171.22.174.191:8765/tts
 *   AI_VOICE_TTS_API_KEY      the key from C:\guardify-voice\API_KEY.txt
 *
 * If anything here fails, the caller falls back to the normal text reply,
 * so a voice-server outage never leaves a customer without an answer.
 */

/** Bucket the composer and the inbound mirror already use (allows audio/ogg). */
export const VOICE_BUCKET = 'chat-media' as const
export const VOICE_FOLDER = 'ai-voice'
/** The voice server caps text at 3000 chars; longer replies go out as text. */
export const VOICE_MAX_CHARS = 3000
/** Quick reachability check, so an unreachable server falls back to text fast. */
const HEALTH_TIMEOUT_MS = 4_000
/** Speech takes roughly as long as the reply is to say on the VPS CPU. */
const TTS_TIMEOUT_MS = 60_000

export interface VoiceConfig {
  url: string
  apiKey: string
}

/** Voice config from env, or null when voice replies are off or not set up. */
export function loadVoiceConfig(
  env: Record<string, string | undefined> = process.env,
): VoiceConfig | null {
  if (env.AI_VOICE_REPLIES_ENABLED !== 'true') return null
  const url = env.AI_VOICE_TTS_URL?.trim()
  const apiKey = env.AI_VOICE_TTS_API_KEY?.trim()
  if (!url || !apiKey) {
    console.warn(
      '[ai voice] AI_VOICE_REPLIES_ENABLED is true but AI_VOICE_TTS_URL or AI_VOICE_TTS_API_KEY is missing — sending text.',
    )
    return null
  }
  return { url, apiKey }
}

/**
 * Strip markdown the TTS would read aloud literally (asterisks, hashes,
 * backticks, bare links) so the voice note sounds natural.
 */
export function textForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1')
    .replace(/[*_#>~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Ask the voice server to speak `text`; returns the OGG/Opus bytes. */
export async function synthesizeVoiceNote(
  config: VoiceConfig,
  text: string,
  fetchImpl: typeof fetch = fetch,
): Promise<Buffer> {
  // A server that is down or blocked answers nothing: find out in a few
  // seconds instead of making the customer wait for the full timeout.
  const health = await fetchImpl(new URL('health', config.url).toString(), {
    signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
  })
  if (!health.ok) throw new Error(`voice server health check answered ${health.status}`)

  const res = await fetchImpl(config.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': config.apiKey },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(TTS_TIMEOUT_MS),
  })
  if (!res.ok) {
    throw new Error(`voice server answered ${res.status}`)
  }
  const buffer = Buffer.from(await res.arrayBuffer())
  if (buffer.byteLength === 0) throw new Error('voice server returned no audio')
  return buffer
}

/** Narrow service-role Storage surface, so tests can fake it. */
export interface VoiceStorage {
  from(bucket: string): {
    upload(
      path: string,
      body: Buffer,
      options: { contentType: string; cacheControl: string; upsert: boolean },
    ): Promise<{ error: { message: string } | null }>
  }
}

/** Store the voice note in the account's chat-media folder; returns its proxy URL. */
export async function storeVoiceNote(
  storage: VoiceStorage,
  accountId: string,
  audio: Buffer,
  now: number = Date.now(),
): Promise<string> {
  const path = buildMediaPath(accountId, 'ai-reply.ogg', now, VOICE_FOLDER)
  const { error } = await storage.from(VOICE_BUCKET).upload(path, audio, {
    contentType: 'audio/ogg',
    cacheControl: '3600',
    upsert: false,
  })
  if (error) throw new Error(`voice note upload failed: ${error.message}`)
  return mediaProxyUrl(VOICE_BUCKET, path)
}
