import type { ChatPayload } from '../shared/providers.ts'

type ProviderMap = { deepseek: boolean; venice: boolean }

interface ApiError extends Error {
  status?: number
}

async function api(url: string, key: string | undefined, options: RequestInit): Promise<Response> {
  const response = await fetch(url, {
    ...options,
    headers: { ...(key ? { 'x-provider-key': key } : {}), ...(options.headers as Record<string, string> | undefined) },
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({})) as { error?: string }
    throw Object.assign(new Error(data.error ?? 'The request could not be completed.'), { status: response.status }) as ApiError
  }
  return response
}

export async function getConfiguredProviders(signal?: AbortSignal): Promise<ProviderMap> {
  const response = await api('/api/providers', undefined, { signal })
  return response.json() as Promise<ProviderMap>
}

export async function getModels(provider: string, key: string | undefined, signal?: AbortSignal): Promise<string[]> {
  const response = await api('/api/' + provider + '/models', key, { signal })
  return response.json() as Promise<string[]>
}

export async function* streamReply(provider: string, key: string | undefined, payload: ChatPayload, signal?: AbortSignal): AsyncGenerator<string> {
  const response = await api('/api/' + provider + '/chat', key, {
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
