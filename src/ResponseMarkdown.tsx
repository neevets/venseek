import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import Markdown, { type ExtraProps } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import 'highlight.js/styles/github.css'

type PreProps = React.ComponentPropsWithoutRef<'pre'> & ExtraProps

function CodeBlock({ node, children }: PreProps) {
  const block = useRef<HTMLPreElement>(null)
  const [copyStatus, setCopyStatus] = useState('')
  const firstChild = node?.children[0] as { properties?: { className?: string[] } } | undefined
  const classes = firstChild?.properties?.className ?? []
  const language = classes.find((name: string) => name.startsWith('language-'))?.slice(9) || 'Code'

  useEffect(() => {
    if (!copyStatus) return
    const timer = setTimeout(() => setCopyStatus(''), 1800)
    return () => clearTimeout(timer)
  }, [copyStatus])

  async function copy() {
    try {
      await navigator.clipboard.writeText(block.current?.textContent ?? '')
      setCopyStatus('Copied')
    } catch {
      setCopyStatus('Copy failed')
    }
  }

  return <div className="code-block">
    <div className="code-toolbar"><span>{language}</span><button type="button" onClick={copy} aria-label="Copy code">{copyStatus === 'Copied' ? <Check size={13} /> : <Copy size={13} />}<span aria-live="polite">{copyStatus || 'Copy'}</span></button></div>
    <pre ref={block} tabIndex={0}>{children}</pre>
  </div>
}

const markdownComponents = { pre: CodeBlock }

export default function ResponseMarkdown({ text }: { text: string }) {
  return <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={markdownComponents}>{text}</Markdown>
}
