import { useEffect, useLayoutEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

type Theme = 'dark' | 'light'

const storageKey = 'vnc-dps-theme'
const system = window.matchMedia('(prefers-color-scheme: dark)')

function savedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(storageKey)
    if (value === 'dark' || value === 'light') return value
  } catch {
    /* ignore */
  }
  return null
}

export default function ThemeToggle() {
  const [preference, setPreference] = useState<Theme | null>(savedTheme)
  const [systemDark, setSystemDark] = useState(system.matches)
  const dark = preference ? preference === 'dark' : systemDark

  useEffect(() => {
    const sync = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    system.addEventListener('change', sync)
    return () => system.removeEventListener('change', sync)
  }, [])

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = dark ? '#000000' : '#ffffff'
  }, [dark])

  function toggle() {
    const next: Theme = dark ? 'light' : 'dark'
    setPreference(next)
    try { localStorage.setItem(storageKey, next) } catch { /* ignore */ }
  }

  return (
    <button type="button" className="icon-button" aria-label="Dark mode" aria-pressed={dark}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={toggle}>
      {dark ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  )
}
