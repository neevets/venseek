import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowUp, Bug, Check, ChevronDown, CodeXml, FileCode2, FolderInput, GitPullRequest, MessageSquare, PanelLeft, PanelRight, Paperclip, Plus, Search, Square, Wrench, X } from 'lucide-react'
import { getConfiguredProviders, getModels, saveKey, streamReply } from '#chat-service'
import { fetchRemoteFile } from './fetchRemote.ts'
import ThemeToggle from './ThemeToggle.tsx'
import './App.css'

const ResponseMarkdown = lazy(() => import('./ResponseMarkdown.tsx'))
const isDesktop = import.meta.env.MODE === 'desktop'

export interface AttachedFile { name: string; size: number; content: string }
export interface UserMessage { role: 'user'; content: string; attachments?: string[] }
export interface AssistantMessage { role: 'assistant'; content: string; provider: string; model?: string }
export type Message = UserMessage | AssistantMessage
export interface Chat { id: string; title: string; messages: Message[] }

interface Catalog { provider: string; key: string | undefined; refresh: number; models: string[]; status: string; detail?: string }

const empty: Message[] = []
const providers: Record<string, string> = { deepseek: 'DeepSeek', venice: 'Venice AI' }
const connectionLabels: Record<string, string> = {
  idle: 'Connect provider',
  loading: 'Checking…',
  ready: 'Connected',
  empty: 'No models',
  error: 'Connection issue',
}
const suggestions = [
  { icon: Wrench, title: 'Improve code' },
  { icon: Bug, title: 'Debug an issue' },
  { icon: GitPullRequest, title: 'Review changes' },
  { icon: CodeXml, title: 'Explain code' },
]

function App({ initialSession }: { initialSession: Chat | null }) {
  const [chats, setChats] = useState<Chat[]>(() => initialSession ? [initialSession] : [])
  const [active, setActive] = useState<string | null>(initialSession?.id ?? null)
  const [provider, setProvider] = useState<string>(() => {
    const last = initialSession?.messages.at(-1)
    return (last && last.role === 'assistant' ? last.provider : null) ?? 'deepseek'
  })
  const [keys, setKeys] = useState<Record<string, string>>({})
  const [configured, setConfigured] = useState<Record<string, boolean> & { error?: string } | null>(null)
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [selectedModels, setSelectedModels] = useState<Record<string, string>>({})
  const [settings, setSettings] = useState(false)
  const [query, setQuery] = useState('')
  const [inspector, setInspector] = useState(() => window.innerWidth > 1000)
  const [selectedFile, setSelectedFile] = useState<AttachedFile | null>(null)
  const [sidebar, setSidebar] = useState(() => window.innerWidth > 760)
  const [remoteUrl, setRemoteUrl] = useState('')
  const [fetchingRemote, setFetchingRemote] = useState(false)
  const [draggingFiles, setDraggingFiles] = useState(false)
  const dragDepth = useRef(0)
  const [draft, setDraft] = useState('')
  const [files, setFiles] = useState<AttachedFile[]>([])
  const [readingFiles, setReadingFiles] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const request = useRef<AbortController | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)

  const sessionLocked = busy || readingFiles
  const session = chats.find(chat => chat.id === active && chat.messages.length)
  const messages = session?.messages ?? empty
  const visibleChats = chats.filter(chat => chat.messages.length && chat.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  const previewFile = files.includes(selectedFile!) ? selectedFile : files[0]
  const key = keys[provider]
  const connected = Boolean(key || configured?.[provider])
  const currentCatalog = catalog?.provider === provider && catalog.key === key && catalog.refresh === refresh ? catalog : null
  const models: string[] = currentCatalog?.models ?? []
  let modelStatus = 'idle'
  if (connected) modelStatus = currentCatalog?.status ?? 'loading'
  else if (!configured) modelStatus = 'loading'
  else if (configured.error) modelStatus = 'error'
  const connectionDetail = currentCatalog?.detail || (!key && configured?.error) ||
    ({ idle: 'API key missing', loading: 'Verifying connection', ready: 'Connection verified', empty: 'No text models available' } as Record<string, string>)[modelStatus]

  const model = models.includes(selectedModels[provider]!) ? selectedModels[provider]! : models[0] ?? ''

  useEffect(() => {
    const controller = new AbortController()
    getConfiguredProviders(controller.signal).then(data => {
      if (!controller.signal.aborted) setConfigured(data as Record<string, boolean>)
    }).catch(() => {
      if (!controller.signal.aborted) setConfigured({ error: 'Could not load provider settings.' } as Record<string, boolean> & { error: string })
    })
    return () => controller.abort()
  }, [refresh])

  useEffect(() => {
    const controller = new AbortController()
    if (connected) {
      const timer = setTimeout(async () => {
        try {
          const list = await getModels(provider, key, controller.signal)
          if (!controller.signal.aborted) {
            setCatalog({ provider, key, refresh, models: list, status: list.length ? 'ready' : 'empty' })
          }
        } catch (failure) {
          if (!controller.signal.aborted) setCatalog({ provider, key, refresh, models: [], status: 'error', detail: (failure as Error).message })
        }
      }, 350)
      return () => { clearTimeout(timer); controller.abort() }
    }
    return () => controller.abort()
  }, [provider, key, connected, refresh])

  useEffect(() => {
    if (settings) dialogRef.current?.showModal()
    else dialogRef.current?.close()
  }, [settings])

  useEffect(() => {
    if (messages === initialSession?.messages) {
      endRef.current?.parentElement?.scrollTo({ top: 0 })
    } else {
      endRef.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [messages, initialSession])

  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1001px)')
    const desktop = window.matchMedia('(min-width: 761px)')
    const syncInspector = () => setInspector(wide.matches)
    const syncSidebar = () => setSidebar(desktop.matches)
    function dismissPanel(event: KeyboardEvent) {
      if (event.key !== 'Escape' || dialogRef.current?.open) return
      if (!wide.matches) setInspector(false)
      if (!desktop.matches) setSidebar(false)
    }
    wide.addEventListener('change', syncInspector)
    desktop.addEventListener('change', syncSidebar)
    document.addEventListener('keydown', dismissPanel)
    return () => {
      wide.removeEventListener('change', syncInspector)
      desktop.removeEventListener('change', syncSidebar)
      document.removeEventListener('keydown', dismissPanel)
    }
  }, [])

  function navigate(id: string | null) {
    setActive(id)
    setDraft('')
    setFiles([])
    setSelectedFile(null)
    setError('')
    if (window.innerWidth <= 760) setSidebar(false)
    inputRef.current?.focus()
  }

  async function attach(fileList: File[]) {
    const selected = Array.from(fileList)
    if (!selected.length || sessionLocked) return
    setReadingFiles(true)
    const available = 12 - files.length
    try {
      if (selected.length > available || [...files, ...selected].reduce((sum, file) => sum + file.size, 0) > 160000) {
        throw new Error('Attach up to 12 text files, with a combined limit of 160 KB.')
      }
      const next = await Promise.all(selected.map(async file => {
        const content = await file.text()
        if (content.includes('\0') || /�/.test(content)) throw new Error('Use UTF-8 text files.')
        return { name: file.name, size: file.size, content }
      }))
      setFiles([...files, ...next])
      if (next.length) setSelectedFile(next[0]!)
      setError('')
    } catch (failure) {
      setError((failure as Error).message)
    } finally {
      setReadingFiles(false)
    }
  }

  async function fetchRemote(event: React.FormEvent) {
    event.preventDefault()
    if (!remoteUrl.trim() || fetchingRemote || sessionLocked) return
    setFetchingRemote(true)
    setError('')
    try {
      const file = await fetchRemoteFile(remoteUrl.trim())
      if (files.length >= 12) throw new Error('Attach up to 12 files at a time')
      if ([...files, file].reduce((s, f) => s + f.size, 0) > 160000) throw new Error('Combined file size exceeds 160 KB')
      setFiles(prev => [...prev, file])
      setSelectedFile(file)
      setRemoteUrl('')
    } catch (failure) {
      setError((failure as Error).message)
    } finally {
      setFetchingRemote(false)
    }
  }

  async function send(event?: React.FormEvent) {
    event?.preventDefault()
    if (!draft.trim() || request.current || readingFiles) return
    if (!connected) { setSettings(true); return }
    if (modelStatus !== 'ready' || !model) {
      setError('Select an available model before sending.')
      return
    }
    const controller = new AbortController()
    request.current = controller
    const id = active ?? crypto.randomUUID()
    const history: Message[] = [...messages, { role: 'user', content: draft.trim(), attachments: files.map(f => f.name) }]
    const title = history[0]!.content.slice(0, 64)
    const snapshot: Message[] = [...history, { role: 'assistant', content: '', provider, model }]
    function update(content: Message[]) {
      const chat: Chat = { id, title, messages: content }
      setChats(current => current.some(c => c.id === id) ? current.map(c => c.id === id ? chat : c) : [chat, ...current])
    }
    setActive(id)
    setDraft('')
    setError('')
    setBusy(true)
    update(snapshot)
    let reply = ''
    try {
      for await (const delta of streamReply(provider, key, { model, messages: history, files }, controller.signal)) {
        reply += delta
        update([...history, { ...snapshot.at(-1)!, content: reply }])
      }
      if (!reply) throw new Error('The provider returned an incomplete response.')
    } catch (failure) {
      update(reply ? [...history, { ...snapshot.at(-1)!, content: reply }] : history)
      if (!controller.signal.aborted) {
        const err = failure as { status?: number; message: string }
        if ([401, 402, 403].includes(err.status ?? 0)) {
          setCatalog({ provider, key, refresh, models: [], status: 'error', detail: err.message })
        }
        setError(err.message)
        if (!reply) {
          update(messages)
          setDraft(history.at(-1)!.content)
        }
      }
    } finally {
      request.current = null
      setBusy(false)
    }
  }

  return (
    <div className="shell">
      {sidebar && <aside className="sidebar" aria-label="Session navigation" id="sessions-panel">
        <button className="new-session" disabled={sessionLocked} onClick={() => navigate(null)}><Plus size={16} />New session</button>
        <h2 className="section-title">Recent sessions</h2>
        {chats.some(chat => chat.messages.length) && <label className="search">
          <Search size={14} /><input type="search" aria-label="Search sessions" placeholder="Search sessions" value={query} onChange={event => setQuery(event.target.value)} />
        </label>}
        <nav aria-label="Sessions" className="chat-list">
          {visibleChats.map(chat => <button key={chat.id} title={chat.title} disabled={sessionLocked} aria-current={chat.id === active ? 'page' : undefined} onClick={() => navigate(chat.id)}>
            <MessageSquare size={14} /><span>{chat.title}</span>
          </button>)}
          {!visibleChats.length && <p>{query.trim() ? 'No matching sessions.' : 'No sessions yet.'}</p>}
        </nav>
      </aside>}
      <main>
        <header className="top">
          <button className="icon-button" aria-label="Toggle sessions panel" title="Toggle sessions panel" aria-expanded={sidebar} aria-controls="sessions-panel" onClick={() => {
            setSidebar(!sidebar)
            if (window.innerWidth <= 760) setInspector(false)
          }}><PanelLeft size={17} /></button>
          <div className="session-title"><h1>{session?.title || ''}</h1></div>
          <ThemeToggle />
          <button className="connection-button" data-status={modelStatus} onClick={() => setSettings(true)}
            aria-label={providers[provider] + ': ' + connectionLabels[modelStatus]}
            title={providers[provider] + ' · ' + connectionDetail} aria-haspopup="dialog">
            <span className="status-dot" aria-hidden="true" />
            <span aria-live="polite">{connectionLabels[modelStatus]}</span>
          </button>
          <button className="icon-button" aria-label="Toggle context panel" title="Toggle context panel" aria-expanded={inspector} aria-controls="context-panel" onClick={() => {
            setInspector(!inspector)
            if (window.innerWidth <= 760) setSidebar(false)
          }}><PanelRight size={17} /></button>
        </header>
        <div className={messages.length ? 'content' : 'content starting'}>
          {messages.length === 0 ? <section className="welcome">
            <h2>What code should we improve</h2>
          </section> : <section className="conversation" aria-label="Conversation">
            {messages.map((message, index) => <article className={'message ' + message.role} key={index}>
              <div className="message-label">{message.role === 'user' ? 'You' : providers[message.provider as string]}{message.role === 'assistant' && message.model && <small>{message.model}</small>}</div>
              {message.role === 'user' && message.attachments && message.attachments.length > 0 && <div className="message-files">{message.attachments.join(' · ')}</div>}
              {message.role === 'assistant' ? <Suspense fallback={<p>{message.content || 'Generating…'}</p>}><ResponseMarkdown text={message.content || 'Generating…'} /></Suspense> : <p>{message.content}</p>}
            </article>)}
            <div ref={endRef} />
          </section>}
          <div className="composer-wrap">
            <form className="composer" onSubmit={send}>
              {files.length > 0 && <div className="attachments">{files.map((file, i) => <button type="button" disabled={sessionLocked} key={i} onClick={() => setFiles(current => current.filter((_, n) => n !== i))} aria-label={'Remove ' + file.name}><FileCode2 size={14} />{file.name}<X size={12} /></button>)}</div>}
              <textarea ref={inputRef} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) void send(event) }} placeholder="Paste code or describe an improvement task" title="Enter to send · Shift + Enter for a new line" aria-label="Message" rows={2} maxLength={30000} />
              <div className="composer-tools">
                <input ref={fileRef} type="file" multiple hidden onChange={event => {
                  const picked = Array.from(event.target.files ?? [])
                  event.target.value = ''
                  void attach(picked)
                }} />
                <button className="icon-button attach" type="button" disabled={sessionLocked} aria-label="Attach files" title="Attach files" onClick={() => fileRef.current?.click()}><Paperclip size={16} /></button>
                <div className="provider-switch" role="radiogroup" aria-label="Provider">
                  {Object.entries(providers).map(([id, name]) => <label key={id} data-provider={id}>
                    <input type="radio" name="chat-provider" value={id} checked={provider === id} disabled={busy}
                      onChange={() => { setProvider(id); setError('') }} />
                    <span className="provider-mark" aria-hidden="true" />{name}
                  </label>)}
                </div>
                {connected && <label className="selector model"><select aria-label="Model" value={model} disabled={busy || !models.length} onChange={event => setSelectedModels({ ...selectedModels, [provider]: event.target.value })}>{models.length ? models.map(name => <option key={name}>{name}</option>) : <option value="">{modelStatus === 'loading' ? 'Loading models…' : 'No models available'}</option>}</select><ChevronDown size={13} /></label>}
                {busy ? <button className="send" type="button" aria-label="Stop response" onClick={() => request.current?.abort()}><Square size={15} /></button> : <button className="send" type="submit" disabled={!draft.trim() || readingFiles} aria-label="Send message"><ArrowUp size={19} /></button>}
              </div>
            </form>
            {error && <p className="error" role="alert">{error}</p>}
            {files.length > 0 && <p className="file-notice">Attached files will be sent to {providers[provider]}.</p>}
            {messages.length === 0 && <div className="suggestions" aria-label="Suggested tasks">
              {suggestions.map(({ icon: Icon, title }) => <button key={title} onClick={() => {
                setDraft(title)
                inputRef.current?.focus()
              }}><Icon size={15} />{title}</button>)}
            </div>}
          </div>
        </div>
      </main>
      {sidebar && <button className="panel-backdrop sessions-backdrop" aria-label="Dismiss sessions" onClick={() => setSidebar(false)} />}
      {inspector && <button className="panel-backdrop context-backdrop" aria-label="Dismiss context files" onClick={() => setInspector(false)} />}
      {inspector && <aside id="context-panel" className="inspector" data-has-files={files.length > 0} aria-label="Context files">
        <div className="inspector-header"><h2>Code files</h2><button className="icon-button" aria-label="Close context panel" onClick={() => setInspector(false)}><X size={15} /></button></div>
        <form className="remote-fetch" onSubmit={fetchRemote}>
          <input
            className="remote-url-input"
            type="url"
            placeholder="GitHub, Codeberg or Radicle file URL"
            value={remoteUrl}
            onChange={e => setRemoteUrl(e.target.value)}
            disabled={sessionLocked || fetchingRemote}
            aria-label="Remote file URL"
          />
          <button type="submit" disabled={!remoteUrl.trim() || sessionLocked || fetchingRemote}>
            {fetchingRemote ? '…' : 'Fetch'}
          </button>
        </form>
        <hr className="inspector-divider" />
        <button className={'drop-zone' + (draggingFiles ? ' drag-active' : '')} disabled={sessionLocked} aria-label="Add code files"
          onClick={() => fileRef.current?.click()}
          onDragEnter={event => {
            event.preventDefault()
            if (event.dataTransfer.types.includes('Files')) {
              dragDepth.current++
              setDraggingFiles(true)
            }
          }}
          onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = sessionLocked ? 'none' : 'copy' }}
          onDragLeave={() => {
            dragDepth.current = Math.max(0, dragDepth.current - 1)
            if (!dragDepth.current) setDraggingFiles(false)
          }}
          onDrop={event => {
            event.preventDefault()
            dragDepth.current = 0
            setDraggingFiles(false)
            void attach(Array.from(event.dataTransfer.files))
          }}>
          <FolderInput size={20} strokeWidth={1.6} />
          <span>Add code files</span>
          <small>Drop source files or browse</small>
        </button>
        {files.length > 0 && <div className="file-list">{files.map((file, index) =>
          <button key={index} aria-pressed={file === previewFile} onClick={() => setSelectedFile(file)}>
            <FileCode2 size={15} /><span>{file.name}</span>
          </button>)}</div>}
        {previewFile && <div className="file-preview"><h3>{previewFile.name}</h3><pre tabIndex={0}>{previewFile.content || 'Empty file'}</pre></div>}
      </aside>}
      <dialog aria-labelledby="provider-heading" ref={dialogRef} onClose={() => setSettings(false)}>
        <div className="modal-heading"><h2 id="provider-heading">Provider settings</h2><button className="icon-button" onClick={() => setSettings(false)} aria-label="Close settings"><X size={20} /></button></div>
        {isDesktop
          ? Object.entries(providers).map(([id, name]) => <label className="key-field" key={id}><span>{name}</span><input type="password" autoComplete="off" spellCheck={false} value={keys[id] || ''} placeholder="API key" onChange={e => setKeys({ ...keys, [id]: e.target.value.trim() })} /></label>)
          : Object.entries(providers).map(([id, name]) => <div className="key-field" key={id}><span>{name}{configured?.[id] ? <small><Check size={13} /> Configured in .env</small> : <small>Missing — add to server .env</small>}</span></div>)}
        {(modelStatus === 'error' || modelStatus === 'empty') &&
          <p className="error" role="alert">{providers[provider]} · {connectionDetail}</p>}
        <div className="modal-actions">
          <button onClick={() => setRefresh(refresh + 1)}>Reconnect</button>
          <button className="primary" onClick={() => {
            if (isDesktop) Object.entries(keys).forEach(([id, k]) => k && saveKey(id, k))
            setSettings(false)
          }}>Done</button>
        </div>
      </dialog>
    </div>
  )
}

export default App
