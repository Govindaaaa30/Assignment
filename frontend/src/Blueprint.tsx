import { Blocks, Crosshair, Layers3, Monitor, UsersRound } from 'lucide-react'
import type { BlueprintResponse, MVPFeature, TechStack } from './types'

const stackLabels: Record<keyof TechStack, string> = {
  frontend: 'What users see',
  backend: 'What runs behind the scenes',
  database: 'Where data is stored',
  ai: 'AI',
}

const priorityLabels: Record<MVPFeature['priority'], string> = {
  high: 'Build first',
  medium: 'Build next',
  low: 'If time allows',
}

export default function Blueprint({ blueprint }: { blueprint: BlueprintResponse }) {
  return (
    <div className="blueprint">
      <section className="blueprint-section">
        <h3><Crosshair /> What problem does it solve?</h3>
        <p>{blueprint.problem_statement}</p>
      </section>
      <section className="blueprint-section">
        <h3><UsersRound /> Who is it for?</h3>
        <ul className="flex flex-wrap gap-2">
          {blueprint.target_users.map((user, index) => <li className="user-tag" key={index}>{user}</li>)}
        </ul>
      </section>
      <section className="blueprint-section">
        <h3><Layers3 /> How would it work?</h3>
        <p>{blueprint.proposed_solution}</p>
      </section>
      <section className="blueprint-section">
        <h3><Blocks /> What to build first</h3>
        <ul className="features">
          {blueprint.mvp_features.map((feature, index) => (
            <li key={index}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <strong>{feature.name}</strong>
                <span className="priority">{priorityLabels[feature.priority]}</span>
              </div>
              <p>{feature.description}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="blueprint-section">
        <h3><Monitor /> Tools you could use</h3>
        <dl className="stack">
          {(Object.keys(stackLabels) as Array<keyof TechStack>).map((key) => {
            const tool = blueprint.tech_stack[key]
            return <div key={key}><dt>{stackLabels[key]}</dt><dd>{tool === 'None' ? 'Not needed' : tool}</dd></div>
          })}
        </dl>
      </section>
    </div>
  )
}
