import { createClient, listModels, providerFailure, replyDeltas, type ChatPayload } from '../shared/providers.ts'

type ProviderMap = { deepseek: boolean; venice: boolean }

export async function getConfiguredProviders(): Promise<ProviderMap> {
  return { deepseek: false, venice: false }
}

export async function getModels(provider: string, key: string, signal: AbortSignal): Promise<string[]> {
  try {
    return await listModels(createClient(provider, key, true), provider, signal)
  } catch (error) {
    signal.throwIfAborted()
    throw providerFailure(error)
  }
}

export async function* streamReply(provider: string, key: string, payload: ChatPayload, signal: AbortSignal): AsyncGenerator<string> {
  try {
    yield* replyDeltas(createClient(provider, key, true), payload, signal)
  } catch (error) {
    signal.throwIfAborted()
    throw providerFailure(error)
  }
}
