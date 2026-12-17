import { useCallback, useLayoutEffect, useRef, useState } from 'react'

export type RecorderState = 'idle' | 'requesting' | 'recording' | 'ready' | 'error'
const MAX_BYTES = 10 * 1024 * 1024
const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/ogg;codecs=opus', 'audio/webm']

export function useAudioRecorder(maxSeconds = 30) {
  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const chunks = useRef<Blob[]>([])
  const generation = useRef(0)
  const mounted = useRef(true)
  const startedAt = useRef(0)
  const pending = useRef(false)
  const objectUrl = useRef<string | null>(null)
  const [state, setState] = useState<RecorderState>('idle')
  const [audio, setAudio] = useState<Blob | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [seconds, setSeconds] = useState(0)
  const [notice, setNotice] = useState('')

  const publish = useCallback((blob: Blob | null) => {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    objectUrl.current = blob ? URL.createObjectURL(blob) : null
    setAudio(blob)
    setUrl(objectUrl.current)
  }, [])

  const release = useCallback(() => {
    stream.current?.getTracks().forEach((track) => track.stop())
    stream.current = null
    if (timer.current !== null) clearInterval(timer.current)
    timer.current = null
  }, [])

  const stop = useCallback(() => {
    if (recorder.current?.state === 'recording') recorder.current.stop()
    release()
  }, [release])

  const reset = useCallback(() => {
    generation.current++
    pending.current = false
    const current = recorder.current
    if (current) {
      current.onstop = null
      current.ondataavailable = null
      if (current.state !== 'inactive') current.stop()
    }
    recorder.current = null
    release()
    publish(null)
    setState('idle')
    setSeconds(0)
    setError('')
    setNotice('')
  }, [publish, release])

  const start = useCallback(async () => {
    if (pending.current || recorder.current?.state === 'recording') return
    reset()
    const request = ++generation.current
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setState('error')
      setError('Trình duyệt chưa hỗ trợ ghi âm. Ba mẹ có thể chọn một bản ghi có sẵn.')
      return
    }
    pending.current = true
    setState('requesting')
    try {
      const source = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false })
      if (!mounted.current || request !== generation.current || document.hidden) {
        source.getTracks().forEach((track) => track.stop())
        if (mounted.current && request === generation.current) setState('idle')
        return
      }
      stream.current = source
      const mime = TYPES.find((type) => MediaRecorder.isTypeSupported(type))
      if (!mime) throw new Error('UNSUPPORTED_RECORDER')
      const next = new MediaRecorder(source, { mimeType: mime })
      recorder.current = next
      chunks.current = []
      let size = 0
      next.ondataavailable = (event) => {
        if (request !== generation.current || !event.data.size) return
        size += event.data.size
        if (size > MAX_BYTES) {
          generation.current++
          stop()
          setState('error')
          setError('Bản ghi vượt 10 MiB. Bé thử ghi ngắn hơn nhé.')
          return
        }
        chunks.current.push(event.data)
      }
      next.onerror = () => {
        if (request !== generation.current) return
        generation.current++
        stop()
        setState('error')
        setError('Không ghi được âm thanh. Ba mẹ kiểm tra micro rồi thử lại nhé.')
      }
      next.onstop = () => {
        release()
        if (!mounted.current || request !== generation.current) return
        recorder.current = null
        const elapsed = Math.min(maxSeconds, (performance.now() - startedAt.current) / 1000)
        setSeconds(elapsed)
        const blob = new Blob(chunks.current, { type: next.mimeType || mime })
        if (!blob.size || elapsed < 0.25) {
          setState('error')
          setError('Bản ghi quá ngắn hoặc chưa có dữ liệu. Bé đọc rồi thử lại nhé.')
          return
        }
        publish(blob)
        setState('ready')
      }
      startedAt.current = performance.now()
      next.start(200)
      setState('recording')
      timer.current = setInterval(() => {
        const elapsed = (performance.now() - startedAt.current) / 1000
        setSeconds(Math.min(maxSeconds, elapsed))
        if (elapsed >= maxSeconds - 0.1) {
          setNotice('Đã tự dừng ở giới hạn 30 giây. Bé nghe lại và chỉ gửi phần đã ghi; có thể chia bài dài thành nhiều lần.')
          stop()
        }
      }, 100)
    } catch (cause) {
      if (!mounted.current || request !== generation.current) return
      release()
      setState('error')
      const name = cause instanceof DOMException ? cause.name : ''
      setError(name === 'NotAllowedError' || name === 'SecurityError'
        ? 'Chưa được phép dùng micro. Ba mẹ mở quyền micro ở biểu tượng cạnh địa chỉ web nhé.'
        : name === 'NotFoundError' || name === 'OverconstrainedError'
          ? 'Không tìm thấy micro phù hợp. Ba mẹ kết nối micro hoặc chọn file ghi âm có sẵn nhé.'
          : name === 'NotReadableError'
            ? 'Micro đang bận hoặc chưa dùng được. Ba mẹ đóng ứng dụng đang dùng micro rồi thử lại nhé.'
            : cause instanceof Error && cause.message === 'UNSUPPORTED_RECORDER'
              ? 'Trình duyệt chưa ghi được định dạng audio phù hợp. Ba mẹ thử Chrome hoặc Safari mới, hoặc chọn file có sẵn.'
              : 'Chưa mở được micro. Ba mẹ kiểm tra thiết bị hoặc chọn file ghi âm có sẵn nhé.')
    } finally {
      if (request === generation.current) pending.current = false
    }
  }, [maxSeconds, publish, release, reset, stop])

  const selectFile = useCallback((file: File) => {
    reset()
    if (!file.size || file.size > MAX_BYTES) {
      setState('error')
      setError(!file.size ? 'File chưa có âm thanh.' : 'Bản ghi âm tối đa 10 MiB.')
      return
    }
    const extension = file.name.split('.').pop()?.toLowerCase()
    const fallback: Record<string, string> = { wav: 'audio/wav', webm: 'audio/webm', ogg: 'audio/ogg', mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', flac: 'audio/flac' }
    const type = file.type || fallback[extension ?? '']
    if (!type || !Object.values(fallback).includes(type.split(';')[0]) && !['audio/x-wav', 'audio/x-flac', 'audio/x-m4a'].includes(type)) {
      setState('error')
      setError('Chọn file WAV, WebM, Ogg, MP3, FLAC hoặc M4A có lời nói nhé.')
      return
    }
    publish(file.type ? file : new Blob([file], { type }))
    setState('ready')
  }, [publish, reset])

  const invalidate = useCallback(() => {
    generation.current++
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    objectUrl.current = null
  }, [])

  const cancelPending = useCallback(() => {
    if (!pending.current) return
    generation.current++
    pending.current = false
    setState('idle')
  }, [])

  useLayoutEffect(() => {
    mounted.current = true
    const hidden = () => { if (document.hidden) { cancelPending(); stop() } }
    document.addEventListener('visibilitychange', hidden)
    return () => {
      mounted.current = false
      invalidate()
      pending.current = false
      if (recorder.current) {
        recorder.current.onstop = null
        recorder.current.ondataavailable = null
        if (recorder.current.state !== 'inactive') recorder.current.stop()
      }
      release()
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [cancelPending, invalidate, release, stop])

  return { state, audio, url, error, notice, seconds, start, stop, reset, selectFile }
}
