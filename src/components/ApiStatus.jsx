import { useEffect, useState } from 'react'
import { getHealth } from '../services/api.js'

const STATUS_STYLES = {
  checking: { dot: 'bg-slate-400', label: 'Checking API…' },
  // Free hosting puts the API to sleep when idle; waking it can take ~1 minute.
  waking: { dot: 'animate-pulse bg-amber-500', label: 'Waking up the API (free hosting, up to a minute)…' },
  online: { dot: 'bg-emerald-500', label: 'API online' },
  offline: { dot: 'bg-red-500', label: 'API offline' },
}

// Small indicator that calls the backend's /health endpoint, to confirm the
// frontend can reach the API (correct URL in .env and CORS set up).
export default function ApiStatus() {
  // useState holds data that, when changed, re-renders the component.
  const [status, setStatus] = useState('checking')

  // useEffect runs side effects (like network requests) AFTER render.
  // The empty dependency array [] means "run once when the component mounts".
  useEffect(() => {
    let ignore = false

    // If the check is still running after 3 seconds, the server is probably
    // waking up: say so instead of leaving users wondering.
    const slowTimer = setTimeout(() => !ignore && setStatus('waking'), 3000)

    getHealth()
      .then(() => !ignore && setStatus('online'))
      .catch(() => !ignore && setStatus('offline'))
      .finally(() => clearTimeout(slowTimer))

    // Cleanup: if the component unmounts before the request finishes, skip
    // the state update for this (now outdated) request.
    return () => {
      ignore = true
      clearTimeout(slowTimer)
    }
  }, [])

  const { dot, label } = STATUS_STYLES[status]

  return (
    <span className="inline-flex items-center gap-2" role="status">
      <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
      {label}
    </span>
  )
}
