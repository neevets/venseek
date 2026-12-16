import { useEffect, useLayoutEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

const storageKey = 'vnc-dps-theme'
const system = window.matchMedia('(prefers-color-scheme: dark)')

function savedTheme(): 'dark' | 'light' | null {
  try {
    const value = localStorage.getItem(storageKey)
    if (value === 'dark' || value === 'light') return value
  } catch {
    // The theme can still be changed when browser storage is disabled.
  }
  return null
}

export default function ThemeToggle() {
  const [preference, setPreference] = useState<'dark' | 'light' | null>(savedTheme)
  const [systemDark, setSystemDark] = useState(system.matches)
  const dark = preference ? preference === 'dark' : systemDark

  useEffect(() => {
    const sync = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    system.addEventListener('change', sync)
    return () => system.removeEventListener('change', sync)
  }, [])

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    (document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null)!.content = dark ? '#000000' : '#ffffff'
  }, [dark])

  function toggle() {
    const next: 'dark' | 'light' = dark ? 'light' : 'dark'
    setPreference(next)
    try { localStorage.setItem(storageKey, next) } catch { /* Session-only preference. */ }
  }

  return <button type="button" className="icon-button" aria-label="Dark mode" aria-pressed={dark}
    title={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={toggle}>
    {dark ? <Sun size={16} /> : <Moon size={16} />}
  </button>
}
