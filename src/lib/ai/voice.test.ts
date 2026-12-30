import { describe, expect, it, vi } from 'vitest'
import {
  loadVoiceConfig,
  storeVoiceNote,
  synthesizeVoiceNote,
  textForSpeech,
} from './voice'

describe('loadVoiceConfig', () => {
  it('is off unless explicitly enabled', () => {
    expect(loadVoiceConfig({})).toBeNull()
    expect(
      loadVoiceConfig({ AI_VOICE_TTS_URL: 'http://x/tts', AI_VOICE_TTS_API_KEY: 'k' }),
    ).toBeNull()
  })

  it('needs both url and key', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(
      loadVoiceConfig({ AI_VOICE_REPLIES_ENABLED: 'true', AI_VOICE_TTS_URL: 'http://x/tts' }),
    ).toBeNull()
    warn.mockRestore()
  })

  it('returns the config when set up', () => {
    expect(
      loadVoiceConfig({
        AI_VOICE_REPLIES_ENABLED: 'true',
        AI_VOICE_TTS_URL: ' http://x/tts ',
        AI_VOICE_TTS_API_KEY: 'k',
      }),
    ).toEqual({ url: 'http://x/tts', apiKey: 'k' })
  })
})

describe('textForSpeech', () => {
  it('drops markdown that would be read aloud', () => {
    expect(textForSpeech('**Hi!** See [our site](https://a.b) or `code`\n\n# Done')).toBe(
      'Hi! See our site or code Done',
    )
  })
})

describe('synthesizeVoiceNote', () => {
  it('posts the text with the api key and returns the audio', async () => {
    const fetchImpl = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }))
    const audio = await synthesizeVoiceNote({ url: 'http://x/tts', apiKey: 'k' }, 'hello', fetchImpl as unknown as typeof fetch)
    expect(audio.byteLength).toBe(3)
    expect((fetchImpl.mock.calls[0] as unknown as [string])[0]).toBe('http://x/health')
    const [url, init] = fetchImpl.mock.calls[1] as unknown as [string, RequestInit]
    expect(url).toBe('http://x/tts')
    expect((init.headers as Record<string, string>)['x-api-key']).toBe('k')
    expect(JSON.parse(init.body as string)).toEqual({ text: 'hello' })
  })

  it('gives up early when the health check fails', async () => {
    const fetchImpl = vi.fn(async () => new Response('down', { status: 502 }))
    await expect(
      synthesizeVoiceNote({ url: 'http://x/tts', apiKey: 'k' }, 'hi', fetchImpl as unknown as typeof fetch),
    ).rejects.toThrow('health check')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('throws on a non-2xx answer', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 200 }))
      .mockResolvedValueOnce(new Response('no', { status: 401 }))
    await expect(
      synthesizeVoiceNote({ url: 'http://x/tts', apiKey: 'bad' }, 'hi', fetchImpl as unknown as typeof fetch),
    ).rejects.toThrow('401')
  })
})

describe('storeVoiceNote', () => {
  it('uploads to the account folder as audio/ogg and returns a proxy url', async () => {
    const upload = vi.fn(async () => ({ error: null }))
    const url = await storeVoiceNote({ from: () => ({ upload }) }, 'acc-1', Buffer.from([1]), 123)
    const [path, , opts] = upload.mock.calls[0] as unknown as [string, Buffer, { contentType: string }]
    expect(path).toBe('account-acc-1/ai-voice/123-ai-reply.ogg')
    expect(opts.contentType).toBe('audio/ogg')
    expect(url).toContain('chat-media')
    expect(url).toContain(path)
  })

  it('throws when storage refuses the upload', async () => {
    const upload = vi.fn(async () => ({ error: { message: 'mime not allowed' } }))
    await expect(storeVoiceNote({ from: () => ({ upload }) }, 'a', Buffer.from([1]))).rejects.toThrow(
      'mime not allowed',
    )
  })
})
