import { useEffect, useRef, useState } from 'react'
import { displayDate } from '../lib/displayDate.js'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import ViewStatus from '../components/ViewStatus.jsx'
import { useAuth } from '../lib/AuthProvider.jsx'
import { api, authenticatedFetch } from '../lib/api.js'

import { useAccountData } from '../lib/accountData.jsx'
const STARTERS = [
  ['Next workout', [['My training plan', 'Show my current workout plan.']]],
  ['Exercise technique', [['Find squat exercises', 'Find squat exercises in the library.']]],
  ['Plan changes', [['Shorter workout', 'Propose a shorter workout.']]],
  ['Progress review', [['Recent workouts', 'Summarise my workout logs from the last two weeks.']]],
  ['Nutrition', [['Food diary', 'What meals did I log today?'], ['Meal plan', 'Show my meal plan for today.'],
    ['Food search', 'Find food rajma.'], ['Nutrition targets', 'What are my saved calorie and macro targets?']]],
]
const LIMIT = 600
const contextualQuestions = {
  why: 'Why is this exercise in my workout?',
  next: 'What should I lift next for this exercise?',
  change: 'Why did my plan change on this date?',
}

function CoachReply({ text }) {
  const lines = text.split('\n')
  const source = lines.find(line => /^Source: (?:your saved schedule change in History|saved workout for \d{4}-\d{2}-\d{2}|current schedule for \d{4}-\d{2}-\d{2}|\d{4}-\d{2}-\d{2} · set \d+)/.test(line))
  if (!source) return <p>{text}</p>
  const date = source.match(/\d{4}-\d{2}-\d{2}/)?.[0]
  return <>
    <p>{lines.filter(line => line !== source).join('\n')}</p>
    <div className="coach-source">
      <span className="muted small">Source in reply</span><p>{source.slice('Source: '.length)}</p>
      <Link to={source.startsWith('Source: current schedule') ? '/plan'
        : date ? '/history?date=' + date : '/history?view=calendar'} className="amber-link small">
        {source.startsWith('Source: current schedule') ? 'Open plan' : date ? 'Open workout history for ' + displayDate(date) : 'Open training calendar'} →
      </Link>
    </div>
  </>
}

async function readReply(body, receive) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffered = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      buffered += decoder.decode(value, { stream: !done })
      const lines = buffered.split('\n')
      buffered = lines.pop()
      for (const line of lines) if (line) receive(JSON.parse(line))
      if (done) {
        if (buffered.trim()) receive(JSON.parse(buffered))
        return
      }
    }
  } finally {
    reader.releaseLock()
  }
}

export default function Coach() {
  const { user, loading } = useAuth()
  const { search } = useLocation()
  const [params] = useSearchParams()
  const kind = params.get('context')
  const date = params.get('date')
  const slug = params.get('exercise')
  const context = Object.hasOwn(contextualQuestions, kind) && /^\d{4}-\d{2}-\d{2}$/.test(date ?? '') &&
    (kind === 'change' || slug && slug.length <= 200) ? { kind, date, ...(slug ? { slug } : {}) } : null
  return (
    <Layout pageClass="coach-page">
      <header className="coach-heading">
        <div className="eyebrow">LiftStreak</div>
        <h1>Your training <em>coach.</em></h1>
        <p className="muted">Ask about your plan, see what you’ve logged, or find an exercise.</p>
      </header>
      {loading ? <ViewStatus kind="loading" title="Loading your account…" /> : user
        ? <CoachChat key={user.id + search} preset={context} />
        : <div className="card coach-gate">
            <h2>Bring your training history</h2>
            <p>Log in to ask about your saved plan and workouts.</p>
            <Link to="/login" state={{ next: '/coach', coachSearch: context ? search : '' }} className="btn-primary">Log in to use Coach</Link>
          </div>}
    </Layout>
  )
}

function CoachChat({ preset }) {
  const { reload } = useAccountData()
  const [deciding, setDeciding] = useState(false)
  async function decide(id, approve) {
    setDeciding(true)
    setError('')
    try {
      const { message } = await api('POST', '/coach/proposals/' + encodeURIComponent(id), { approve })
      setMessages(items => items.map(item => item.id === id ? message : item))
      if (message.proposal.status === 'approved') await reload()
    } catch (err) {
      setError(err.message || 'Reopen this chat to check the decision.')
    } finally {
      setDeciding(false)
    }
  }
  const [chats, setChats] = useState([])
  const [chatList, setChatList] = useState('loading')
  const [retryList, setRetryList] = useState(0)
  const [aiEnabled, setAIEnabled] = useState(false)
  const [chatId, setChatId] = useState(null)
  const [messages, setMessages] = useState([])
  const [matches, setMatches] = useState([])
  const [draft, setDraft] = useState(() => preset ? contextualQuestions[preset.kind] : '')
  const [context, setContext] = useState(preset)
  const [error, setError] = useState('')
  const [failedChat, setFailedChat] = useState(null)
  const [retrySend, setRetrySend] = useState(null)
  const [busy, setBusy] = useState(false)
  const [loadingChat, setLoadingChat] = useState(false)
  const controller = useRef(null)
  const thread = useRef(null)
  const input = useRef(null)
  const opening = useRef(0)

  useEffect(() => {
    let active = true
    setChatList('loading')
    api('GET', '/coach/conversations')
      .then(result => {
        if (active) {
          setChats(current => [...current, ...result.conversations.filter(chat => !current.some(item => item.id === chat.id))])
          setAIEnabled(result.aiEnabled)
          setChatList('ready')
        }
      })
      .catch(() => { if (active) setChatList('error') })
    return () => { active = false }
  }, [retryList])
  useEffect(() => () => { opening.current++; controller.current?.abort() }, [])

  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight
  }, [messages])

  function newChat() {
    opening.current++
    setLoadingChat(false)
    setChatId(null)
    setMessages([])
    setMatches([])
    setDraft('')
    setContext(null)
    setError('')
    setFailedChat(null)
    setRetrySend(null)
    input.current?.focus()
  }

  async function openChat(id) {
    const request = ++opening.current
    setLoadingChat(true)
    setError('')
    setFailedChat(null)
    setRetrySend(null)
    try {
      const chat = await api('GET', '/coach/conversations/' + encodeURIComponent(id))
      if (request !== opening.current) return
      setChatId(id)
      setMessages(chat.messages)
      setMatches([])
      setDraft('')
      setContext(null)
    } catch {
      if (request === opening.current) setFailedChat(id)
    } finally {
      if (request === opening.current) setLoadingChat(false)
    }
  }

  async function send(text, selectedContext) {
    const question = text.trim()
    if (!question || question.length > LIMIT || controller.current || loadingChat) return
    const request = new AbortController()
    controller.current = request
    setBusy(true)
    setError('')
    setFailedChat(null)
    setRetrySend(null)
    let startedChat = null
    let receivedReply = false
    try {
      const response = await authenticatedFetch('POST', '/coach/messages', {
        text: question, conversationId: chatId || undefined,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        ...(selectedContext ? { context: selectedContext } : {}),
      }, request.signal)
      await readReply(response.body, event => {
        if (event.type === 'started') {
          startedChat = event.conversationId
          setDraft('')
          setContext(null)
          setMatches([])
          setChatId(event.conversationId)
          setMessages(current => [...current, event.message])
          setChats(current => {
            const chat = current.find(item => item.id === event.conversationId)
            return [{ id: event.conversationId, title: chat?.title || question.slice(0, 65) },
              ...current.filter(item => item.id !== event.conversationId)].slice(0, 30)
          })
        }
        if (event.type === 'reply') {
          receivedReply = true
          setMessages(current => [...current, event.message])
          setMatches(event.exercises)
        }
        if (event.type === 'error') throw new Error(event.message)
      })
      if (!receivedReply) throw new Error('The reply was interrupted. Reopen the chat to check for a saved reply.')
    } catch (err) {
      if (!request.signal.aborted) {
        setError(err.message || 'Couldn’t send your question.')
        if (startedChat) setFailedChat(startedChat)
        else setRetrySend({ question, context: selectedContext })
      }
    } finally {
      controller.current = null
      if (!request.signal.aborted) setBusy(false)
    }
  }

  return (
    <div className="coach-grid">
      <aside className="coach-sidebar card" aria-label="Saved chats">
        <button type="button" className="btn-primary" onClick={newChat} disabled={busy || deciding}><span aria-hidden="true">＋</span> New chat</button>
        <h2>Saved chats</h2>
        {chatList === 'loading' && <p role="status" className="muted small">Loading saved chats…</p>}
        {chatList === 'error' && <ViewStatus kind="error" title="Couldn’t load saved chats" retry={() => setRetryList(n => n + 1)} />}
        {chatList === 'ready' && !chats.length && <p className="muted small">Your chats will appear here.</p>}
        {chats.map(chat => (
          <button key={chat.id} type="button" className="coach-history" disabled={busy || deciding}
            aria-current={chat.id === chatId ? 'true' : undefined} onClick={() => openChat(chat.id)}>
            {chat.title}
          </button>
        ))}
      </aside>
      <section className="coach-panel card" aria-label="Training conversation">
        <div className="coach-mode"><span aria-hidden="true" />{aiEnabled ? 'AI coach enabled' : 'LiftStreak guide'}</div>
        <div className="coach-thread" ref={thread} role="log" aria-label="Messages" aria-busy={loadingChat}>
          {loadingChat ? <p className="muted" role="status">Opening chat…</p> : !messages.length ? (
            <div className="coach-starters">
              <h2>What would you like to check?</h2>
              <div className="coach-prompts">
                {STARTERS.map(([group, options]) => <section className="coach-prompt-group" key={group}>
                  <h3>{group}</h3>
                  {options.map(([label, question]) => <button key={label} type="button" disabled={busy} onClick={() => {
                    setDraft(question); setRetrySend(null); input.current?.focus()
                  }}><span>{label}</span><span aria-hidden="true">→</span></button>)}
                </section>)}
              </div>
            </div>
          ) : messages.map(message => (
            <article className={'coach-message ' + (message.role === 'user' ? 'coach-user' : 'coach-answer')} key={message.id}>
              <strong>{message.role === 'user' ? 'You' : 'Coach'}</strong>
              {message.role === 'user' ? <p>{message.text}</p> : <CoachReply text={message.text} />}
              {message.proposal && (message.proposal.status === 'pending'
                ? <div className="coach-proposal">
                    <h3>Proposed workout duration</h3>
                    <dl>
                      <div><dt>Current plan</dt><dd>{message.proposal.from} min</dd></div>
                      <div><dt>Suggested plan</dt><dd>{message.proposal.to} min</dd></div>
                    </dl>
                    <p className="small">Apply this to change the time budget for future workouts.</p>
                    <div className="coach-actions">
                      <button className="btn-primary" disabled={deciding || busy} onClick={() => decide(message.id, true)}>Apply change</button>
                      <button className="btn-ghost" disabled={deciding || busy} onClick={() => decide(message.id, false)}>Keep current plan</button>
                    </div>
                  </div>
                : <p role="status">{{ approved: 'Change approved.', declined: 'Kept your current plan.', expired: 'Your plan changed since this suggestion. Ask for a new one.' }[message.proposal.status]}</p>)}
            </article>
          ))}
          {matches.length > 0 && <div className="coach-results">
            {matches.map(exercise => <Link key={exercise.slug} to={'/exercises/' + encodeURIComponent(exercise.slug)}>{exercise.name} →</Link>)}
          </div>}
          {busy && <p className="coach-wait muted" role="status">Preparing your reply<span className="count-accessible">…</span>
            {[0,1,2].map(i => <span aria-hidden="true" key={i} style={{ '--i': i }}>.</span>)}
          </p>}
        </div>
        <form className="coach-compose" onSubmit={event => { event.preventDefault(); send(draft, context) }}>
          {context && <div className="coach-context-preview">
            <span>{context.kind === 'change' ? 'Schedule change' : context.slug.replaceAll('_', ' ')} · {displayDate(context.date)}</span>
            <button type="button" className="amber-link small" onClick={() => setContext(null)}>Clear context</button>
          </div>}
          {failedChat && <ViewStatus kind="error" title="Reload the saved chat" retry={() => openChat(failedChat)} />}
          {error && <p className="error" role="alert">{error}{retrySend && <> <button type="button" className="amber-link"
            onClick={() => send(retrySend.question, retrySend.context)}>Retry question</button></>}</p>}
          <label className="mono-label" htmlFor="coach-question">Your question</label>
          <textarea ref={input} id="coach-question" rows={2} maxLength={LIMIT} value={draft}
            placeholder="Ask about your training…" onChange={event => { setDraft(event.target.value); setRetrySend(null) }} />
          <div className="coach-actions">
            <span className="muted small">{draft.length}/{LIMIT}</span>
            <button className="btn-primary" disabled={busy || loadingChat || !draft.trim()}>Send <span aria-hidden="true">↑</span></button>
          </div>
          <p className="muted small">Chats are saved. When AI is enabled, relevant training and nutrition data and your question go to the AI provider. For medical advice, speak with a qualified professional.</p>
        </form>
      </section>
    </div>
  )
}
