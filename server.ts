import express, { type Request, type Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import { createClient, listModels, providerFailure, replyDeltas } from './shared/providers.ts'

const app = express()
const providers: Record<string, string> = {
  deepseek: 'DEEPSEEK_API_KEY',
  venice: 'VENICE_API_KEY',
}

app.disable('x-powered-by')

// Block cross-origin requests and tag responses as uncacheable
app.use('/api', (req: Request, res: Response, next) => {
  res.set('Cache-Control', 'no-store')
  if (req.get('sec-fetch-site') === 'cross-site') { res.sendStatus(403); return }
  next()
})

// Rate limiting: 120 req/min globally, 20 req/min on the streaming chat endpoint
const globalLimit = rateLimit({ windowMs: 60_000, max: 120, standardHeaders: 'draft-8', legacyHeaders: false })
const chatLimit   = rateLimit({ windowMs: 60_000, max: 20,  standardHeaders: 'draft-8', legacyHeaders: false })
app.use('/api', globalLimit)
app.use('/api/:provider/chat', chatLimit)

app.use(express.json({ limit: '1mb' }))

function providerClient(req: Request, res: Response) {
  const name = String(req.params['provider'])
  if (!Object.hasOwn(providers, name)) {
    res.status(404).json({ error: 'Unknown provider.' })
    return
  }
  // Keys come only from server env — never accepted from request headers
  const apiKey = process.env[providers[name]!]
  if (!apiKey) {
    res.status(401).json({ error: 'Add an API key in the server .env file.' })
    return
  }
  return createClient(name, apiKey)
}

function providerError(res: Response, error: unknown) {
  const { status, message } = providerFailure(error)
  if (res.headersSent) {
    res.end(JSON.stringify({ error: message }) + '\n')
  } else {
    res.status(status).type('json').json({ error: message })
  }
}

app.get('/api/providers', (_req: Request, res: Response) => {
  res.json(Object.fromEntries(Object.entries(providers).map(([id, envKey]) => [id, Boolean(process.env[envKey])])))
})

app.get('/api/:provider/models', async (req: Request, res: Response) => {
  const client = providerClient(req, res)
  if (!client) return
  try {
    res.json(await listModels(client, String(req.params['provider'])))
  } catch (error) {
    providerError(res, error)
  }
})

app.post('/api/:provider/chat', async (req: Request, res: Response) => {
  const client = providerClient(req, res)
  if (!client) return
  const controller = new AbortController()
  res.on('close', () => controller.abort())
  try {
    res.type('application/x-ndjson')
    for await (const delta of replyDeltas(client, req.body, controller.signal)) {
      res.write(JSON.stringify({ delta }) + '\n')
    }
    res.end(JSON.stringify({ done: true }) + '\n')
  } catch (error) {
    if (!controller.signal.aborted) providerError(res, error)
  }
})

app.use('/api', (_req: Request, res: Response) => res.sendStatus(404))
app.use(express.static(new URL('./dist', import.meta.url).pathname))
app.use((error: { status?: number }, _req: Request, res: Response, _next: express.NextFunction) => {
  res.status(error.status === 413 ? 413 : 400).json({ error: 'The request is invalid or too large.' })
})

const host = process.env['HOST'] ?? '127.0.0.1'
const port = Number(process.env['PORT'] ?? 3000)
app.listen(port, host, () => console.log(`VNC DPS · http://${host}:${port}`))
