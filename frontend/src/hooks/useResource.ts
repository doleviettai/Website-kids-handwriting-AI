import { useCallback, useEffect, useRef, useState } from 'react'
import { api, apiError } from '../api/client'

export function useResource<T>(url: string | null, identity = '') {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{
    key: string
    data: T | null
    error: string | null
  }>({ key: '', data: null, error: null })
  const key = url === null ? null : `${identity}:${url}:${revision}`
  const latestRef = useRef<{ url: string | null; key: string | null }>({
    url,
    key,
  })
  const bgAbortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    latestRef.current = { url, key }
  }, [url, key])

  useEffect(() => {
    bgAbortRef.current?.abort()
    bgAbortRef.current = null
    if (url === null || key === null) return
    const controller = new AbortController()
    api
      .get<T>(url, { signal: controller.signal })
      .then((response) => {
        if (!controller.signal.aborted)
          setResult({ key, data: response.data, error: null })
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setResult({ key, data: null, error: apiError(error) })
      })
    return () => controller.abort()
  }, [url, key])

  useEffect(() => {
    return () => {
      bgAbortRef.current?.abort()
    }
  }, [])

  const reload = useCallback(() => {
    setRevision((v) => v + 1)
  }, [])

  const refresh = useCallback(() => {
    const { url: activeUrl, key: activeKey } = latestRef.current
    if (activeUrl === null || activeKey === null) return
    bgAbortRef.current?.abort()
    const controller = new AbortController()
    bgAbortRef.current = controller
    api
      .get<T>(activeUrl, { signal: controller.signal })
      .then((response) => {
        if (
          !controller.signal.aborted &&
          latestRef.current.key === activeKey
        ) {
          setResult({ key: activeKey, data: response.data, error: null })
        }
      })
      .catch(() => {
        /* Keep existing data on silent background refresh errors. */
      })
  }, [])

  const current = key !== null && result.key === key
  return {
    data: current ? result.data : null,
    error: current ? result.error : null,
    loading: key !== null && !current,
    reload,
    refresh,
  }
}
