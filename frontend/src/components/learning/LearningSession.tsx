import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { api, apiError } from '../../api/client'
import { useReadingAudio } from '../../hooks/useReadingAudio'
import { ReadingAudioPlayer } from '../ReadingAudioPlayer'
import { ReadingArt } from '../ReadingArt'
import { Mascot } from '../Artwork'
import { NumberArtwork } from './NumberArtwork'
import type { AgeBand, LearningAnswer, LearningChoice, LearningDomain, LearningQuestion, LearningSessionData } from './learning-types'

export function LearningSession({ studentId, domain, activityType, title, description, ageBand, difficulty, home, onActivity }: { studentId: number; domain: LearningDomain; activityType: string; title: string; description: string; ageBand: AgeBand; difficulty: number; home: string; onActivity: () => void }) {
  const sessionKey = `netxinh.learning.${studentId}.${domain}.${activityType}`
  const [resumeId] = useState(() => { try { return sessionStorage.getItem(sessionKey) } catch { return null } })
  const [resumeAvailable, setResumeAvailable] = useState(Boolean(resumeId))
  const [resumeRevision, setResumeRevision] = useState(0)
  const [session, setSession] = useState<LearningSessionData | null>(null)
  const [busy, setBusy] = useState(Boolean(resumeId))
  const [error, setError] = useState('')
  const pending = useRef(false)
  const controller = useRef<AbortController | null>(null)
  const createId = useRef(crypto.randomUUID())
  const answerId = useRef<{ key: string; id: string } | null>(null)
  const sound = useReadingAudio()
  useEffect(() => {
    if (!resumeId) return
    const request = new AbortController(); pending.current = true
    api.get<LearningSessionData>(`/learning/sessions/${resumeId}`, { signal: request.signal }).then(({ data }) => {
      if (!request.signal.aborted) { setSession(data); setResumeAvailable(false) }
    }).catch((failure) => {
      if (request.signal.aborted) return
      setError(apiError(failure))
      if (isAxiosError(failure) && [404,410].includes(failure.response?.status ?? 0)) {
        setResumeAvailable(false)
        try { sessionStorage.removeItem(sessionKey) } catch { /* Session may continue without storage. */ }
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
      const { data } = await api.post<LearningSessionData>('/learning/sessions', { studentId, domain, activityType, ageBand, difficulty, requestId: createId.current }, { signal: request.signal })
      if (!request.signal.aborted) {
        setSession(data)
        try { sessionStorage.setItem(sessionKey, data.id) } catch { /* Keep current session in memory. */ }
      }
    } catch (failure) { if (!request.signal.aborted) setError(apiError(failure)) }
    finally { pending.current = false; if (!request.signal.aborted) setBusy(false) }
  }
  async function answer(values: LearningAnswer) {
    if (!session?.question || pending.current) return
    pending.current = true; setBusy(true); setError(''); sound.stopAll()
    const payload = { ...values, questionIndex: session.question.index }
    const key = JSON.stringify(payload)
    if (answerId.current?.key !== key) answerId.current = { key, id: crypto.randomUUID() }
    const request = new AbortController(); controller.current = request
    try {
      const { data } = await api.post<LearningSessionData>(`/learning/sessions/${session.id}/answers`, { ...payload, requestId: answerId.current!.id }, { signal: request.signal })
      if (request.signal.aborted) return
      setSession(data); onActivity()
      sound.effect(data.completed ? 'complete' : data.lastAnswerCorrect ? 'correct' : 'retry')
    } catch (failure) { if (!request.signal.aborted) setError(apiError(failure)) }
    finally { pending.current = false; if (!request.signal.aborted) setBusy(false) }
  }
  async function reveal(cardId: string) {
    if(!session?.question||pending.current)return
    pending.current=true;setBusy(true);setError('');sound.stopAll()
    const payload={questionIndex:session.question.index,cardId}
    const key=JSON.stringify(payload)
    if(answerId.current?.key!==key)answerId.current={key,id:crypto.randomUUID()}
    const request=new AbortController();controller.current=request
    try {
      const {data}=await api.post<LearningSessionData>(`/learning/sessions/${session.id}/reveal`,{...payload,requestId:answerId.current!.id},{signal:request.signal})
      if(request.signal.aborted)return
      const previousIndex=session.question.index
      setSession(data);onActivity()
      if(data.completed||data.answered>session.answered)sound.effect(data.completed?'complete':data.lastAnswerCorrect?'correct':'retry')
      const card=data.question?.index===previousIndex?data.question.memoryCards?.find((value)=>value.id===cardId):null
      if(card?.audioText)void sound.speak(card.audioText)
    }catch(failure){if(!request.signal.aborted)setError(apiError(failure))}
    finally{pending.current=false;if(!request.signal.aborted)setBusy(false)}
  }
  return <div data-testid="learning-session" className="nm-session"><Link className="rd-back" to={home}>← Về thế giới học tập</Link><div className="rd-section-title"><div><span className="rd-eyebrow">MỖI LẦN THỬ, MỘT ĐIỀU MỚI</span><h1>{title}</h1><p>{description}</p></div><Mascot waving /></div>
    {!session ? <section className="nm-session-intro"><span className="nm-intro-mark">{domain === 'NUMBERS' ? '1 2 3' : 'a b c'}</span><h2>Năm câu nhỏ, thật nhiều khám phá!</h2><p>Bé chơi ở mức {difficulty} · Nhóm {ageBand.replace('-','–')} tuổi. Kết quả được lưu vào hồ sơ của riêng bé.</p><button className="rd-button rd-primary" type="button" disabled={busy || resumeAvailable} onClick={() => void start()}>{busy ? 'Đang mở hoạt động…' : 'Bắt đầu khám phá'} <span aria-hidden="true">→</span></button></section>
    : session.completed ? <section className="rd-game-complete"><Mascot waving /><span className="rd-eyebrow">BÉ ĐÃ CỐ GẮNG THẬT NHIỀU</span><h2>Hoàn thành rồi, bé ơi!</h2><p>{session.correct}/{session.totalQuestions} câu khớp. Cùng tiếp tục khám phá nhé.</p><div className="rd-earned"><span>✦ {session.stars} sao</span><span>+{session.xp} kinh nghiệm</span></div><div className="rd-action-row"><button className="rd-button rd-primary" onClick={() => { setSession(null); setError(''); createId.current = crypto.randomUUID(); answerId.current = null; try { sessionStorage.removeItem(sessionKey) } catch { /* In-memory replay. */ } }}>Khám phá một lượt mới</button><Link className="rd-button rd-soft" to={`${home}/hanh-trinh`}>Xem hành trình →</Link></div></section>
    : session.question && <><div className="rd-game-progress"><span>Câu {session.answered + 1}/{session.totalQuestions}</span><div><i style={{ width: `${session.answered / session.totalQuestions * 100}%` }} /></div><strong>{session.correct} câu khớp</strong></div>{session.lastFeedback && <p role="status" className={`rd-game-feedback ${session.lastAnswerCorrect ? 'is-correct' : ''}`}>{session.lastAnswerCorrect ? '✦ ' : '♡ '}{session.lastFeedback}</p>}<LearningQuestionView key={`${session.id}:${session.question.index}`} question={session.question} busy={busy} answer={answer} reveal={reveal} /></>}
    {error && <div className="rd-error" role="alert"><strong>{resumeAvailable ? 'Chưa mở lại được hoạt động' : 'Chưa gửi được lượt học'}</strong><p>{error}</p>{resumeAvailable && <button data-testid="learning-resume" disabled={busy} onClick={() => { setBusy(true); setError(''); setResumeRevision((value) => value+1) }}>Thử mở lại hoạt động</button>}</div>}
  </div>
}

function ChoiceContent({ choice, quantities = false }: { choice: LearningChoice; quantities?: boolean }) {
  return <>{quantities && choice.quantity !== null ? <NumberArtwork quantity={choice.quantity} illustration={choice.illustration || 'apple'} compact /> : choice.illustration ? <ReadingArt kind={choice.illustration} text={choice.label} /> : null}{choice.label && <span>{choice.label}</span>}</>
}

function LearningQuestionView({ question, busy, answer, reveal }: { question: LearningQuestion; busy: boolean; answer: (values: LearningAnswer) => Promise<void>; reveal:(cardId:string)=>Promise<void> }) {
  const sound = useReadingAudio()
  const [ordered, setOrdered] = useState<string[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [pairs, setPairs] = useState<{leftId:string;rightId:string}[]>([])
  const order = question.type === 'ORDER_ASC' || question.type === 'ORDER_DESC'
  const matching = question.type === 'MATCH'
  const arithmetic = question.type === 'ADD' || question.type === 'SUB'
  const phonics = ['INITIAL_SOUND','RHYME','BLEND','IMAGE_WORD','MISSING_LETTER'].includes(question.type)
  const choose = (id: string) => { if (!busy && !ordered.includes(id)) { setOrdered((value) => [...value,id]); sound.effect('tap') } }
  return <section className="nm-question"><div className="rd-question-heading"><h2>{question.promptText}</h2>{question.audioText && <button className="rd-button rd-soft" type="button" onClick={() => question.type === 'BLEND' && question.readingItem ? void sound.pronounce({ itemId: question.readingItem.id, text: question.readingItem.sampleText, spellingSequence: question.parts }, 'spelling') : void sound.speak(question.audioText!)} disabled={busy}>♫ Nghe gợi ý</button>}</div><ReadingAudioPlayer />
    {phonics&&<div className="av-question-picture">{question.readingItem&&<ReadingArt kind={question.readingItem.illustration} text={question.readingItem.exampleText||question.readingItem.text}/>}<strong>{question.maskedText||(['INITIAL_SOUND','RHYME'].includes(question.type)?question.readingItem?.text:'')}</strong>{question.type==='BLEND'&&<div className="av-blend-parts">{question.parts.map((part,index)=><button type="button" key={index} disabled={busy} onClick={()=>void sound.speak(part)} aria-label={`Nghe phần ${part}`}>{part}<span aria-hidden="true">♫</span></button>)}</div>}</div>}
    {question.quantity !== null && question.type === 'COUNT' && <NumberArtwork quantity={question.quantity} illustration={question.illustration || 'apple'} />}
    {question.type === 'LISTEN' && <div className="nm-listen-prompt"><button className="rd-button rd-listen" onClick={() => void sound.speak(question.audioText || '')} disabled={busy}>♫ Bé nghe số nào?</button><p>Nghe thật kỹ rồi chọn con số ở dưới nhé.</p></div>}
    {arithmetic && <><div className="nm-equation" aria-label={question.expression || undefined}><span>{question.numbers[0]}</span><b>{question.operator || (question.type === 'ADD' ? '+' : '−')}</b><span>{question.numbers[1]}</span><b>=</b><span className="nm-unknown">?</span></div><div className="nm-arithmetic-pictures"><NumberArtwork quantity={question.numbers[0] ?? 0} illustration={question.illustration || 'apple'} compact /><b>{question.type === 'ADD' ? '+' : '−'}</b><NumberArtwork quantity={question.numbers[1] ?? 0} illustration={question.illustration || 'apple'} compact /></div></>}
    {question.type === 'MISSING_NUMBER' && <div className="nm-sequence">{question.numbers.map((number,index) => <span key={index} className={number === null ? 'nm-unknown' : ''}>{number ?? '?'}</span>)}</div>}
    {question.type==='AUDIO_MEMORY'?<><p className="av-memory-help">Bé mở hai thẻ, nghe và tìm những đôi bạn giống nhau. Nếu chưa khớp, chọn thẻ tiếp theo để thử lại.</p><div className="av-memory-grid">{(question.memoryCards??[]).map((card,index)=><button key={card.id} type="button" data-testid="memory-card" aria-label={card.matched?`Thẻ ${index+1} đã ghép ${card.label||''}`:card.faceUp?`Nghe lại thẻ ${index+1}: ${card.label||''}`:`Mở thẻ ${index+1}`} aria-pressed={card.faceUp||card.matched} className={`${card.faceUp?'is-face-up':''} ${card.matched?'is-matched':''}`} disabled={busy||card.matched} onClick={()=>card.faceUp?card.audioText&&void sound.speak(card.audioText):void reveal(card.id)}>{card.faceUp||card.matched?<>{card.illustration?<ReadingArt kind={card.illustration} text={card.label||''}/>:<span className="av-memory-note">♫</span>}<strong>{card.label||'Nghe âm thanh'}</strong>{card.matched&&<i aria-hidden="true">✓</i>}</>:<span className="av-card-back" aria-hidden="true">♫<small>?</small></span>}</button>)}</div></>
    : question.type === 'COMPARE' ? <><div className="nm-compare-numbers">{question.numbers.map((number,index) => <div key={index}><strong>{number}</strong><NumberArtwork quantity={number ?? 0} illustration={question.illustration || 'apple'} compact /></div>)}</div><div className="nm-answer-options">{['<','=','>'].map((value) => <button key={value} type="button" disabled={busy} aria-label={value === '<' ? 'Bé hơn' : value === '>' ? 'Lớn hơn' : 'Bằng nhau'} onClick={() => void answer({answer:value})}>{value}</button>)}</div></>
    : order ? <><div className="nm-order-drop" aria-label="Dãy số bé đã xếp" onDragOver={(event) => event.preventDefault()} onDrop={(event) => {event.preventDefault();const id=event.dataTransfer.getData('text/plain');if(question.choices.some((choice)=>choice.id===id))choose(id)}}>{ordered.length ? ordered.map((id) => <span key={id}>{question.choices.find((choice)=>choice.id===id)?.label}</span>) : <p>Chạm số hoặc kéo số vào đây theo thứ tự</p>}</div><div className="nm-answer-options">{question.choices.map((choice) => <button key={choice.id} type="button" draggable={!busy&&!ordered.includes(choice.id)} onDragStart={(event)=>event.dataTransfer.setData('text/plain',choice.id)} disabled={busy||ordered.includes(choice.id)} onClick={()=>choose(choice.id)}>{choice.label}</button>)}</div><div className="rd-action-row"><button className="rd-button rd-soft" disabled={busy||!ordered.length} onClick={()=>setOrdered((value)=>value.slice(0,-1))}>Bỏ số cuối</button><button className="rd-button rd-primary" disabled={busy||ordered.length!==question.choices.length} onClick={()=>void answer({orderedIds:ordered})}>Xếp xong rồi →</button></div></>
    : matching ? <><p className="rd-small-note">Chọn một nhóm đồ vật, rồi chạm con số tương ứng. Chọn lại để sửa cặp.</p><div className="nm-pair-grid"><div>{question.leftItems.map((choice) => {const pair=pairs.find((value)=>value.leftId===choice.id);return <button key={choice.id} className={`${selected===choice.id?'is-selected':''} ${pair?'is-paired':''}`} aria-label={`Chọn nhóm ${choice.quantity??choice.label} đồ vật`} disabled={busy} onClick={()=>setSelected(choice.id)}><ChoiceContent choice={choice} quantities />{pair&&<i>{pairs.indexOf(pair)+1}</i>}</button>})}</div><div>{question.rightItems.map((choice)=>{const pair=pairs.find((value)=>value.rightId===choice.id);return <button key={choice.id} className={pair?'is-paired':''} disabled={busy||!selected} onClick={()=>{if(!selected)return;setPairs((value)=>[...value.filter((pair)=>pair.leftId!==selected&&pair.rightId!==choice.id),{leftId:selected,rightId:choice.id}]);setSelected(null);sound.effect('tap')}}><ChoiceContent choice={choice} />{pair&&<i>{pairs.indexOf(pair)+1}</i>}</button>})}</div></div><div className="rd-action-row"><button className="rd-button rd-soft" disabled={busy||!pairs.length} onClick={()=>{setPairs([]);setSelected(null)}}>Nối lại</button><button className="rd-button rd-primary" disabled={busy||pairs.length!==question.leftItems.length} onClick={()=>void answer({pairs})}>Gửi các cặp →</button></div></>
    : <div className={`nm-answer-options ${phonics?'av-answer-options':''}`}>{question.choices.map((choice)=><button key={choice.id} type="button" aria-label={choice.label} disabled={busy} onClick={()=>void answer({selectedId:choice.id})}><ChoiceContent choice={choice} /></button>)}</div>}
  </section>
}
