import { MessageSquareText } from 'lucide-react'
import type { SavedIdea } from './historyStorage'

interface IdeaHistoryProps {
  history: SavedIdea[]
  activeId: string | null
  disabled: boolean
  onSelect: (id: string) => void
}

export default function IdeaHistory({ history, activeId, disabled, onSelect }: IdeaHistoryProps) {
  if (!history.length) {
    return <p className="history-empty">Your ideas will appear here after you generate a blueprint.</p>
  }

  return (
    <ul className="history-list">
      {history.map(({ id, idea }) => (
        <li key={id}>
          <button
            className="history-item"
            type="button"
            aria-current={id === activeId ? 'true' : undefined}
            disabled={disabled}
            onClick={() => onSelect(id)}
          >
            <MessageSquareText size={16} aria-hidden="true" />
            <span>{idea}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
