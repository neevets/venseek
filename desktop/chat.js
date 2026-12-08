import { createClient, listModels, providerFailure, replyDeltas } from '../shared/providers.js'

export async function getConfiguredProviders() {
  return { deepseek: false, venice: false }
}

export async function getModels(provider, key, signal) {
  try {
    return await listModels(createClient(provider, key, true), provider, signal)
  } catch (error) {
    signal.throwIfAborted()
    throw providerFailure(error)
  }
}

export async function* streamReply(provider, key, payload, signal) {
  try {
    yield* replyDeltas(createClient(provider, key, true), payload, signal)
  } catch (error) {
    signal.throwIfAborted()
    throw providerFailure(error)
  }
}
