import { createClient, listModels, providerFailure, replyDeltas } from '../shared/providers.js'
import type { Provider } from '../shared/providers.js'

export async function getConfiguredProviders(): Promise<Record<Provider, boolean>> {
  return { deepseek: false, venice: false }
}

export async function getModels(provider: string, key: string | undefined, signal: AbortSignal): Promise<string[]> {
  try {
    return await listModels(createClient(provider as Provider, key!, true), provider as Provider, signal)
  } catch (error) {
    signal.throwIfAborted()
    throw providerFailure(error)
  }
}

export async function* streamReply(
  provider: string,
  key: string | undefined,
  payload: unknown,
  signal: AbortSignal,
): AsyncGenerator<string> {
  try {
    yield* replyDeltas(createClient(provider as Provider, key!, true), payload, signal)
  } catch (error) {
    signal.throwIfAborted()
    throw providerFailure(error)
  }
}
