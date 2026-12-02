import type { BlueprintResult } from './api'
import type { BlueprintResponse } from './types'

export interface SavedIdea {
  id: string
  idea: string
  instruction?: string
  updatedAt: number
  result: BlueprintResult
}

const storageKey = 'mini-idea-structurer.history.v1'

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isBlueprint(value: unknown): value is BlueprintResponse {
  if (!isObject(value)) return false

  const { problem_statement, proposed_solution, target_users, mvp_features, tech_stack } = value
  return typeof problem_statement === 'string'
    && typeof proposed_solution === 'string'
    && Array.isArray(target_users)
    && target_users.every((user) => typeof user === 'string')
    && Array.isArray(mvp_features)
    && mvp_features.every((feature) => isObject(feature)
      && typeof feature.name === 'string'
      && typeof feature.description === 'string'
      && ['high', 'medium', 'low'].some((priority) => priority === feature.priority))
    && isObject(tech_stack)
    && ['frontend', 'backend', 'database', 'ai'].every((key) => typeof tech_stack[key] === 'string')
}

function decodeIdea(value: unknown): SavedIdea | null {
  if (!isObject(value)) return null
  const { id, idea, instruction, updatedAt, json } = value
  if (typeof id !== 'string' || typeof idea !== 'string' || !idea.trim()
    || (instruction !== undefined && typeof instruction !== 'string')
    || typeof updatedAt !== 'number' || !Number.isFinite(updatedAt) || typeof json !== 'string') {
    return null
  }
  try {
    const blueprint: unknown = JSON.parse(json)
    return isBlueprint(blueprint) ? { id, idea, instruction, updatedAt, result: { blueprint, json } } : null
  } catch {
    return null
  }
}

function readIdeas(): SavedIdea[] {
  const stored: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? '[]')
  return Array.isArray(stored) ? stored.map(decodeIdea).filter((idea) => idea !== null) : []
}

export function loadIdeaHistory(): SavedIdea[] {
  try {
    return readIdeas()
  } catch {
    return []
  }
}

export function saveIdea(idea: SavedIdea, current: SavedIdea[]): { history: SavedIdea[]; persisted: boolean } {
  // Merge existing browser entries so a save can pick up ideas from another open tab.
  const ideas = new Map(current.map((entry) => [entry.id, entry]))
  for (const entry of loadIdeaHistory()) {
    if (entry.updatedAt >= (ideas.get(entry.id)?.updatedAt ?? 0)) ideas.set(entry.id, entry)
  }
  ideas.set(idea.id, idea)
  const history = [...ideas.values()].sort((a, b) => b.updatedAt - a.updatedAt)

  try {
    window.localStorage.setItem(storageKey, JSON.stringify(
      history.map(({ result, ...entry }) => ({ ...entry, json: result.json })),
    ))
    return { history, persisted: true }
  } catch {
    return { history, persisted: false }
  }
}
