import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  AlertCircle, Check, ChevronDown, Clipboard, Code2, FileText, History, Lightbulb,
  LoaderCircle, PencilLine, Plus, Sparkles, WandSparkles, X,
} from 'lucide-react'
import { ApiError, requestBlueprint } from './api'
import type { BlueprintAction } from './api'
import Blueprint from './Blueprint'
import IdeaHistory from './IdeaHistory'
import { loadIdeaHistory, saveIdea } from './historyStorage'

const ideaLimit = 2000
const instructionLimit = 1000
const examples = [
  'Expense tracker for college students',
  'AI-powered study planner',
  'Customer management tool for small businesses',
]

export default function App() {
  const [draft, setDraft] = useState('')
  const [history, setHistory] = useState(loadIdeaHistory)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [historySaved, setHistorySaved] = useState(true)
  const [pending, setPending] = useState<BlueprintAction | null>(null)
  const [failure, setFailure] = useState<{ message: string; action: BlueprintAction } | null>(null)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const requestInFlight = useRef(false)
  const rawJson = useRef<HTMLDetailsElement>(null)
  const composerInput = useRef<HTMLTextAreaElement>(null)
  const chatScroll = useRef<HTMLElement>(null)
  const refinementMessage = useRef<HTMLDivElement>(null)
  const historyDialog = useRef<HTMLDialogElement>(null)

  const conversation = history.find((idea) => idea.id === activeId)
  const attempt = pending ?? failure?.action
  const submittedIdea = attempt?.kind === 'generate' ? attempt.payload.idea : conversation?.idea
  const latestInstruction = attempt?.kind === 'refine' ? attempt.payload.instruction : conversation?.instruction
  const limit = conversation ? instructionLimit : ideaLimit
  const isRefining = conversation !== undefined
  const historyNote = historySaved ? 'Saved in this browser' : 'Recent changes are kept in this tab'

  useEffect(() => {
    const viewport = chatScroll.current
    const message = refinementMessage.current
    if (viewport) viewport.scrollTop = latestInstruction && message ? message.offsetTop - 16 : 0
  }, [conversation, latestInstruction, submittedIdea])

  async function submit(action: BlueprintAction) {
    if (requestInFlight.current) return
    const idea = action.kind === 'generate'
      ? { id: crypto.randomUUID?.() ?? String(Math.random()), idea: action.payload.idea }
      : conversation && { ...conversation, instruction: action.payload.instruction }
    if (!idea) return
    requestInFlight.current = true
    setPending(action)
    setFailure(null)
    setCopyStatus('idle')
    try {
      const result = await requestBlueprint(action)
      if (rawJson.current) rawJson.current.open = false
      const saved = saveIdea({ ...idea, result, updatedAt: Date.now() }, history)
      setHistory(saved.history)
      setHistorySaved(saved.persisted)
      setActiveId(idea.id)
      setDraft('')
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Something went wrong. Please try again.'
      setFailure({ message, action })
    } finally {
      requestInFlight.current = false
      setPending(null)
    }
  }

  function updateDraft(value: string) {
    setDraft(value)
    setFailure(null)
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (!text) return
    const action: BlueprintAction = conversation
      ? { kind: 'refine', payload: { blueprint: conversation.result.blueprint, instruction: text } }
      : { kind: 'generate', payload: { idea: text } }
    void submit(action)
  }

  function selectIdea(id: string | null) {
    if (requestInFlight.current) return
    historyDialog.current?.close()
    if (id !== null && id === activeId) return
    if (rawJson.current) rawJson.current.open = false
    setActiveId(id)
    setFailure(null)
    setCopyStatus('idle')
    setDraft('')
    if (id === null) composerInput.current?.focus()
  }

  async function copyJson() {
    if (!conversation) return
    try {
      await navigator.clipboard.writeText(conversation.result.json)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('failed')
      if (rawJson.current) rawJson.current.open = true
    }
  }

  return (
    <div className="chat-app">
      <header className="site-header">
        <div className="header-inner">
          <div className="brand">
            <span className="brand-icon"><Lightbulb size={20} aria-hidden="true" /></span>
            <span>Mini Idea Structurer</span>
          </div>
          <div className="header-actions">
            <button
              className="button button-secondary history-trigger"
              type="button"
              aria-label="History"
              aria-haspopup="dialog"
              aria-controls="history-dialog"
              onClick={() => historyDialog.current?.showModal()}
            >
              <History size={17} aria-hidden="true" /> <span>History</span>
            </button>
            {submittedIdea ? (
              <button className="button button-secondary new-idea-trigger" type="button" aria-label="New idea"
                onClick={() => selectIdea(null)} disabled={pending !== null}>
                <Plus size={16} aria-hidden="true" /> <span>New idea</span>
              </button>
            ) : (
              <span className="ai-label"><Sparkles size={14} aria-hidden="true" /> AI-powered</span>
            )}
          </div>
        </div>
      </header>

      <aside className="history-sidebar" aria-labelledby="history-title">
        <h2 id="history-title">Previous ideas</h2>
        <IdeaHistory history={history} activeId={activeId} disabled={pending !== null} onSelect={selectIdea} />
        <p className="history-note">{historyNote}</p>
      </aside>

      <dialog className="history-dialog" id="history-dialog" ref={historyDialog} aria-labelledby="history-dialog-title">
        <div className="history-drawer">
          <div className="history-drawer-header">
            <h2 id="history-dialog-title">Previous ideas</h2>
            <button className="button button-secondary history-close" type="button" aria-label="Close history"
              onClick={() => historyDialog.current?.close()}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <IdeaHistory history={history} activeId={activeId} disabled={pending !== null} onSelect={selectIdea} />
          <p className="history-note">{historyNote}</p>
        </div>
      </dialog>

      <main ref={chatScroll} className="chat-scroll" aria-label="Idea conversation" tabIndex={0}>
        <div className="chat-shell chat-content">
          {!submittedIdea ? (
            <div className="welcome">
              <span className="welcome-icon"><Lightbulb size={29} strokeWidth={1.65} aria-hidden="true" /></span>
              <h1>Turn your idea into a blueprint.</h1>
              <p>Tell me what you want to build. I’ll help you decide who it’s for, how it could work, and what to build first.</p>
              <section className="examples" aria-labelledby="examples-title">
                <h2 id="examples-title">Try an example</h2>
                <div className="example-options">
                  {examples.map((example) => (
                    <button
                      className="example-button"
                      type="button"
                      key={example}
                      onClick={() => { updateDraft(example); composerInput.current?.focus() }}
                    >{example}</button>
                  ))}
                </div>
              </section>
            </div>
          ) : (
            <>
              <div className="user-message">
                <span className="message-label">Your idea</span>
                <p>{submittedIdea}</p>
              </div>
              {latestInstruction && (
                <div ref={refinementMessage} className="user-message">
                  <span className="message-label">Your refinement</span>
                  <p>{latestInstruction}</p>
                </div>
              )}
            </>
          )}

          <div role="status" className={pending ? 'progress' : 'sr-only'}>
            {pending ? (
              <><LoaderCircle className="spinner" size={18} aria-hidden="true" />
              {pending.kind === 'generate' ? 'Putting your blueprint together…' : 'Updating your blueprint…'}</>
            ) : conversation && !failure ? 'Blueprint ready.' : ''}
          </div>

          {!historySaved && (
            <p className="history-warning" role="status">Browser storage is unavailable. Recent changes may be lost when you refresh.</p>
          )}

          {failure && (
            <div className="error-box">
              <div role="alert" className="flex items-start gap-2">
                <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                <p>{failure.message}</p>
              </div>
              <button className="button button-secondary" type="button" onClick={() => void submit(failure.action)}>Retry</button>
            </div>
          )}

          {conversation && (
            <article className="blueprint-card" aria-labelledby="blueprint-title">
              <header className="blueprint-heading">
                <span className="reply-icon"><FileText size={20} aria-hidden="true" /></span>
                <h2 id="blueprint-title">
                  {pending || failure ? 'Current blueprint' : conversation.instruction ? 'Updated blueprint' : 'Your blueprint'}
                </h2>
              </header>
              <Blueprint blueprint={conversation.result.blueprint} />
              <footer className="blueprint-footer">
                <button className="button button-secondary" type="button" disabled={pending !== null} onClick={() => void copyJson()}>
                  {copyStatus === 'copied' ? <Check size={16} aria-hidden="true" /> : <Clipboard size={16} aria-hidden="true" />}
                  {copyStatus === 'copied' ? 'Copied' : 'Copy JSON'}
                </button>
                <details className="raw-json" ref={rawJson}>
                  <summary className="button button-secondary">
                    <Code2 size={16} aria-hidden="true" /> View Raw JSON <ChevronDown className="raw-chevron" size={15} aria-hidden="true" />
                  </summary>
                  <pre tabIndex={0}><code>{conversation.result.json}</code></pre>
                </details>
                <span role="status" className={copyStatus === 'failed' ? 'copy-error' : 'sr-only'}>
                  {copyStatus === 'failed' ? 'Clipboard unavailable. You can select and copy the raw JSON.' : copyStatus === 'copied' ? 'JSON copied.' : ''}
                </span>
              </footer>
            </article>
          )}
        </div>
      </main>

      <div className="composer-bar">
        <form className="chat-shell composer" aria-label={isRefining ? 'Refine blueprint' : 'Generate blueprint'} onSubmit={send}>
          <label htmlFor="message">{isRefining ? 'What would you like to change?' : 'Your idea'}</label>
          <textarea
            id="message"
            ref={composerInput}
            value={draft}
            onChange={(event) => updateDraft(event.target.value)}
            placeholder={isRefining ? 'For example, focus on the morning routine and save news for later…' : 'Describe the app you want to build…'}
            maxLength={limit}
            aria-describedby="message-count"
            disabled={pending !== null}
            rows={2}
            required
          />
          <div className="composer-controls">
            <div id="message-count" className="counter">{draft.length.toLocaleString('en-US')} / {limit.toLocaleString('en-US')}</div>
            <button className="button button-primary" type="submit" disabled={pending !== null || !draft.trim()}>
              {pending
                ? <LoaderCircle className="spinner" size={17} aria-hidden="true" />
                : isRefining ? <PencilLine size={17} aria-hidden="true" /> : <WandSparkles size={17} aria-hidden="true" />}
              {isRefining ? 'Refine Blueprint' : 'Generate Blueprint'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
