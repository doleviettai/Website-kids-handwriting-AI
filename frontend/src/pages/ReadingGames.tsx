import { useEffect, useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import { Link, useParams } from 'react-router-dom'
import { api, apiError } from '../api/client'
import { useReadingAudio } from '../hooks/useReadingAudio'
import { Mascot } from '../components/Artwork'
import { ReadingArt } from '../components/ReadingArt'
import { ReadingPractice } from '../components/ReadingPractice'
import type { GameType, ReadingAttempt, ReadingGame, ReadingQuestion } from '../components/reading-types'

const READING_GAMES: { type: GameType; slug: string; title: string; description: string; art: string; tone: string; age: string }[] = [
  { type: 'LISTEN_CHOOSE', slug: 'nghe-chon-hinh', title: 'Tai xinh tinh tường', description: 'Lắng nghe rồi tìm đúng người bạn.', art: 'cat', tone: 'peach', age: 'Nghe & chọn hình' },
  { type: 'PICTURE_READ', slug: 'nhin-hinh-doc-ten', title: 'Bức tranh biết nói', description: 'Nhìn một hình, đọc một từ thật rõ.', art: 'apple', tone: 'rose', age: 'Nhìn hình & đọc tên' },
  { type: 'FIND_LETTER', slug: 'tim-chu-cai', title: 'Thám tử chữ cái', description: 'Tìm chữ đầu tiên trong từ của Pip.', art: 'book', tone: 'lavender', age: 'Nhận biết chữ cái' },
  { type: 'SPELL_WORD', slug: 'ghep-chu', title: 'Xưởng ghép chữ', description: 'Xếp những chữ nhỏ thành một từ.', art: 'pen', tone: 'blue', age: 'Chạm hoặc kéo thả' },
  { type: 'LISTEN_REPEAT', slug: 'nghe-doc-theo', title: 'Tiếng vang tí hon', description: 'Nghe Pip, rồi đọc lại theo cách của bé.', art: 'bird', tone: 'mint', age: 'Nghe & ghi âm' },
  { type: 'SECRET', slug: 'kham-pha-bi-mat', title: 'Chiếc hộp bí mật', description: 'Tìm đúng hình để mở một điều bất ngờ.', art: 'bag', tone: 'yellow', age: 'Nghe & khám phá' },
  { type: 'MATCH_PAIRS', slug: 'noi-hinh-va-tu', title: 'Đôi bạn thân', description: 'Nối mỗi bức hình với đúng tên gọi.', art: 'butterfly', tone: 'lavender', age: 'Nối hình & từ' },
]

export function ReadingGames({ studentId, onActivity }: { studentId: number; onActivity: () => void }) {
  const { gameSlug } = useParams()
  const definition = READING_GAMES.find((game) => game.slug === gameSlug)
  if (gameSlug && !definition) return <div className="rd-empty"><Mascot /><h2>Pip chưa tìm thấy trò chơi này.</h2><Link to="/hoc-doc/tro-choi" className="rd-button rd-primary">Về sân chơi</Link></div>
  return definition ? <GamePlayer key={`${studentId}:${definition.type}`} studentId={studentId} definition={definition} onActivity={onActivity} /> : <>
    <div className="rd-section-title"><div><span className="rd-eyebrow">HỌC MÀ CHƠI, CHƠI MÀ HỌC</span><h1>Sân chơi của những điều hay</h1><p>Một chút lắng nghe, một chút khám phá. Bé chọn trò mình thích nhé!</p></div><Mascot waving /></div>
    <div className="rd-game-grid">{READING_GAMES.map((game, index) => <Link key={game.type} to={`/hoc-doc/tro-choi/${game.slug}`} className={`rd-game-card rd-tone-${game.tone}`}><div className="rd-game-art"><ReadingArt kind={game.art} /><span className="rd-game-number">0{index + 1}</span></div><div><span className="rd-card-kicker">{game.age}</span><h2>{game.title}</h2><p>{game.description}</p><span className="rd-card-cta">Mình chơi thôi <span>→</span></span></div></Link>)}</div>
  </>
}

function GamePlayer({ studentId, definition, onActivity }: { studentId: number; definition: typeof READING_GAMES[number]; onActivity: () => void }) {
  const sessionKey = `netxinh.reading.game.${studentId}.${definition.type}`
  const [resumeId] = useState(() => { try { return sessionStorage.getItem(sessionKey) } catch { return null } })
  const [resumeAvailable, setResumeAvailable] = useState(Boolean(resumeId))
  const [resumeRevision, setResumeRevision] = useState(0)
  const [difficulty, setDifficulty] = useState(1)
  const [session, setSession] = useState<ReadingGame | null>(null)
  const [busy, setBusy] = useState(Boolean(resumeId))
  const [error, setError] = useState('')
  const pending = useRef(false)
  const controller = useRef<AbortController | null>(null)
  const answerRequest = useRef<{ payload: string; id: string } | null>(null)
  const sound = useReadingAudio()
  useEffect(() => {
    if (!resumeId) return
    const request = new AbortController()
    pending.current = true
    api.get<ReadingGame>(`/reading/games/${resumeId}`, { signal: request.signal }).then(({ data }) => {
      if (!request.signal.aborted) { setSession(data); setDifficulty(data.difficulty); setResumeAvailable(false) }
    }).catch((failure) => {
      if (!request.signal.aborted) {
        setError(apiError(failure))
        if (isAxiosError(failure) && [404, 410].includes(failure.response?.status ?? 0)) {
          setResumeAvailable(false)
          try { sessionStorage.removeItem(sessionKey) } catch { /* A missing session does not block a new game. */ }
        }
      }
    }).finally(() => { if (!request.signal.aborted) { pending.current = false; setBusy(false) } })
    return () => { request.abort(); pending.current = false }
  }, [resumeId, resumeRevision, sessionKey])
  useEffect(() => () => controller.current?.abort(), [])
  async function start() {
    if (pending.current || resumeAvailable) return
    pending.current = true; setBusy(true); setError('')
    const request = new AbortController(); controller.current = request
    try {
      const { data } = await api.post<ReadingGame>('/reading/games', { studentId, type: definition.type, difficulty }, { signal: request.signal })
      if (!request.signal.aborted) {
        setSession(data)
        try { sessionStorage.setItem(sessionKey, data.id) } catch { /* The current game continues in memory. */ }
      }
    } catch (failure) { if (!request.signal.aborted) setError(apiError(failure)) }
    finally { pending.current = false; if (!request.signal.aborted) setBusy(false) }
  }
  async function answer(values: { selectedItemId?: string; answer?: string; pairs?: { leftId: string; rightId: string }[]; readingAttemptId?: number }) {
    if (!session?.question || pending.current) return
    pending.current = true; setBusy(true); setError(''); sound.stopAll()
    const payload = JSON.stringify({ ...values, questionIndex: session.question.index })
    if (answerRequest.current?.payload !== payload) answerRequest.current = { payload, id: crypto.randomUUID() }
    const request = new AbortController(); controller.current = request
    try {
      const { data } = await api.post<ReadingGame>(`/reading/games/${session.id}/answers`, { ...values, questionIndex: session.question.index, requestId: answerRequest.current!.id }, { signal: request.signal })
      if (request.signal.aborted) return
      setSession(data); onActivity()
      sound.effect(data.completed ? 'complete' : data.lastAnswerCorrect ? 'correct' : 'retry')
    } catch (failure) { if (!request.signal.aborted) setError(apiError(failure)) }
    finally { pending.current = false; if (!request.signal.aborted) setBusy(false) }
  }
  return <div className="rd-game-player">
    <Link to="/hoc-doc/tro-choi" className="rd-back">← Về sân chơi</Link>
    <div className="rd-section-title"><div><span className="rd-eyebrow">{definition.age}</span><h1>{definition.title}</h1><p>{definition.description}</p></div><ReadingArt kind={definition.art} /></div>
    {!session ? <section className="rd-game-intro"><div className={`rd-intro-art rd-tone-${definition.tone}`}><ReadingArt kind={definition.art} /></div><div><h2>5 câu nhỏ, một hành trình vui!</h2><p>{definition.type === 'SPELL_WORD' ? 'Chạm từng chữ theo thứ tự, hoặc kéo chữ vào khung để ghép từ. Bé có thể bỏ chữ cuối và thử lại.' : definition.type === 'MATCH_PAIRS' ? 'Chọn một hình bên trái, rồi chạm vào đúng tên ở bên phải. Nối hết các cặp rồi gửi đáp án.' : definition.type === 'PICTURE_READ' || definition.type === 'LISTEN_REPEAT' ? 'Bé nghe mẫu, ghi âm rồi gửi bài đọc. Hệ thống sẽ nghe và đối chiếu với từ trong câu hỏi.' : 'Đọc lời nhắn của Pip, nghe gợi ý nếu cần rồi chọn câu trả lời. Mỗi lần chơi là một lần học thêm.'}</p><fieldset className="rd-difficulties" disabled={resumeAvailable}><legend>Bé chọn mức độ</legend>{['Làm quen', 'Thử sức', 'Khám phá'].map((label, i) => <label key={label} className={difficulty === i + 1 ? 'is-selected' : ''}><input type="radio" name="difficulty" value={i + 1} checked={difficulty === i + 1} onChange={() => setDifficulty(i + 1)} />{label}</label>)}</fieldset><button className="rd-button rd-primary" onClick={() => void start()} disabled={busy || resumeAvailable}>{busy ? 'Đang mở trò chơi…' : 'Bắt đầu chơi'}<span>→</span></button></div></section>
    : session.completed ? <section className="rd-game-complete"><Mascot waving /><span className="rd-eyebrow">MỘT HÀNH TRÌNH THẬT VUI</span><h2>Bé đã hoàn thành rồi!</h2><p>{session.correct}/{session.totalQuestions} câu trả lời khớp. Mỗi lần thử đều giúp bé học thêm.</p><div className="rd-earned"><span>✦ {session.stars} sao</span><span>+{session.xp} kinh nghiệm</span></div><div className="rd-action-row"><button className="rd-button rd-primary" type="button" onClick={() => { setSession(null); setError(''); try { sessionStorage.removeItem(sessionKey) } catch { /* Session choice stays in memory. */ } }}>Chơi một lượt mới</button><Link className="rd-button rd-soft" to="/hoc-doc/thanh-tich">Vườn thành tích →</Link></div></section>
    : session.question && <>
      <div className="rd-game-progress"><span>Câu {session.answered + 1}/{session.totalQuestions}</span><div><i style={{ width: `${session.answered / session.totalQuestions * 100}%` }} /></div><strong>{session.correct} câu khớp</strong></div>
      {session.lastFeedback && <p className={`rd-game-feedback ${session.lastAnswerCorrect ? 'is-correct' : ''}`} role="status">{session.lastAnswerCorrect ? '✦ ' : '♡ '}{session.lastFeedback}</p>}
      <Question key={`${session.id}:${session.question.index}`} question={session.question} requestScope={session.id + ':' + session.question.index} type={definition.type} studentId={studentId} busy={busy} answer={answer} />
    </>}
    {error && <div className="rd-error" role="alert"><strong>{!session && resumeAvailable ? 'Chưa mở lại được lượt chơi' : 'Chưa gửi được lượt chơi'}</strong><p>{error}</p>{!session && resumeAvailable ? <><p>Lượt chơi đang dở vẫn được giữ. Bé thử mở lại nhé.</p><button data-testid="reading-game-resume" type="button" disabled={busy} onClick={() => { setError(''); setBusy(true); setResumeRevision((value) => value + 1) }}>Thử mở lại lượt chơi</button></> : session && <p>Đáp án vẫn được giữ. Bé thử gửi lại nhé.</p>}</div>}
  </div>
}

function Question({ question, type, studentId, busy, answer, requestScope }: { requestScope: string; question: ReadingQuestion; type: GameType; studentId: number; busy: boolean; answer: (values: { selectedItemId?: string; answer?: string; pairs?: { leftId: string; rightId: string }[]; readingAttemptId?: number }) => Promise<void> }) {
  const [letters, setLetters] = useState<number[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [pairs, setPairs] = useState<{ leftId: string; rightId: string }[]>([])
  const [attempt, setAttempt] = useState<ReadingAttempt | null>(null)
  const sound = useReadingAudio()
  const prompt = type === 'FIND_LETTER' ? question.item.text : question.item.sampleText
  const animalSounds: Record<string,string> = { chó:'dog',mèo:'cat',gà:'rooster',vịt:'duck',bò:'cow','chim sẻ':'bird' }
  function addLetter(index: number) { if (!busy && !letters.includes(index)) { setLetters((current) => [...current, index]); sound.effect('tap') } }
  function pair(rightId: string) {
    if (!selected || busy) return
    setPairs((current) => [...current.filter((value) => value.leftId !== selected && value.rightId !== rightId), { leftId: selected, rightId }])
    setSelected(null); sound.effect('tap')
  }
  const voice = type === 'PICTURE_READ' || type === 'LISTEN_REPEAT'
  return <section className="rd-question">
    <div className="rd-question-heading"><h2>{question.promptText}</h2>{!voice && <button className="rd-button rd-soft" type="button" onClick={() => type === 'SECRET' ? void sound.playAnimal(animalSounds[question.item.text] ?? '') : void sound.speak(prompt)} disabled={busy}>♫ {type === 'SECRET' ? 'Nghe tiếng con vật' : 'Nghe gợi ý'}</button>}</div>
    {sound.message && <p className="rd-audio-message" role="status">{sound.message}</p>}
    {voice ? <><ReadingPractice key={`${studentId}:${question.item.id}`} compact requestScope={requestScope} item={question.item} studentId={studentId} onSaved={setAttempt} onReset={() => setAttempt(null)} />{attempt && <div className="rd-game-submit"><button className="rd-button rd-primary" type="button" disabled={busy} onClick={() => void answer({ readingAttemptId: attempt.id })}>{busy ? 'Đang lưu lượt chơi…' : 'Gửi kết quả và sang câu tiếp'} →</button></div>}</>
    : type === 'SPELL_WORD' ? <><div className="rd-spell-target"><ReadingArt kind={question.item.illustration} text={question.item.text} /><strong>{question.item.text}</strong></div><div className="rd-spell-drop" aria-label="Từ bé đã ghép" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const index = Number(event.dataTransfer.getData('text/plain')); if (Number.isInteger(index) && index >= 0 && index < question.letters.length) addLetter(index) }}>{letters.length ? letters.map((index) => <span key={index}>{question.letters[index]}</span>) : <p>Chạm chữ ở dưới hoặc kéo vào đây</p>}</div><div className="rd-letter-bank">{question.letters.map((letter, index) => <button key={index} type="button" draggable={!busy && !letters.includes(index)} onDragStart={(event) => event.dataTransfer.setData('text/plain', String(index))} disabled={busy || letters.includes(index)} onClick={() => addLetter(index)}>{letter === ' ' ? '␣' : letter}</button>)}</div><div className="rd-action-row"><button className="rd-button rd-soft" type="button" disabled={busy || !letters.length} onClick={() => setLetters((value) => value.slice(0,-1))}>Bỏ chữ cuối</button><button className="rd-button rd-primary" type="button" disabled={busy || !letters.length} onClick={() => void answer({ answer: letters.map((index) => question.letters[index]).join('') })}>{busy ? 'Đang gửi…' : 'Ghép xong rồi!'} →</button></div></>
    : type === 'MATCH_PAIRS' ? <><p className="rd-small-note">Chạm một hình, rồi chọn tên tương ứng. Bé có thể chọn lại để sửa cặp.</p><div className="rd-pair-grid"><div>{question.leftItems.map((item) => { const match = pairs.find((value) => value.leftId === item.id); return <button type="button" key={item.id} className={`${selected === item.id ? 'is-selected' : ''} ${match ? 'is-paired' : ''}`} aria-label={`Chọn hình ${item.text}`} disabled={busy} onClick={() => setSelected(item.id)}><ReadingArt kind={item.illustration} text={item.text} />{match && <span>{pairs.indexOf(match) + 1}</span>}</button> })}</div><div>{question.rightItems.map((item) => { const match = pairs.find((value) => value.rightId === item.id); return <button type="button" key={item.id} className={match ? 'is-paired' : ''} disabled={busy || !selected} onClick={() => pair(item.id)}>{item.text}{match && <span>{pairs.indexOf(match) + 1}</span>}</button> })}</div></div><div className="rd-action-row"><button className="rd-button rd-soft" disabled={busy || !pairs.length} onClick={() => { setPairs([]); setSelected(null) }}>Nối lại</button><button className="rd-button rd-primary" disabled={busy || pairs.length !== question.leftItems.length} onClick={() => void answer({ pairs })}>{busy ? 'Đang gửi…' : 'Gửi các đôi bạn'} →</button></div></>
    : type === 'FIND_LETTER' ? <><div className="rd-spell-target"><ReadingArt kind={question.item.illustration} text={question.item.text} /><strong>{question.item.text}</strong></div><div className="rd-letter-bank">{question.letters.map((letter, index) => <button type="button" key={index} disabled={busy} onClick={() => void answer({ answer: letter })}>{letter}</button>)}</div></>
    : <div className="rd-choice-grid">{question.choices.map((item) => <button key={item.id} type="button" className="rd-choice" disabled={busy} onClick={() => void answer({ selectedItemId: item.id })} aria-label={`Chọn hình ${item.text}`}><ReadingArt kind={item.illustration} text={item.text} /><span>{item.text}</span></button>)}</div>}
  </section>
}
