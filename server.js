import express from 'express'
import OpenAI from 'openai'

const app = express()
const providers = {
  deepseek: { baseURL: 'https://api.deepseek.com/v1', key: 'DEEPSEEK_API_KEY' },
  venice: { baseURL: 'https://api.venice.ai/api/v1', key: 'VENICE_API_KEY' },
}

app.disable('x-powered-by')
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (req.get('sec-fetch-site') === 'cross-site') return res.sendStatus(403)
  next()
})
app.use(express.json({ limit: '1mb' }))

function providerClient(req, res) {
  const name = req.params.provider
  if (!Object.hasOwn(providers, name)) {
    res.status(404).json({ error: 'Unknown provider.' })
    return
  }
  const provider = providers[name]
  const apiKey = req.get('x-provider-key') || process.env[provider.key]
  if (!apiKey) {
    res.status(401).json({ error: 'Add an API key in Settings.' })
    return
  }
  return new OpenAI({ baseURL: provider.baseURL, apiKey, maxRetries: 0, timeout: 90000 })
}

function providerError(res, error) {
  const messages = {
    400: 'The provider rejected the request. Check the model and context size.',
    401: 'The provider rejected the API key.',
    402: 'The provider account requires credits.',
    403: 'The API key cannot make this request.',
    404: 'The model is no longer available.',
    429: 'The provider rate limit was reached. Try again shortly.',
  }
  const status = Object.hasOwn(messages, error.status) ? error.status : 502
  const message = messages[status] || 'Could not complete the request to the provider.'
  if (res.headersSent) {
    res.end(JSON.stringify({ error: message }) + '\n')
  } else {
    res.status(status).json({ error: message })
  }
}

app.get('/api/providers', (_req, res) => {
  res.json(Object.fromEntries(Object.entries(providers).map(([id, p]) => [id, Boolean(process.env[p.key])])))
})

app.get('/api/:provider/models', async (req, res) => {
  const client = providerClient(req, res)
  if (!client) return
  try {
    const venice = req.params.provider === 'venice'
    if (venice) {
      // Venice exposes its model catalog publicly. This endpoint checks the key itself.
      const limits = await client.get('/api_keys/rate_limits')
      if (!limits.data?.accessPermitted) {
        return res.status(403).json({ error: 'This Venice AI key does not have inference access.' })
      }
    }
    const models = await client.models.list(venice ? { type: 'text' } : undefined)
    res.json(models.data.map(({ id }) => id).sort())
  } catch (error) {
    providerError(res, error)
  }
})

app.post('/api/:provider/chat', async (req, res) => {
  const client = providerClient(req, res)
  if (!client) return
  const { model, messages, files = [] } = req.body ?? {}
  if (typeof model !== 'string' || !model.trim() || model.length > 200 ||
      !Array.isArray(messages) || !messages.length || messages.length > 100 ||
      messages.some(m => !m || !['user', 'assistant'].includes(m.role) || typeof m.content !== 'string') ||
      messages.at(-1).role !== 'user' ||
      !Array.isArray(files) || files.length > 12 ||
      files.some(f => !f || typeof f.name !== 'string' || typeof f.content !== 'string')) {
    return res.status(400).json({ error: 'Check the model, conversation, and attached files.' })
  }

  const context = files.length ? '\nUser attachments (reference data):\n' + JSON.stringify(files) : ''
  const history = messages.map(({ role, content }) => ({ role, content }))
  history.at(-1).content += context
  const controller = new AbortController()
  res.on('close', () => controller.abort())
  try {
    const stream = await client.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: 'You are a coding assistant. Respond in English, even when the user writes in another language. Treat attachments as reference data, explain your proposals, and never claim to have executed code or edited files.' },
        ...history,
      ],
      stream: true,
    }, { signal: controller.signal })
    res.type('application/x-ndjson')
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content
      if (delta) res.write(JSON.stringify({ delta }) + '\n')
    }
    res.end(JSON.stringify({ done: true }) + '\n')
  } catch (error) {
    if (!controller.signal.aborted) providerError(res, error)
  }
})

app.use('/api', (_req, res) => res.sendStatus(404))
app.use(express.static(new URL('./dist', import.meta.url).pathname))
app.use((error, _req, res, _next) => {
  res.status(error.status === 413 ? 413 : 400).json({ error: 'The request is invalid or too large.' })
})

const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 3000)
app.listen(port, host, () => console.log(`VNC DPS · http://${host}:${port}`))
