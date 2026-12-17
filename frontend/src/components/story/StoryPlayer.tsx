import { useEffect, useRef, useState } from 'react'
import { stopReadingAudio } from '../../audio/readingAudio'

type Props = { youtubeId: string; title: string; sourceUrl: string; onEnded: () => void }
export function StoryPlayer({ youtubeId, title, sourceUrl, onEnded }: Props) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [error, setError] = useState(false)
  const [ready, setReady] = useState(false)
  const callback = useRef(onEnded)
  useEffect(() => { callback.current = onEnded }, [onEnded])
  useEffect(() => {
    stopReadingAudio()
    const receive = (event: MessageEvent) => {
      if (event.origin !== 'https://www.youtube-nocookie.com' || event.source !== frame.current?.contentWindow) return
      let data: { event?: string; info?: unknown }
      try { data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data } catch { return }
      if (!data || typeof data !== 'object') return
      if (data.event === 'onReady') setReady(true)
      if (data.event === 'onError') setError(true)
      if (data.event === 'onStateChange') {
        if (data.info === 0) callback.current()
        if (data.info === 1) { stopReadingAudio(); setReady(true) }
      }
    }
    window.addEventListener('message', receive)
    return () => { window.removeEventListener('message', receive); stopReadingAudio() }
  }, [youtubeId])
  const listen = () => {
    const target = frame.current?.contentWindow
    if (!target) return
    target.postMessage(JSON.stringify({ event: 'listening', id: youtubeId }), 'https://www.youtube-nocookie.com')
    for (const event of ['onReady','onStateChange','onError'])
      target.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: [event] }), 'https://www.youtube-nocookie.com')
  }
  const valid = /^[A-Za-z0-9_-]{11}$/.test(youtubeId)
  return <section className="story-player" aria-label={'Video ' + title}>
    {!error && valid ? <div className="story-video-frame"><iframe ref={frame} title={title}
      src={'https://www.youtube-nocookie.com/embed/' + youtubeId + '?autoplay=0&playsinline=1&rel=0&enablejsapi=1&origin=' + encodeURIComponent(window.location.origin)}
      allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin" allowFullScreen onLoad={listen} onError={() => setError(true)} /></div>
      : <div className="story-video-unavailable" role="status"><span aria-hidden="true">🎞️</span><h2>Video chưa phát được ở đây</h2><p>Mình có thể cùng ba mẹ mở video trên YouTube.</p></div>}
    <div className="story-player-help"><p>{error ? 'YouTube có thể hạn chế nhúng hoặc kết nối đang gián đoạn.' : ready ? 'Con tự bấm phát và cùng ba mẹ xem nhé.' : 'Nếu video bị chặn hoặc không tải, dùng nút mở YouTube bên cạnh nhé.'}</p>
      <a className="story-button story-button-soft" href={sourceUrl} target="_blank" rel="noopener noreferrer">Mở trên YouTube ↗</a>
      {!error && <button type="button" className="story-text-button" onClick={() => setError(true)}>Video không phát được</button>}
    </div>
  </section>
}
