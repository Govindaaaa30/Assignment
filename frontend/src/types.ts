export interface MVPFeature {
  name: string
  description: string
  priority: 'high' | 'medium' | 'low'
}

export interface TechStack {
  frontend: string
  backend: string
  database: string
  ai: string
}

export interface BlueprintResponse {
  problem_statement: string
  target_users: string[]
  proposed_solution: string
  mvp_features: MVPFeature[]
  tech_stack: TechStack
}

export interface GenerateRequest {
  idea: string
}

export interface RefineRequest {
  blueprint: BlueprintResponse
  instruction: string
}
