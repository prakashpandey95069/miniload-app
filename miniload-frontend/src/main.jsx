import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Tier 1 Google Maps Platform quota & auth listener
window.gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'))
}
const origConsoleError = console.error
console.error = (...args) => {
  origConsoleError.apply(console, args)
  const msg = args.map((a) => String(a)).join(' ')
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'))
  }
}

// Auto-refresh once when an updated PWA service worker activates
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  let hasReloadedForSw = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hasReloadedForSw) return
    hasReloadedForSw = true
    window.location.reload()
  })
  navigator.serviceWorker.getRegistrations?.().then((regs) => {
    regs.forEach((reg) => {
      reg.update().catch(() => {})
    })
  }).catch(() => {})
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
