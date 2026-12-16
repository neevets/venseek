import type { ChatPayload } from '../shared/providers.ts'

// No-op in web mode — keys live in the server's .env, not in the browser
export function saveKey(_provider: string, _key: string): void {}

type ProviderMap = { deepseek: boolean; venice: boolean }

interface ApiError extends Error {
  status?: number
}

async function api(url: string, options: RequestInit): Promise<Response> {
  const response = await fetch(url, options)
  if (!response.ok) {
    const data = await response.json().catch(() => ({})) as { error?: string }
    throw Object.assign(new Error(data.error ?? 'The request could not be completed.'), { status: response.status }) as ApiError
  }
  return response
}

export async function getConfiguredProviders(signal?: AbortSignal): Promise<ProviderMap> {
  const response = await api('/api/providers', { signal })
  return response.json() as Promise<ProviderMap>
}

export async function getModels(provider: string, _key: string | undefined, signal?: AbortSignal): Promise<string[]> {
  const response = await api('/api/' + provider + '/models', { signal })
  return response.json() as Promise<string[]>
}

export async function* streamReply(provider: string, _key: string | undefined, payload: ChatPayload, signal?: AbortSignal): AsyncGenerator<string> {
  const response = await api('/api/' + provider + '/chat', {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  })
  let pending = ''
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  try {
    while (true) {
      const { done, value: chunk } = await reader.read()
      if (done) break
      pending += chunk
      const lines = pending.split('\n')
      pending = lines.pop()!
      for (const line of lines) {
        if (!line) continue
        const item = JSON.parse(line) as { error?: string; done?: boolean; delta?: string }
        if (item.error) throw new Error(item.error)
        if (item.done) return
        if (item.delta) yield item.delta
      }
    }
  } finally {
    reader.releaseLock()
  }
  throw new Error('The provider returned an incomplete response.')
}
