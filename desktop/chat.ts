import { createClient, listModels, providerFailure, replyDeltas, type ChatPayload } from '../shared/providers.ts'

type ProviderMap = { deepseek: boolean; venice: boolean }

// Neutralino storage API (available as a global in the renderer)
declare const Neutralino: {
  storage: {
    setData(key: string, value: string): Promise<void>
    getData(key: string): Promise<string>
  }
}

const STORAGE_KEY = 'vnc-dps-api-keys'

async function loadKeys(): Promise<Record<string, string>> {
  try {
    return JSON.parse(await Neutralino.storage.getData(STORAGE_KEY)) as Record<string, string>
  } catch {
    return {}
  }
}

export async function saveKey(provider: string, key: string): Promise<void> {
  const keys = await loadKeys()
  keys[provider] = key
  await Neutralino.storage.setData(STORAGE_KEY, JSON.stringify(keys))
}

export async function getConfiguredProviders(): Promise<ProviderMap> {
  const keys = await loadKeys()
  return { deepseek: Boolean(keys['deepseek']), venice: Boolean(keys['venice']) }
}

export async function getModels(provider: string, key: string, signal: AbortSignal): Promise<string[]> {
  const resolved = key || (await loadKeys())[provider] || ''
  try {
    return await listModels(createClient(provider, resolved, true), provider, signal)
  } catch (error) {
    signal.throwIfAborted()
    throw providerFailure(error)
  }
}

export async function* streamReply(provider: string, key: string, payload: ChatPayload, signal: AbortSignal): AsyncGenerator<string> {
  const resolved = key || (await loadKeys())[provider] || ''
  try {
    yield* replyDeltas(createClient(provider, resolved, true), payload, signal)
  } catch (error) {
    signal.throwIfAborted()
    throw providerFailure(error)
  }
}
