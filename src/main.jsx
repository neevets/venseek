import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './index.css'
import App from './App.jsx'
import { conversationPreview } from './conversationPreview.js'

const showPreview = new URLSearchParams(window.location.search).get('preview') === 'conversation'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App initialSession={showPreview ? conversationPreview : null} />
  </StrictMode>,
)
