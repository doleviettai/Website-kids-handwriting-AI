import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiError } from '../api/client'
import { prepareReadingRequest, sendReadingAttempt, type ReadingRequest } from '../api/readingSubmission'
import { useAudioRecorder } from '../hooks/useAudioRecorder'
import { useReadingAudio } from '../hooks/useReadingAudio'
import { ReadingArt } from './ReadingArt'
import type { ReadingAttempt, ReadingItem } from './reading-types'

export function ReadingMic({ recording = false }: { recording?: boolean }) {
  return <svg viewBox="0 0 32 32" width="32" height="32" fill="none" aria-hidden="true">{recording ? <rect x="8" y="8" width="16" height="16" rx="4" fill="currentColor" /> : <><rect x="11" y="3" width="10" height="18" rx="5" stroke="currentColor" strokeWidth="2.4" /><path d="M6 15v2a10 10 0 0 0 20 0v-2M16 27v3m-5 0h10" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></>}</svg>
}

export function ReadingResult({ result, onListen, onReadAgain }: { result: ReadingAttempt; onListen?: () => void; onReadAgain?: () => void }) {
  const match = result.comparison.readingMatch
  return <section data-testid="reading-result" className={`rd-result ${(match?.correct ?? result.comparison.matched) ? 'is-match' : ''}`} aria-live="polite">
    {match ? <div className="rd-match-summary">
      <div className="rd-match-percent"><span>Mức khớp</span><strong data-testid="reading-match-percent">{match.percentage.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%</strong><b>{match.correct ? 'Đọc đúng' : 'Chưa khớp hoàn toàn'}</b><small>{match.matchingParts}/{match.totalParts} phần khớp với lời máy nghe được</small></div>
      <div className="rd-match-encouragement">
        <span className="rd-decorative-stars" role="img" aria-label={match.decorativeStars + ' ngôi sao động viên, không cộng sao thưởng'}>{'★'.repeat(match.decorativeStars)}</span>
        <h3>{match.encouragement}</h3>
        {match.practiceTips.length > 0 ? <ul aria-label="Chỗ cần luyện">{match.practiceTips.map(tip => <li key={tip}>{tip}</li>)}</ul> : <p>Bé tiếp tục khám phá những bài đọc mới nhé.</p>}
        <small>Ngôi sao động viên, không cộng vào sao thưởng.</small>
      </div>
    </div> : <div className="rd-result-title"><span>{result.comparison.matched ? '✦' : '♡'}</span><div><h3>{result.comparison.matched ? 'Pip đã nghe thấy rồi!' : 'Mình cùng thử thêm một lần nhé!'}</h3><p>{result.feedback}</p><small>Kết quả cũ chỉ đối chiếu nội dung, chưa có mức khớp theo từng phần.</small></div></div>}
    <div className="rd-transcript"><small>LỜI MÁY NGHE ĐƯỢC</small><p>{result.transcript || 'Chưa nghe rõ lời đọc.'}</p></div>
    <div className="rd-word-result" aria-label="Đối chiếu từng từ">{(match?.syllables ?? result.comparison.words).map((word, index) => <span key={index} className={`rd-word-${word.status.toLowerCase()}`} title={word.status === 'MATCH' ? 'Khớp nội dung' : word.status === 'MISSING' ? 'Chưa nghe thấy từ này' : word.status === 'EXTRA' ? 'Nghe thêm từ này' : `Nghe được: ${word.recognized}`}>
      {word.status === 'EXTRA' ? `+ ${word.recognized}` : word.expected}{word.status === 'MATCH' ? ' ✓' : word.status === 'MISSING' ? ' ·' : ''}
    </span>)}</div>
    <p className="rd-small-note">So khớp lời máy nghe được với bài mẫu, không phải chấm phát âm hay thanh điệu. Máy có thể nghe nhầm; ba mẹ cùng kiểm tra nhé.</p>
    <div className="rd-action-row rd-result-actions">{onListen && <button type="button" className="rd-button rd-soft" onClick={onListen}>♫ Nghe mẫu</button>}{onReadAgain && <button type="button" className="rd-button rd-primary" onClick={onReadAgain}>Đọc lại</button>}</div>
    <div className="rd-saved"><span>✓ Đã lưu vào hành trình của bé</span><Link to="/hoc-doc/hanh-trinh">Xem hành trình →</Link></div>
  </section>
}

export function ReadingPractice({ item, studentId, onSaved, onReset, compact = false, requestScope = 'practice' }: { item: ReadingItem; studentId: number; onSaved?: (attempt: ReadingAttempt) => void; onReset?: () => void; compact?: boolean; requestScope?: string }) {
  const recorder = useAudioRecorder(30)
  const sound = useReadingAudio()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [result, setResult] = useState<ReadingAttempt | null>(null)
  const request = useRef<{ blob: Blob; value: ReadingRequest } | null>(null)
  const [processingMessage, setProcessingMessage] = useState('')
  const pending = useRef<AbortController | null>(null)
  const submitting = useRef(false)
  const playback = useRef<HTMLAudioElement | null>(null)
  useEffect(() => () => { pending.current?.abort(); playback.current?.pause() }, [])
  const isRecording = recorder.state === 'recording'
  const locked = busy || recorder.state === 'requesting'
  async function start() {
    sound.stopAll()
    playback.current?.pause()
    setResult(null); setFailure(''); onReset?.()
    await recorder.start()
  }
  async function submit() {
    if (!recorder.audio || submitting.current) return
    submitting.current = true
    const blob = recorder.audio
    const controller = new AbortController()
    pending.current = controller
    setBusy(true); setFailure(''); setResult(null)
    sound.stopAll(); playback.current?.pause()
    try {
      if (request.current?.blob !== blob) request.current = { blob, value: await prepareReadingRequest(blob, studentId, item.id, controller.signal, requestScope) }
      const data = await sendReadingAttempt(blob, studentId, item.id, request.current.value, controller.signal, setProcessingMessage)
      if (controller.signal.aborted) return
      setResult(data)
      sound.effect(data.comparison.matched ? 'correct' : 'retry')
      onSaved?.(data)
    } catch (error) {
      if (!controller.signal.aborted) setFailure(error instanceof Error && !('isAxiosError' in error) ? error.message : apiError(error))
    } finally {
      submitting.current = false
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  function cancel() {
    pending.current?.abort()
    setBusy(false)
    setFailure('Đã dừng chờ. Máy chủ có thể vẫn đang xử lý; bấm Thử gửi lại để kiểm tra kết quả với cùng mã lượt.')
  }
  const animal = /mèo/i.test(item.text) ? 'cat' : /chó/i.test(item.text) ? 'dog' : /gà/i.test(item.text) ? 'rooster' : /vịt/i.test(item.text) ? 'duck' : /^bò$/i.test(item.text) ? 'cow' : /chim/i.test(item.text) ? 'bird' : null
  return <div className={`rd-practice ${compact ? 'rd-practice-compact' : ''}`}>
    <section className="rd-learning-card">
      <div className="rd-exercise-top"><span>{item.kind === 'LETTER' ? 'BÉ LÀM QUEN CHỮ CÁI' : item.kind === 'SENTENCE' ? 'ĐỌC MỘT CÂU NHỎ' : 'NHÌN HÌNH, ĐỌC TÊN'}</span><button className="rd-icon-button" type="button" aria-label={sound.muted ? 'Bật âm thanh' : 'Tắt âm thanh'} onClick={() => sound.setMuted(!sound.muted)}>{sound.muted ? '♫̸' : '♫'}</button></div>
      <div className="rd-exercise-picture"><ReadingArt kind={item.illustration} text={item.kind === 'LETTER' ? item.exampleText || item.text : item.text} />{item.kind === 'LETTER' && <span className="rd-letter-pair">{item.uppercase || item.text.toLocaleUpperCase('vi')}<span>{item.text}</span></span>}</div>
      <h2 className={item.kind === 'SENTENCE' ? 'rd-sentence-text' : ''}>{item.kind === 'LETTER' ? `Chữ ${item.uppercase} · ${item.text}` : item.text}</h2>
      {item.kind === 'LETTER' && <p className="rd-sample-word">Tên chữ: <strong>{item.sampleText}</strong>{item.exampleText && <span className="rd-letter-example">Ví dụ: {item.exampleText}</span>}</p>}
      <button type="button" className={`rd-button rd-listen ${sound.busy ? 'is-playing' : ''}`} onClick={() => { playback.current?.pause(); void sound.speak(item.sampleText || item.text) }} disabled={isRecording || locked}><span aria-hidden="true">♫</span> {sound.busy ? 'Nghe lại mẫu' : item.kind === 'LETTER' ? 'Nghe tên chữ' : 'Nghe đọc mẫu'}</button>
      {item.kind === 'LETTER' && item.exampleText && <button type="button" className="rd-animal-sound" disabled={isRecording || locked} onClick={() => { playback.current?.pause(); void sound.speak(item.exampleText!) }}>♫ Nghe từ ví dụ: {item.exampleText}</button>}
      {animal && <button type="button" className="rd-animal-sound" onClick={() => void sound.playAnimal(animal)} disabled={isRecording || locked}>Nghe tiếng con vật <span>khác với đọc tên</span></button>}
      {sound.message && <p className="rd-audio-message" role="status">{sound.message}</p>}
    </section>
    <section className="rd-recorder-card">
      <div className="rd-step-heading"><span>ĐẾN LƯỢT BÉ RỒI!</span><h3>{item.kind === 'LETTER' ? <>Bé đọc tên chữ:<br /><strong>{item.sampleText}</strong></> : <>Giọng đọc nhỏ,<br />khám phá thật to.</>}</h3><p>{item.kind === 'LETTER' ? 'Nghe tên chữ, bấm micro rồi đọc lại nhé.' : 'Nghe mẫu, bấm micro và đọc theo nhé.'}</p></div>
      <p className="rd-small-note">Kết quả chỉ so khớp lời máy nghe được với bài mẫu, không phải điểm phát âm.</p>
      {recorder.notice && <p className="rd-audio-message" role="status">{recorder.notice}</p>}
      <div className={`rd-wave ${isRecording ? 'is-recording' : ''} ${busy ? 'is-processing' : ''}`} aria-hidden="true">{Array.from({length:19},(_,index) => <i key={index} style={{ height: `${12 + ((index * 17 + 11) % 43)}px`, animationDelay: `${index * .065}s` }} />)}</div>
      <button data-testid="reading-mic" type="button" className={`rd-mic ${isRecording ? 'is-recording' : ''}`} onClick={() => isRecording ? recorder.stop() : void start()} disabled={locked} aria-label={isRecording ? 'Dừng ghi âm' : recorder.state === 'ready' ? 'Ghi âm lại' : 'Bắt đầu ghi âm'}><ReadingMic recording={isRecording} /></button>
      <p className="rd-record-state" role="status">{busy ? processingMessage : recorder.state === 'requesting' ? 'Ba mẹ cho phép dùng micro nhé…' : isRecording ? `Đang ghi âm · ${Math.floor(recorder.seconds)}/30 giây` : recorder.audio ? 'Bài ghi âm đã sẵn sàng' : 'Bấm micro để bắt đầu'}</p>
      <p className="rd-record-hint">{isRecording ? 'Bấm nút vuông khi bé đọc xong.' : 'Bé nói chậm, rõ, ở nơi yên tĩnh nhé.'}</p>
      {recorder.url && <audio ref={playback} controls src={recorder.url} preload="metadata" aria-label="Nghe lại bài ghi âm" onPlay={(event) => sound.playRecording(event.currentTarget)} />}
      {recorder.audio && !isRecording && <button data-testid="reading-send" className="rd-button rd-primary" type="button" aria-label={busy ? 'Đang nhận diện' : result ? 'Bài đọc đã được lưu' : 'Gửi bài đọc của bé'} onClick={() => void submit()} disabled={busy || Boolean(result)}>{busy ? 'Đang nhận diện…' : result ? '✓ Bài đọc đã được lưu' : 'Gửi bài đọc của bé'}<span aria-hidden="true">→</span></button>}
      <label className={`rd-upload ${locked || isRecording ? 'is-disabled' : ''}`}>Hoặc chọn bản ghi âm có sẵn<input type="file" accept="audio/*,.wav,.webm,.ogg,.mp3,.m4a" disabled={locked || isRecording} onChange={(event) => { const file = event.target.files?.[0]; if (file) { sound.stopAll(); setResult(null); setFailure(''); onReset?.(); recorder.selectFile(file) } event.target.value = '' }} /></label>
      {(recorder.error || failure) && <div className="rd-error" role="alert"><strong>Chưa gửi được bài đọc</strong><p>{recorder.error || failure}</p>{failure && recorder.audio && <button type="button" onClick={() => void submit()} disabled={busy}>Thử gửi lại</button>}</div>}
      {busy && <div className="rd-small-note" role="status"><p>{processingMessage}</p><button type="button" className="rd-button rd-soft" onClick={cancel}>Hủy chờ</button></div>}
    </section>
    {result && <ReadingResult result={result} onListen={() => { playback.current?.pause(); void sound.speak(item.sampleText || item.text) }} onReadAgain={() => void start()} />}
  </div>
}
