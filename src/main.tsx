import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import { App } from './App'
import { dir, lang } from './lib/i18n'
import './styles.css'

// The interface language (the mushaf and the texts of the Quran and hadith stay right to left, see styles.css).
document.documentElement.lang = lang
document.documentElement.dir = dir

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (!Capacitor.isNativePlatform()) {
  // Ask the browser not to evict bookmarks and the offline copy, then install the service worker.
  navigator.storage?.persist?.().catch(() => {})
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }))
}
