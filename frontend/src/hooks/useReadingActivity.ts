import { useEffect } from 'react'
import { api } from '../api/client'

/** Measure visible, recently interactive reading sessions; never award points for time. */
export function useReadingActivity(studentId: number | null, domain: 'reading' | 'learning' = 'reading') {
  useEffect(() => {
    if (!studentId) return
    let sessionId = crypto.randomUUID()
    let recentInteraction = Date.now()
    let active = false
    let stopped = false
    let queue: Promise<unknown> = Promise.resolve()
    const send = (event: 'START' | 'PULSE' | 'END') => {
      const eventSessionId = sessionId
      queue = queue.catch(() => undefined).then(() => api.post(
        `/${domain}/students/${studentId}/activity`, { sessionId: eventSessionId, event }, { timeout: 8000 },
      )).catch(() => { if (!stopped) active = false })
    }
    const update = () => {
      if (stopped) return
      const engaged = !document.hidden && Date.now() - recentInteraction < 60000
      if (engaged) {
        if (!active) sessionId = crypto.randomUUID()
        send(active ? 'PULSE' : 'START')
        active = true
      } else if (active) {
        send('END')
        active = false
      }
    }
    const interact = () => { recentInteraction = Date.now(); if (!active) update() }
    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const
    for (const event of events) window.addEventListener(event, interact, { passive: true })
    document.addEventListener('visibilitychange', update)
    update()
    const timer = window.setInterval(update, 15000)
    return () => {
      stopped = true
      clearInterval(timer)
      for (const event of events) window.removeEventListener(event, interact)
      document.removeEventListener('visibilitychange', update)
      if (active) send('END')
    }
  }, [domain, studentId])
}
