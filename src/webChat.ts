import type { Provider } from '../shared/providers.js'

type ApiOptions = RequestInit & { signal?: AbortSignal }

async function api(url: string, key: string | undefined, options: ApiOptions): Promise<Response> {
  const response = await fetch(url, {
    ...options,
    headers: { ...(key ? { 'x-provider-key': key } : {}), ...options.headers },
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({})) as { error?: string }
    throw Object.assign(new Error(data.error ?? 'The request could not be completed.'), { status: response.status })
  }
  return response
}

export async function getConfiguredProviders(signal?: AbortSignal): Promise<Record<Provider, boolean>> {
  const response = await api('/api/providers', undefined, { signal })
  return response.json() as Promise<Record<Provider, boolean>>
}

export async function getModels(provider: string, key: string | undefined, signal: AbortSignal): Promise<string[]> {
  const response = await api('/api/' + provider + '/models', key, { signal })
  return response.json() as Promise<string[]>
}

export async function* streamReply(
  provider: string,
  key: string | undefined,
  payload: unknown,
  signal: AbortSignal,
): AsyncGenerator<string> {
  const response = await api('/api/' + provider + '/chat', key, {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  })
  let pending = ''
  for await (const chunk of response.body!.pipeThrough(new TextDecoderStream())) {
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
  throw new Error('The provider returned an incomplete response.')
}
