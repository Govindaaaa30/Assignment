import type { BlueprintResponse, GenerateRequest, RefineRequest } from './types'

export type BlueprintAction =
  | { kind: 'generate'; payload: GenerateRequest }
  | { kind: 'refine'; payload: RefineRequest }

export interface BlueprintResult {
  blueprint: BlueprintResponse
  json: string
}

export class ApiError extends Error {}

const errorMessages = new Map<string, string>([
  ['EMPTY_INPUT', 'Fill in the required text and try again.'],
  ['INVALID_REQUEST', 'Check your input and try again.'],
  ['AI_NOT_CONFIGURED', 'The AI service needs to be configured before you can generate a blueprint.'],
  ['AI_TIMEOUT', 'The AI is taking longer than expected. Please try again.'],
  ['AI_RATE_LIMIT', 'The AI is busy. Wait a moment and try again.'],
  ['AI_INVALID_RESPONSE', 'The AI returned an unusable blueprint. Please try again.'],
  ['AI_CONNECTION', 'We could not reach the AI service. Please try again.'],
  ['AI_UNAVAILABLE', 'The AI service is unavailable right now. Please try again shortly.'],
])
const genericError = 'Something went wrong. Please try again.'

export async function requestBlueprint(action: BlueprintAction): Promise<BlueprintResult> {
  const baseUrl = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '')
  if (!baseUrl) {
    throw new ApiError('The app needs an API address before it can connect to the server.')
  }

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 130_000)
  try {
    const response = await fetch(`${baseUrl}/api/${action.kind}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(action.payload),
      signal: controller.signal,
    })
    if (!response.ok) {
      const failure = await response.json().catch(() => null)
      throw new ApiError(errorMessages.get(failure?.detail?.code) ?? genericError)
    }
    const blueprint: BlueprintResponse = await response.json()
    return { blueprint, json: JSON.stringify(blueprint, null, 2) }
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (controller.signal.aborted) throw new ApiError('The request timed out. Please try again.')
    if (error instanceof SyntaxError) throw new ApiError(genericError)
    throw new ApiError('We could not reach the server. Check your connection and try again.')
  } finally {
    window.clearTimeout(timeout)
  }
}
