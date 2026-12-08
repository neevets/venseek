import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUp, Bug, Check, ChevronDown, Circle, CodeXml, FileCode2, GitPullRequest, MessageSquare, PanelLeft, PanelRight, Paperclip, Plus, Search, Settings2, Square, Terminal, X } from 'lucide-react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import './App.css'

const empty = []
const providers = { deepseek: 'DeepSeek', venice: 'Venice AI' }
const suggestions = [
  { icon: CodeXml, title: 'Explicar código', prompt: 'Explica cómo funciona el código adjunto y señala sus partes clave.' },
  { icon: Bug, title: 'Depurar un error', prompt: 'Ayúdame a diagnosticar este error. El comportamiento esperado es: ' },
  { icon: GitPullRequest, title: 'Revisar cambios', prompt: 'Revisa estos cambios y prioriza errores, regresiones y casos límite.' },
]

async function api(url, key, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...(key ? { 'x-provider-key': key } : {}), ...options.headers },
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(data.error || 'No se pudo completar la solicitud.')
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
        throw new Error('Puedes adjuntar hasta 12 archivos de texto y 160 KB en total.')
      }
      const next = await Promise.all(selected.map(async file => {
        const content = await file.text()
        if (content.includes('\0') || /\uFFFD/.test(content)) throw new Error('Usa archivos de texto UTF-8.')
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
      setError('Selecciona un modelo disponible antes de enviar.')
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
      if (!done || !reply) throw new Error('El proveedor no devolvió una respuesta completa.')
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
      <nav className="rail" aria-label="Espacio de trabajo">
        <div className="brand-mark" title="VNC DPS"><Terminal size={18} /></div>
        <button className="icon-button" aria-label="Mostrar u ocultar sesiones" aria-pressed={sidebar} onClick={() => { setSidebar(!sidebar); if (window.innerWidth <= 760) setInspector(false) }}><PanelLeft size={17} /></button>
        <button className="icon-button rail-settings" aria-label="Ajustes" onClick={() => setSettings(true)}><Settings2 size={17} /></button>
      </nav>
      {sidebar && <aside className="sidebar">
        <div className="sidebar-header"><span>VNC DPS</span><button className="icon-button" disabled={busy} onClick={() => navigate(null)} aria-label="Nueva sesión" title="Nueva sesión"><Plus size={17} /></button></div>
        <label className="search"><Search size={15} /><input type="search" aria-label="Buscar sesiones" placeholder="Buscar sesiones" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <nav aria-label="Sesiones" className="chat-list">
          {visibleChats.map(chat => <button key={chat.id} title={chat.title} disabled={busy} className={chat.id === active ? 'current' : ''} onClick={() => navigate(chat.id)}><MessageSquare size={15} /><span>{chat.title}</span></button>)}
          {!visibleChats.length && <p>{query.trim() ? 'No hay coincidencias.' : 'Todavía no hay sesiones.'}</p>}
        </nav>
        <div className="session-footer">Historial de esta pestaña</div>
      </aside>}
      <main>
        <header className="top">
          <div className="session-title"><MessageSquare size={16} /><h1>{session?.title || 'Nueva sesión'}</h1></div>
          <button className="top-settings" onClick={() => setSettings(true)}><Circle size={7} fill="currentColor" className={modelStatus === 'ready' ? 'online' : ''} />{modelStatus === 'ready' ? 'API conectada' : 'Configurar API'}</button>
          <button className="icon-button" aria-label="Mostrar u ocultar archivos" aria-pressed={inspector} onClick={() => { setInspector(!inspector); if (window.innerWidth <= 760) setSidebar(false) }}><PanelRight size={17} /></button>
        </header>
        <div className="content">
          {messages.length === 0 ? <section className="welcome">
            <h2>¿En qué estás trabajando?</h2>
            <p>Escribe una tarea o adjunta un archivo para empezar.</p>
            <div className="suggestions">{suggestions.map(({ icon: Icon, title, prompt }) => <button key={title} onClick={() => { setDraft(prompt); inputRef.current?.focus() }}><Icon size={16} /><span>{title}</span><ArrowRight size={14} /></button>)}</div>
          </section> : <section className="conversation" aria-label="Conversación">
            {messages.map((message, index) => <article className={'message ' + message.role} key={index}>
              <div className="message-label">{message.role === 'user' ? 'Tú' : providers[message.provider]}{message.model && <small>{message.model}</small>}</div>
              {message.attachments?.length > 0 && <div className="message-files">{message.attachments.join(' · ')}</div>}
              {message.role === 'assistant' ? <Markdown remarkPlugins={[remarkGfm]}>{message.content || 'Generando respuesta…'}</Markdown> : <p>{message.content}</p>}
            </article>)}
            <div ref={endRef} />
          </section>}
          <div className="composer-wrap">
            <form className="composer" onSubmit={send}>
              {files.length > 0 && <div className="attachments">{files.map((file, i) => <button type="button" disabled={busy} key={i} onClick={() => setFiles(current => current.filter((_, n) => n !== i))} aria-label={'Quitar ' + file.name}><FileCode2 size={14} />{file.name}<X size={12} /></button>)}</div>}
              <textarea ref={inputRef} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) send(event) }} placeholder="¿En qué estás trabajando?" aria-label="Mensaje" rows={2} maxLength={30000} />
              <div className="composer-tools">
                <input ref={fileRef} type="file" multiple hidden onChange={attach} />
                <button className="icon-button attach" type="button" disabled={busy} aria-label="Adjuntar archivos" title="Adjuntar archivos" onClick={() => fileRef.current.click()}><Paperclip size={16} /></button>
                <label className="selector provider"><span className="provider-dot" /><select aria-label="Proveedor" value={provider} disabled={busy} onChange={event => { setProvider(event.target.value); setError('') }}><option value="deepseek">DeepSeek</option><option value="venice">Venice AI</option></select><ChevronDown size={13} /></label>
                {connected && <label className="selector model"><select aria-label="Modelo" value={model} disabled={busy || !models.length} onChange={event => setSelectedModels({ ...selectedModels, [provider]: event.target.value })}>{models.length ? models.map(name => <option key={name}>{name}</option>) : <option value="">{modelStatus === 'loading' ? 'Cargando modelos…' : 'Sin modelos'}</option>}</select><ChevronDown size={13} /></label>}
                {busy ? <button className="send" type="button" aria-label="Detener respuesta" onClick={() => request.current?.abort()}><Square size={15} /></button> : <button className="send" type="submit" disabled={!draft.trim()} aria-label="Enviar mensaje"><ArrowUp size={19} /></button>}
              </div>
            </form>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="composer-footer"><span>Enter para enviar · Shift + Enter para nueva línea</span><span>{files.length ? 'Los adjuntos se envían al proveedor seleccionado.' : 'Las sesiones se conservan hasta recargar.'}</span></div>
          </div>
        </div>
      </main>
      {inspector && <aside className="inspector" aria-label="Archivos de contexto">
        <div className="inspector-header"><FileCode2 size={16} /><h2>Archivos de contexto</h2><button className="icon-button" aria-label="Cerrar panel de archivos" onClick={() => setInspector(false)}><X size={15} /></button></div>
        <div className="file-list">
          {files.length ? files.map((file, index) => <button key={index} className={file === previewFile ? 'current' : ''} onClick={() => setSelectedFile(file)}><FileCode2 size={15} /><span>{file.name}</span></button>) : <p>Añade código o archivos de texto para incluirlos en la conversación.</p>}
        </div>
        {previewFile && <div className="file-preview"><h3>{previewFile.name}</h3><pre tabIndex={0}>{previewFile.content || 'Archivo vacío'}</pre></div>}
        <div className="inspector-footer"><button className="attach-action" disabled={busy} onClick={() => fileRef.current.click()}><Plus size={16} /> Añadir archivos</button></div>
      </aside>}
      <dialog ref={dialogRef} onClose={() => setSettings(false)}>
        <div className="modal-heading"><h2>Proveedores de IA</h2><button className="icon-button" onClick={() => setSettings(false)} aria-label="Cerrar ajustes"><X size={20} /></button></div>
        <p>Introduce tu clave API para cargar los modelos disponibles. Las claves introducidas se conservan en memoria hasta recargar.</p>
        {Object.entries(providers).map(([id, name]) => <label className="key-field" key={id}><span>{name}{configured[id] && <small><Check size={13} /> Configurado en servidor</small>}</span><input type="password" autoComplete="off" spellCheck={false} value={keys[id] || ''} placeholder="Clave API" onChange={e => setKeys({ ...keys, [id]: e.target.value.trim() })} /></label>)}
        <p className="connection-status" aria-live="polite">{providers[provider]} · {({ ready: 'Conectado', idle: 'Añade una clave API', loading: 'Cargando modelos…', empty: 'No hay modelos de texto disponibles' })[modelStatus] || modelStatus}</p>
        <div className="modal-actions"><button onClick={() => setRefresh(refresh + 1)}>Volver a conectar</button><button className="primary" onClick={() => setSettings(false)}>Listo</button></div>
      </dialog>
    </div>
  )
}

export default App
