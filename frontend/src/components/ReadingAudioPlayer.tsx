import { useReadingAudio } from '../hooks/useReadingAudio'
import './ReadingAudioPlayer.css'

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

export function ReadingAudioPlayer() {
  const audio = useReadingAudio()
  return <section className="nx-audio-player" aria-label="Điều khiển giọng đọc" data-testid="reading-audio-player">
    <div className="nx-audio-title"><span aria-hidden="true">♫</span><div><strong>{audio.text || 'Nghe chậm, đọc rõ cùng Pip'}</strong><small>{audio.status === 'loading' ? 'Đang tải âm thanh…' : audio.status === 'ended' ? 'Đã nghe hết bản đọc' : audio.status === 'paused' ? 'Đang tạm dừng' : audio.status === 'playing' ? 'Đang phát' : 'Chọn nút loa trong bài để nghe mẫu'}</small></div></div>
    <div className="nx-audio-actions">
      <button type="button" onClick={() => void audio.replay()} disabled={!audio.text || audio.kind === 'recording'} aria-label="Nghe lại từ đầu">↺<span>Nghe lại</span></button>
      {audio.status === 'paused' ? <button type="button" onClick={() => void audio.resume()} aria-label="Tiếp tục âm thanh">▶<span>Tiếp tục</span></button> : <button type="button" onClick={audio.pause} disabled={audio.status !== 'playing'} aria-label="Tạm dừng âm thanh">Ⅱ<span>Tạm dừng</span></button>}
      <button type="button" onClick={audio.stopAll} disabled={audio.status === 'idle'} aria-label="Dừng âm thanh">■<span>Dừng</span></button>
      <label>Tốc độ<select aria-label="Tốc độ đọc" value={audio.rate} onChange={(event) => audio.setRate(Number(event.target.value))}>{[0.75, 0.85, 0.88, 0.9, 1, 1.1].map((rate) => <option key={rate} value={rate}>{rate.toLocaleString('vi-VN')}×{rate === 0.88 ? ' · dịu nhẹ' : ''}</option>)}</select></label>
    </div>
    {audio.text && <div className="nx-audio-progress">{audio.duration ? <><span>{clock(audio.position)}</span><input type="range" aria-label="Tiến độ âm thanh" min="0" max={audio.duration} step="0.05" value={Math.min(audio.duration, audio.position)} onChange={(event) => audio.seek(Number(event.target.value))} /><span>{clock(audio.duration)}</span></> : <><progress aria-label="Tiến độ theo văn bản" value={audio.progress} max="1" /><small>{audio.kind === 'tts' ? 'Theo vị trí văn bản được đọc' : 'Chờ dữ liệu thời lượng'}</small></>}</div>}
    <details className="nx-voice-preview"><summary>Nghe thử giọng đọc</summary><div>{['mèo','bò','chim','chó','cá','quả táo','bông hoa','Con mèo đang nằm ngủ'].map((text)=><button key={text} type="button" aria-label={`Nghe mẫu: ${text}`} onClick={()=>void audio.speak(text)}>♫ {text}</button>)}</div><small>Giọng mẫu tổng hợp tiếng Việt. Ba mẹ có thể nghe để chọn tốc độ phù hợp với bé.</small></details>
  </section>
}
