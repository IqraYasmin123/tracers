import { useEffect, useState } from 'react'
import { checkHealth } from '../../api/client'

export default function Topbar({ title }) {
  const [backendStatus, setBackendStatus] = useState('checking')

  useEffect(() => {
    let cancelled = false
    checkHealth()
      .then(() => {
        if (!cancelled) setBackendStatus('online')
      })
      .catch(() => {
        if (!cancelled) setBackendStatus('offline')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const statusConfig = {
    checking: {
      dot: 'bg-muted',
      pill: 'border-hairline bg-panel text-muted',
      label: 'Checking…',
    },
    online: {
      dot: 'bg-verdict-clean animate-pulse',
      pill: 'border-verdict-clean/30 bg-verdict-clean/10 text-verdict-clean',
      label: 'AI engine online',
    },
    offline: {
      dot: 'bg-verdict-adversarial',
      pill: 'border-verdict-adversarial/30 bg-verdict-adversarial/10 text-verdict-adversarial',
      label: 'AI engine offline',
    },
  }[backendStatus]

  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-hairline bg-void/85 px-6 backdrop-blur-md">
      <div className="flex items-center gap-3">
        <h1 className="font-sans text-lg font-semibold tracking-tight text-ink">{title}</h1>
      </div>
      <div
        className={`flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs ${statusConfig.pill}`}
      >
        <span className={`h-2 w-2 rounded-full ${statusConfig.dot}`} aria-hidden="true" />
        {statusConfig.label}
      </div>
    </header>
  )
}
