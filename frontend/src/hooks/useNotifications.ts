import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'
import type { UnreadCount } from '../api/types'

export function useNotifications(enabled: boolean, routeKey: string) {
  const [unreadCount, setUnreadCount] = useState(0)

  const refresh = useCallback(() => {
    if (!enabled) return
    void api
      .get<UnreadCount>('/notifications/unread-count')
      .then((res) => setUnreadCount(res.data.unreadCount))
      .catch(() => {
        /* Ignore background polling errors. */
      })
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    let active = true
    const fetchCount = () => {
      void api
        .get<UnreadCount>('/notifications/unread-count')
        .then((res) => {
          if (active) setUnreadCount(res.data.unreadCount)
        })
        .catch(() => {})
    }
    fetchCount()
    const onFocus = () => fetchCount()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') fetchCount()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') fetchCount()
    }, 15000)
    return () => {
      active = false
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
      window.clearInterval(timer)
    }
  }, [enabled, routeKey])

  return { unreadCount: enabled ? unreadCount : 0, refresh, setUnreadCount }
}
