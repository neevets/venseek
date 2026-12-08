async function api(url, key, options) {
  const response = await fetch(url, {
    ...options,
    headers: { ...(key ? { 'x-provider-key': key } : {}), ...options.headers },
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw Object.assign(new Error(data.error || 'The request could not be completed.'), { status: response.status })
  }
  return response
}

export async function getConfiguredProviders(signal) {
  const response = await api('/api/providers', null, { signal })
  return response.json()
}

export async function getModels(provider, key, signal) {
  const response = await api('/api/' + provider + '/models', key, { signal })
  return response.json()
}

export async function* streamReply(provider, key, payload, signal) {
  const response = await api('/api/' + provider + '/chat', key, {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  })
  let pending = ''
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    pending += chunk
    const lines = pending.split('\n')
    pending = lines.pop()
    for (const line of lines) {
      if (!line) continue
      const item = JSON.parse(line)
      if (item.error) throw new Error(item.error)
      if (item.done) return
      if (item.delta) yield item.delta
    }
  }
  throw new Error('The provider returned an incomplete response.')
}
