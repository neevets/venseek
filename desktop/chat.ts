import { load } from '@tauri-apps/plugin-store'
import { createClient, listModels, providerFailure, replyDeltas, type ChatPayload } from '../shared/providers.ts'

type ProviderMap = { deepseek: boolean; venice: boolean }

async function getStore() {
  return load('venseek-keys.json', { autoSave: false })
}

export async function saveKey(provider: string, key: string): Promise<void> {
  const store = await getStore()
  await store.set(provider, key)
  await store.save()
}

export async function getConfiguredProviders(): Promise<ProviderMap> {
  try {
    const store = await getStore()
    return {
      deepseek: Boolean(await store.get<string>('deepseek')),
      venice: Boolean(await store.get<string>('venice')),
    }
  } catch {
    return { deepseek: false, venice: false }
  }
}

async function resolveKey(provider: string, key: string): Promise<string> {
  if (key) return key
  try {
    const store = await getStore()
    return (await store.get<string>(provider)) ?? ''
  } catch {
    return ''
  }
}

export async function getModels(provider: string, key: string, signal: AbortSignal): Promise<string[]> {
  const resolved = await resolveKey(provider, key)
  try {
    return await listModels(createClient(provider, resolved, true), provider, signal)
  } catch (error) {
    signal.throwIfAborted()
    throw providerFailure(error)
  }
}

export async function* streamReply(provider: string, key: string, payload: ChatPayload, signal: AbortSignal): AsyncGenerator<string> {
  const resolved = await resolveKey(provider, key)
  try {
    yield* replyDeltas(createClient(provider, resolved, true), payload, signal)
  } catch (error) {
    signal.throwIfAborted()
    throw providerFailure(error)
  }
}
