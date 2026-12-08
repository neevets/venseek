import express, { NextFunction, Request, Response } from 'express'
import { createClient, listModels, providerFailure, replyDeltas } from './shared/providers.js'

const app = express()
const providers: Record<string, string> = {
  deepseek: 'DEEPSEEK_API_KEY',
  venice: 'VENICE_API_KEY',
}

app.disable('x-powered-by')
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.set('X-Content-Type-Options', 'nosniff')
  res.set('X-Frame-Options', 'DENY')
  res.set('Referrer-Policy', 'no-referrer')
  res.set('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'")
  next()
})
app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
  res.set('Cache-Control', 'no-store')
  if (_req.get('sec-fetch-site') === 'cross-site') return void res.sendStatus(403)
  next()
})
app.use(express.json({ limit: '1mb' }))

function providerClient(req: Request, res: Response) {
  const name = req.params.provider
  if (!Object.hasOwn(providers, name)) {
    res.status(404).json({ error: 'Unknown provider.' })
    return
  }
  const apiKey = req.get('x-provider-key') ?? process.env[providers[name]]
  if (!apiKey) {
    res.status(401).json({ error: 'Add an API key in Settings.' })
    return
  }
  return createClient(name as Parameters<typeof createClient>[0], apiKey)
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
    res.json(await listModels(client, req.params.provider as Parameters<typeof listModels>[1]))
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
app.use((error: { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  res.status(error.status === 413 ? 413 : 400).json({ error: 'The request is invalid or too large.' })
})

const host = process.env.HOST ?? '127.0.0.1'
const port = Number(process.env.PORT ?? 3000)
app.listen(port, host, () => console.log(`VNC DPS · http://${host}:${port}`))
