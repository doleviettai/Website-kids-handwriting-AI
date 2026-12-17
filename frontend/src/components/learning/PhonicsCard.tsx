import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useReadingAudio } from '../../hooks/useReadingAudio'
import { loadPhonicsClips, phonicsLabel, type PhonicsMode, type PhonicsWord } from '../../audio/phonics'
import { ReadingArt } from '../ReadingArt'

type Props = {
  item: { id: string; text: string; illustration: string }
  example: { itemId: string; onset: string; rhyme: string; initialName: string; tone: string;
    parts: string[]; rhymeName: string; baseSyllable: string | null; completeWord: string; spellingSequence: string[] }
}
const modes: { mode: PhonicsMode; icon: string; label: string }[] = [
  { mode: 'normal', icon: '🔊', label: 'Nghe từ mẫu' },
  { mode: 'spelling', icon: '📖', label: 'Nghe đánh vần' },
  { mode: 'slow', icon: '🐢', label: 'Nghe chậm' },
]
export function PhonicsCard({ item, example }: Props) {
  const audio = useReadingAudio()
  const [lastMode, setLastMode] = useState<PhonicsMode>('spelling')
  const [legacySequence, setLegacySequence] = useState<string[] | null>(null)
  useEffect(() => {
    if (example.spellingSequence) return
    let cancelled = false
    void loadPhonicsClips().then(entries => {
      const clip = entries.get(item.id + ':spelling')
      if (!cancelled && clip?.text === item.text) setLegacySequence(clip.segments.map(step => step.text))
    })
    return () => { cancelled = true }
  }, [example.spellingSequence, item.id, item.text])
  const word: PhonicsWord = { itemId: example.itemId, text: item.text,
    spellingSequence: example.spellingSequence ?? legacySequence ?? example.parts }
  const legacyTone = example.parts.at(-2) || ''
  const tone = example.tone ?? (['sắc','huyền','hỏi','ngã','nặng'].includes(legacyTone) ? legacyTone : 'ngang')
  const active = audio.isOwner && audio.sessionId?.startsWith(item.id + ':')
  const mode = active ? audio.sessionId?.split(':')[1] as PhonicsMode : null
  const running = active && ['loading', 'playing', 'paused'].includes(audio.status)
  const play = (next: PhonicsMode) => { setLastMode(next); void audio.pronounce(word, next) }
  const highlighted = active && audio.status === 'playing'
    ? mode === 'spelling' ? audio.segment : word.spellingSequence.length - 1 : -1
  return <article data-testid="phonics-card" data-word={item.text} className={running ? 'av-phonics-playing' : ''}>
    <ReadingArt kind={item.illustration} text={item.text}/>
    <h2>{item.text}</h2>
    <dl><div><dt>Âm đầu</dt><dd>{example.onset || '—'}</dd></div><div><dt>Phần vần</dt><dd>{example.rhyme}</dd></div></dl>
    <p className="av-tone">Thanh {tone}</p>
    <div className="av-parts" aria-label={'Các bước đánh vần ' + item.text}>
      {word.spellingSequence.map((part, index) => <span key={index} className={highlighted === index ? 'is-speaking' : ''}
        aria-current={highlighted === index ? 'step' : undefined}>{part}</span>)}
    </div>
    <div className="av-pronunciation-actions">
      {modes.map((button) => <button type="button" key={button.mode} className="rd-button rd-soft"
        aria-label={button.label + ': ' + item.text} aria-pressed={Boolean(active && mode === button.mode && running)}
        onClick={() => play(button.mode)}>
        <span aria-hidden="true">{button.icon}</span><span>{button.label}
          {button.mode === 'spelling' && <small>{phonicsLabel(word, button.mode)}</small>}
        </span>
      </button>)}
      <button type="button" className="rd-button rd-soft" aria-label={'Phát lại toàn bộ: ' + item.text} onClick={() => play(lastMode)}>
        <span aria-hidden="true">↺</span><span>Phát lại toàn bộ</span>
      </button>
    </div>
    <p className="av-pronunciation-status" role="status" aria-live="polite">
      {active ? audio.status === 'paused' ? 'Đang tạm dừng. Bé bấm tiếp tục để nghe nhé.' : audio.message : 'Chạm nút loa để nghe cùng Pip.'}
    </p>
    {running && <div className="av-pronunciation-transport">
      <button type="button" onClick={() => audio.status === 'paused' ? void audio.resume() : audio.pause()} disabled={audio.status === 'loading'}>
        {audio.status === 'paused' ? '▶ Tiếp tục' : 'Ⅱ Tạm dừng'}
      </button>
      <button type="button" onClick={audio.stopAll}>■ Dừng</button>
    </div>}
    <Link className="rd-text-link" to={'/hoc-doc/luyen-doc/' + item.id}>Bé đọc từ này →</Link>
  </article>
}
