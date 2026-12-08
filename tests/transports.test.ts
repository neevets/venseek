import assert from 'node:assert/strict'
import test from 'node:test'
import * as desktop from '../desktop/chat.js'
import * as web from '../src/webChat.js'

const payload = {
  model: 'test-model', messages: [{ role: 'user' as const, content: 'Review my code.' }],
  files: [{ name: 'module.js', content: 'export const limit = 4' }],
}

for (const provider of ['deepseek', 'venice'] as const) {
  test('desktop lists models and streams from ' + provider, async t => {
    const paths: string[] = []
    t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, options?: RequestInit) => {
      const request = new Request(input, options)
      const url = new URL(request.url)
      assert.equal(url.host, provider === 'deepseek' ? 'api.deepseek.com' : 'api.venice.ai')
      assert.equal(request.headers.get('authorization'), 'Bearer test')
      paths.push(url.pathname)
      if (url.pathname.endsWith('/rate_limits')) return Response.json({ data: { accessPermitted: true } })
      if (url.pathname.endsWith('/models')) return Response.json({ data: [{ id: 'test-model' }] })
      assert.ok(url.pathname.endsWith('/chat/completions'))
      const body = await request.json() as { stream: boolean; messages: Array<{ role: string; content: string }> }
      assert.equal(body.stream, true)
      assert.equal(body.messages[0].role, 'system')
      assert.match(body.messages.at(-1)!.content, /module\.js/)
      const parts = ['Hi', ' there'].map(content => 'data: ' + JSON.stringify({ choices: [{ delta: { content } }] }) + '\n\n')
      return new Response(parts.join('') + 'data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } })
    })
    const signal = new AbortController().signal
    assert.deepEqual(await desktop.getModels(provider, 'test', signal), ['test-model'])
    assert.deepEqual(await Array.fromAsync(desktop.streamReply(provider, 'test', payload, signal)), ['Hi', ' there'])
    if (provider === 'venice') assert.equal(paths[0], '/api/v1/api_keys/rate_limits')
    assert.equal(payload.messages[0].content, 'Review my code.')
  })
}

test('desktop reports denied Venice access and keeps keys in memory', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ data: { accessPermitted: false } }))
  assert.deepEqual(await desktop.getConfiguredProviders(), { deepseek: false, venice: false })
  await assert.rejects(desktop.getModels('venice', 'test', new AbortController().signal), { status: 403 })
})

test('web consumes split NDJSON and rejects interrupted streams', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response(new ReadableStream({
    start(controller) {
      for (const piece of ['{"del', 'ta":"ok"}\n', '{"done":true}\n']) controller.enqueue(new TextEncoder().encode(piece))
      controller.close()
    },
  })))
  assert.deepEqual(await Array.fromAsync(web.streamReply('deepseek', 'test', payload, new AbortController().signal)), ['ok'])
  mock.mock.mockImplementation(async () => new Response('{"delta":"ok"}\n'))
  await assert.rejects(Array.fromAsync(web.streamReply('deepseek', 'test', payload, new AbortController().signal)), /incomplete/)
})
