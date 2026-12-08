import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUp, Bug, Check, ChevronDown, Circle, CodeXml, FileCode2, GitPullRequest, MessageSquare, PanelLeft, PanelRight, Paperclip, Plus, Search, Settings2, Square, Terminal, X } from 'lucide-react'
import './App.css'

const ResponseMarkdown = lazy(() => import('./ResponseMarkdown.jsx'))
const empty = []
const providers = { deepseek: 'DeepSeek', venice: 'Venice AI' }
const suggestions = [
  { icon: CodeXml, title: 'Explain code', prompt: 'Explain how the attached code works and highlight its key parts.' },
  { icon: Bug, title: 'Debug an issue', prompt: 'Help me diagnose this issue. The expected behavior is: ' },
  { icon: GitPullRequest, title: 'Review changes', prompt: 'Review these changes for bugs, regressions, and edge cases.' },
]

async function api(url, key, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...(key ? { 'x-provider-key': key } : {}), ...options.headers },
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(data.error || 'The request could not be completed.')
  }
  return response
}

function App() {
  const [chats, setChats] = useState([])
  const [active, setActive] = useState(null)
  const [provider, setProvider] = useState('deepseek')
  const [keys, setKeys] = useState({})
  const [configured, setConfigured] = useState({})
  const [catalog, setCatalog] = useState(null)
  const [selectedModels, setSelectedModels] = useState({})
  const [settings, setSettings] = useState(false)
  const [query, setQuery] = useState('')
  const [inspector, setInspector] = useState(() => window.innerWidth > 1000)
  const [selectedFile, setSelectedFile] = useState(null)
  const [sidebar, setSidebar] = useState(() => window.innerWidth > 720)
  const [draft, setDraft] = useState('')
  const [files, setFiles] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const inputRef = useRef(null)
  const fileRef = useRef(null)
  const endRef = useRef(null)
  const request = useRef(null)
  const dialogRef = useRef(null)

  const session = chats.find(chat => chat.id === active && chat.messages.length)
  const messages = session?.messages ?? empty
  const visibleChats = chats.filter(chat => chat.messages.length && chat.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  const previewFile = files.includes(selectedFile) ? selectedFile : files[0]
  const key = keys[provider]
  const connected = Boolean(key || configured[provider])
  const currentCatalog = catalog?.provider === provider && catalog.key === key && catalog.refresh === refresh ? catalog : null
  const models = currentCatalog?.models ?? empty
  const modelStatus = connected ? currentCatalog?.status ?? 'loading' : 'idle'
  const model = models.includes(selectedModels[provider]) ? selectedModels[provider] : models[0] || ''

  useEffect(() => {
    api('/api/providers').then(r => r.json()).then(setConfigured).catch(() => {})
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    if (connected) {
      const timer = setTimeout(async () => {
        try {
          const result = await api('/api/' + provider + '/models', key, { signal: controller.signal })
          const list = await result.json()
          if (!controller.signal.aborted) {
            setCatalog({ provider, key, refresh, models: list, status: list.length ? 'ready' : 'empty' })
          }
        } catch (failure) {
          if (!controller.signal.aborted) setCatalog({ provider, key, refresh, status: failure.message })
        }
      }, 350)
      return () => { clearTimeout(timer); controller.abort() }
    }
    return () => controller.abort()
  }, [provider, key, connected, refresh])

  useEffect(() => {
    if (settings) dialogRef.current.showModal()
    else dialogRef.current.close()
  }, [settings])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages])

  function navigate(id) {
    setActive(id)
    setDraft('')
    setFiles([])
    setSelectedFile(null)
    setError('')
    if (window.innerWidth <= 720) setSidebar(false)
    inputRef.current?.focus()
  }

  async function attach(event) {
    const selected = Array.from(event.target.files)
    event.target.value = ''
    const available = 12 - files.length
    try {
      if (selected.length > available || [...files, ...selected].reduce((sum, file) => sum + file.size, 0) > 160000) {
        throw new Error('Attach up to 12 text files, with a combined limit of 160 KB.')
      }
      const next = await Promise.all(selected.map(async file => {
        const content = await file.text()
        if (content.includes('\0') || /\uFFFD/.test(content)) throw new Error('Use UTF-8 text files.')
        return { name: file.name, size: file.size, content }
      }))
      setFiles([...files, ...next])
      if (next.length) setSelectedFile(next[0])
      setError('')
    } catch (failure) {
      setError(failure.message)
    }
  }

  async function send(event) {
    event?.preventDefault()
    if (!draft.trim() || request.current) return
    if (!connected) { setSettings(true); return }
    if (modelStatus !== 'ready' || !model) {
      setError('Select an available model before sending.')
      return
    }
    const controller = new AbortController()
    request.current = controller
    const id = active ?? crypto.randomUUID()
    const history = [...messages, { role: 'user', content: draft.trim(), attachments: files.map(f => f.name) }]
    const title = history[0].content.slice(0, 64)
    const snapshot = [...history, { role: 'assistant', content: '', provider, model }]
    function update(content) {
      const chat = { id, title, messages: content }
      setChats(current => current.some(c => c.id === id) ? current.map(c => c.id === id ? chat : c) : [chat, ...current])
    }
    setActive(id)
    setDraft('')
    setError('')
    setBusy(true)
    update(snapshot)
    let reply = ''
    try {
      const response = await api('/api/' + provider + '/chat', key, {
        method: 'POST', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages: history, files }),
      })
      const stream = response.body.pipeThrough(new TextDecoderStream())
      let pending = ''
      let done = false
      for await (const chunk of stream) {
        pending += chunk
        const lines = pending.split('\n')
        pending = lines.pop()
        for (const line of lines) {
          if (!line) continue
          const item = JSON.parse(line)
          if (item.error) throw new Error(item.error)
          if (item.done) done = true
          if (item.delta) reply += item.delta
        }
        update([...history, { ...snapshot.at(-1), content: reply }])
      }
      if (!done || !reply) throw new Error('The provider returned an incomplete response.')
    } catch (failure) {
      update(reply ? [...history, { ...snapshot.at(-1), content: reply }] : history)
      if (!controller.signal.aborted) {
        setError(failure.message)
        if (!reply) {
          update(messages)
          setDraft(history.at(-1).content)
        }
      }
    } finally {
      request.current = null
      setBusy(false)
    }
  }

  return (
    <div className="shell">
      <nav className="rail" aria-label="Workspace">
        <div className="brand-mark" title="VNC DPS"><Terminal size={18} /></div>
        <button className="icon-button" aria-label="Toggle sessions panel" aria-pressed={sidebar} onClick={() => { setSidebar(!sidebar); if (window.innerWidth <= 760) setInspector(false) }}><PanelLeft size={17} /></button>
        <button className="icon-button rail-settings" aria-label="Settings" onClick={() => setSettings(true)}><Settings2 size={17} /></button>
      </nav>
      {sidebar && <aside className="sidebar">
        <div className="sidebar-header"><span>Sessions</span><button className="icon-button" disabled={busy} onClick={() => navigate(null)} aria-label="New session" title="New session"><Plus size={16} /></button></div>
        <label className="search"><Search size={15} /><input type="search" aria-label="Search sessions" placeholder="Search sessions" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <nav aria-label="Sessions" className="chat-list">
          {visibleChats.map(chat => <button key={chat.id} title={chat.title} disabled={busy} className={chat.id === active ? 'current' : ''} onClick={() => navigate(chat.id)}><MessageSquare size={15} /><span>{chat.title}</span></button>)}
          {!visibleChats.length && <p>{query.trim() ? 'No matching sessions.' : 'No sessions yet.'}</p>}
        </nav>
      </aside>}
      <main>
        <header className="top">
          <div className="session-title"><MessageSquare size={16} /><h1>{session?.title || 'New session'}</h1></div>
          <button className="top-settings" onClick={() => setSettings(true)}><Circle size={7} fill="currentColor" className={modelStatus === 'ready' ? 'online' : ''} />{modelStatus === 'ready' ? 'Connected' : 'Connect provider'}</button>
          <button className="icon-button" aria-label="Toggle context panel" aria-pressed={inspector} onClick={() => { setInspector(!inspector); if (window.innerWidth <= 760) setSidebar(false) }}><PanelRight size={17} /></button>
        </header>
        <div className="content">
          {messages.length === 0 ? <section className="welcome">
            <h2>What are you working on?</h2>
            <p>Describe a task or add files for context.</p>
            <div className="suggestions">{suggestions.map(({ icon: Icon, title, prompt }) => <button key={title} onClick={() => { setDraft(prompt); inputRef.current?.focus() }}><Icon size={16} /><span>{title}</span><ArrowRight size={14} className="suggestion-arrow" /></button>)}</div>
          </section> : <section className="conversation" aria-label="Conversation">
            {messages.map((message, index) => <article className={'message ' + message.role} key={index}>
              <div className="message-label">{message.role === 'user' ? 'You' : providers[message.provider]}{message.model && <small>{message.model}</small>}</div>
              {message.attachments?.length > 0 && <div className="message-files">{message.attachments.join(' · ')}</div>}
              {message.role === 'assistant' ? <Suspense fallback={<p>{message.content || 'Generating…'}</p>}><ResponseMarkdown text={message.content || 'Generating…'} /></Suspense> : <p>{message.content}</p>}
            </article>)}
            <div ref={endRef} />
          </section>}
          <div className="composer-wrap">
            <form className="composer" onSubmit={send}>
              {files.length > 0 && <div className="attachments">{files.map((file, i) => <button type="button" disabled={busy} key={i} onClick={() => setFiles(current => current.filter((_, n) => n !== i))} aria-label={'Remove ' + file.name}><FileCode2 size={14} />{file.name}<X size={12} /></button>)}</div>}
              <textarea ref={inputRef} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) send(event) }} placeholder="Describe a task or ask a question…" aria-label="Message" rows={2} maxLength={30000} />
              <div className="composer-tools">
                <input ref={fileRef} type="file" multiple hidden onChange={attach} />
                <button className="icon-button attach" type="button" disabled={busy} aria-label="Attach files" title="Attach files" onClick={() => fileRef.current.click()}><Paperclip size={16} /></button>
                <label className="selector provider"><span className="provider-dot" /><select aria-label="Provider" value={provider} disabled={busy} onChange={event => { setProvider(event.target.value); setError('') }}><option value="deepseek">DeepSeek</option><option value="venice">Venice AI</option></select><ChevronDown size={13} /></label>
                {connected && <label className="selector model"><select aria-label="Model" value={model} disabled={busy || !models.length} onChange={event => setSelectedModels({ ...selectedModels, [provider]: event.target.value })}>{models.length ? models.map(name => <option key={name}>{name}</option>) : <option value="">{modelStatus === 'loading' ? 'Loading models…' : 'No models available'}</option>}</select><ChevronDown size={13} /></label>}
                {busy ? <button className="send" type="button" aria-label="Stop response" onClick={() => request.current?.abort()}><Square size={15} /></button> : <button className="send" type="submit" disabled={!draft.trim()} aria-label="Send message"><ArrowUp size={19} /></button>}
              </div>
            </form>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="composer-footer"><span>Enter to send · Shift + Enter for a new line</span><span>{files.length ? 'Files are sent to the selected provider.' : 'Sessions reset on reload.'}</span></div>
          </div>
        </div>
      </main>
      {inspector && <aside className="inspector" aria-label="Context files">
        <div className="inspector-header"><FileCode2 size={16} /><h2>Context files</h2><button className="icon-button" aria-label="Close context panel" onClick={() => setInspector(false)}><X size={15} /></button></div>
        <div className="file-list">
          {files.length ? files.map((file, index) => <button key={index} className={file === previewFile ? 'current' : ''} onClick={() => setSelectedFile(file)}><FileCode2 size={15} /><span>{file.name}</span></button>) : <p>Attach source files or text to give the model context.</p>}
        </div>
        {previewFile && <div className="file-preview"><h3>{previewFile.name}</h3><pre tabIndex={0}>{previewFile.content || 'Empty file'}</pre></div>}
        <div className="inspector-footer"><button className="attach-action" disabled={busy} onClick={() => fileRef.current.click()}><Plus size={16} /> Add files</button></div>
      </aside>}
      <dialog ref={dialogRef} onClose={() => setSettings(false)}>
        <div className="modal-heading"><h2>Provider settings</h2><button className="icon-button" onClick={() => setSettings(false)} aria-label="Close settings"><X size={20} /></button></div>
        <p>Enter an API key to load available models. Keys entered here are cleared on reload.</p>
        {Object.entries(providers).map(([id, name]) => <label className="key-field" key={id}><span>{name}{configured[id] && <small><Check size={13} /> Configured on server</small>}</span><input type="password" autoComplete="off" spellCheck={false} value={keys[id] || ''} placeholder="API key" onChange={e => setKeys({ ...keys, [id]: e.target.value.trim() })} /></label>)}
        <p className="connection-status" aria-live="polite">{providers[provider]} · {({ ready: 'Connected', idle: 'Add an API key', loading: 'Loading models…', empty: 'No text models available' })[modelStatus] || modelStatus}</p>
        <div className="modal-actions"><button onClick={() => setRefresh(refresh + 1)}>Reconnect</button><button className="primary" onClick={() => setSettings(false)}>Done</button></div>
      </dialog>
    </div>
  )
}

export default App
