import { useState } from 'react'
import { Link, Navigate, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, apiError } from '../api/client'
import { useAuth } from '../context/auth-context'
import { useWorkspace } from '../context/workspace-context'
import { useResource } from '../hooks/useResource'
import { stopReadingAudio } from '../audio/readingAudio'
import { useReadingAudio } from '../hooks/useReadingAudio'
import { ErrorPanel, Loading } from '../components/Feedback'
import { Mascot } from '../components/Artwork'
import { StoryPlayer } from '../components/story/StoryPlayer'
import { StoryHistoryPanel } from '../components/story/StoryHistoryPanel'
import type { StoryCatalog, StoryDetail, StorySession } from '../components/story/story-types'
import '../components/story/Story.css'

const root = '/the-gioi-ke-chuyen'
const categories: Record<string, string> = { GIA_DINH: 'Gia đình', KIEN_TRI: 'Kiên trì', HOP_TAC: 'Cùng giúp đỡ' }

export function StoryPage() {
  const { user } = useAuth()
  const { students, selected } = useWorkspace()
  const [query] = useSearchParams()
  if (user?.role === 'TEACHER' || user?.role === 'ADMIN') {
    const studentId = Number(query.get('studentId'))
    if (!Number.isSafeInteger(studentId) || studentId <= 0) return <div className="panel empty-state"><Mascot/><h1>Hành trình kể chuyện</h1><p>Chọn học sinh từ danh sách lớp để xem hoạt động trong phạm vi được phép.</p><Link className="soft-button" to="/giao-vien">Về danh sách lớp</Link></div>
    return <StoryWorkspace key={'reader-' + studentId} studentId={studentId} nickname="bé" readOnly/>
  }
  if (students.loading) return <Loading/>
  if (students.error) return <ErrorPanel message={students.error} onRetry={students.reload}/>
  if (!selected) return <div className="panel empty-state"><Mascot waving/><h1>Mình cùng mở thế giới kể chuyện nhé!</h1><p>Ba mẹ chọn hồ sơ để lưu hành trình của riêng con.</p><Link className="primary-button" to="/ho-so">Chọn hồ sơ bé →</Link></div>
  return <StoryWorkspace key={selected.id} studentId={selected.id} nickname={selected.nickname}/>
}
function StoryWorkspace({ studentId, nickname, readOnly = false }: { studentId: number; nickname: string; readOnly?: boolean }) {
  return <div className="story-module page-enter" data-testid="story-module">
    <div className="story-topbar"><Link to={root + (readOnly ? '?studentId=' + studentId : '')}><span aria-hidden="true">📖</span><strong>NétXinh Story<small>THẾ GIỚI KỂ CHUYỆN</small></strong></Link><span>{readOnly ? 'Góc đồng hành' : 'Cùng ' + nickname + ' và Pip'}</span></div>
    {readOnly ? <Routes><Route path="ket-qua/:sessionId" element={<SessionScreen studentId={studentId} readOnly/>}/><Route path="*" element={<StoryHistoryPanel key={studentId} studentId={studentId} readOnly/>}/></Routes>
      : <Routes><Route index element={<Library studentId={studentId}/>}/><Route path="truyen/:storyId" element={<Watch studentId={studentId}/>}/><Route path="hoat-dong/:sessionId" element={<SessionScreen studentId={studentId}/>}/><Route path="ket-qua/:sessionId" element={<SessionScreen studentId={studentId}/>}/><Route path="hanh-trinh" element={<StoryHistoryPanel key={studentId} studentId={studentId}/>}/><Route path="*" element={<Navigate to={root} replace/>}/></Routes>}
  </div>
}
function Library({ studentId }: { studentId: number }) {
  const catalog = useResource<StoryCatalog>('/stories?studentId=' + studentId)
  const [query, setQuery] = useState(''), [category, setCategory] = useState('ALL')
  if (catalog.loading) return <Loading message="Pip đang mở những trang truyện…"/>
  if (catalog.error) return <ErrorPanel message={catalog.error} onRetry={catalog.reload}/>
  if (!catalog.data) return null
  const stories = catalog.data.stories.filter(story => (category === 'ALL' || story.category === category)
    && (story.title + ' ' + story.description).normalize('NFC').toLocaleLowerCase('vi').includes(query.normalize('NFC').toLocaleLowerCase('vi').trim()))
  return <><section className="story-hero"><div><span className="story-eyebrow">MỘT CÂU CHUYỆN, BAO ĐIỀU HAY</span><h1>Mở truyện nhỏ,<br/><em>nuôi điều tốt!</em></h1><p>Cùng Pip xem, nghĩ và chọn những việc tốt. Hoạt động theo hồ sơ: <strong>{catalog.data.audienceLabel}</strong>.</p><Link className="story-button" to={root + '/hanh-trinh'}>Hành trình kể chuyện →</Link></div><div className="story-hero-art"><span className="story-art-star">✦</span><span className="story-art-book">📚</span><Mascot waving/></div></section>
    <div className="story-library-heading"><div><span className="story-eyebrow">CON MUỐN NGHE TRUYỆN GÌ?</span><h2>Kệ truyện của Pip</h2></div><span>{catalog.data.stories.length} truyện đang mở</span></div>
    <div className="story-filters"><label><span className="sr-only">Tìm câu chuyện</span><input aria-label="Tìm câu chuyện" placeholder="Tìm một câu chuyện…" value={query} onChange={e => setQuery(e.target.value)}/></label><label>Chủ đề<select aria-label="Lọc chủ đề câu chuyện" value={category} onChange={e => setCategory(e.target.value)}><option value="ALL">Tất cả chủ đề</option>{[...new Set(catalog.data.stories.map(s => s.category))].map(value => <option key={value} value={value}>{categories[value] || value}</option>)}</select></label></div>
    <div className="story-grid">{stories.map(story => <Link className="story-card" key={story.id} to={root + '/truyen/' + story.id} data-testid="story-card">
      <div className="story-thumbnail"><img onError={event => { event.currentTarget.style.visibility = 'hidden' }} src={story.thumbnail} alt={'Ảnh đại diện video ' + story.title} loading="lazy" referrerPolicy="no-referrer"/><span aria-hidden="true">▶</span></div>
      <div className="story-card-content"><span className="story-category">{categories[story.category] || story.category}</span><h3>{story.title}</h3><p>{story.description}</p><small>{story.activityCount ? story.activityCount + ' hoạt động · ' + catalog.data!.audienceLabel : 'Cùng xem · hoạt động đang được duyệt'}</small>
        <div className="story-card-progress">{story.progress.completedActivities ? '✓ Đã hoàn thành hoạt động' : story.progress.confirmedViews ? '♡ Đã tự xác nhận sau khi xem' : 'Bắt đầu khám phá →'}</div></div>
    </Link>)}</div>
    {!stories.length && <div className="story-empty"><span>🔎</span><h3>Pip chưa tìm thấy truyện này</h3><button className="story-button" onClick={() => { setQuery(''); setCategory('ALL') }}>Xem tất cả truyện</button></div>}
    <p className="story-note">Video được nhúng từ YouTube của nhà phát hành. Ba mẹ cùng con lựa chọn nội dung phù hợp nhé.</p>
  </>
}
function Watch({ studentId }: { studentId: number }) {
  const { storyId } = useParams()
  const detail = useResource<StoryDetail>('/stories/' + storyId + '?studentId=' + studentId)
  return detail.loading ? <Loading/> : detail.error ? <ErrorPanel message={detail.error} onRetry={detail.reload}/>
    : detail.data ? <WatchContent key={studentId + ':' + storyId} detail={detail.data}/> : null
}
function WatchContent({ detail }: { detail: StoryDetail }) {
  const navigate = useNavigate(), story = detail.story
  const [ended, setEnded] = useState(false), [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [requestId] = useState(() => crypto.randomUUID())
  const [reportedEnded, setReportedEnded] = useState<boolean | null>(null)
  const start = async () => {
    if (busy || !confirmed) return
    setBusy(true); setError('')
    const evidence = reportedEnded ?? ended
    setReportedEnded(evidence)
    try {
      const response = await api.post<StorySession>('/stories/sessions', { studentId: detail.studentId, storyId: story.id, requestId, confirmed: true, clientReportedEnded: evidence })
      navigate(root + '/hoat-dong/' + response.data.id)
    } catch (error) { setError(apiError(error)) } finally { setBusy(false) }
  }
  return <><Link className="story-back" to={root}>← Về kệ truyện</Link><div className="story-watch-title"><span className="story-eyebrow">{categories[story.category]} · {detail.audienceLabel}</span><h1>{story.title}</h1><p>{story.description}</p></div>
    <StoryPlayer youtubeId={story.youtubeId} title={story.title} sourceUrl={story.sourceUrl} onEnded={() => setEnded(true)}/>
    <section className="story-after"><div><span className="story-eyebrow">SAU KHI XEM</span><h2>Mình sẵn sàng khám phá chưa?</h2><p>{ended ? 'Trình phát đã báo đến cuối video. Con có thể chọn làm hoạt động khi sẵn sàng.' : 'Con có thể xem cùng ba mẹ rồi xác nhận để làm hoạt động.'}</p>
      <label className="story-confirm"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)}/>Con đã xem và sẵn sàng làm hoạt động</label>
      <p className="story-note">Đây là xác nhận của con, không phải bằng chứng đã xem hết video.</p>
      {story.activityStatus !== 'AVAILABLE' && <p className="story-pending" role="status">{story.activityStatus === 'CONTENT_PENDING' ? 'Pip đang duyệt câu hỏi cho truyện này. Mình vẫn có thể lưu lời xác nhận sau khi xem.' : 'Hiện có hoạt động cho mầm non và lớp 1. Hồ sơ này vẫn có thể lưu lời xác nhận sau khi xem.'}</p>}
      {error && <div role="alert" className="story-error">{error}</div>}
      <button type="button" className="story-button" disabled={!confirmed || busy} onClick={() => void start()}>{busy ? 'Đang lưu…' : story.activityCount ? 'Cùng Pip làm hoạt động →' : 'Lưu xác nhận của con'}</button></div><Mascot waving/></section>
  </>
}
function SessionScreen({ studentId, readOnly = false }: { studentId: number; readOnly?: boolean }) {
  const { sessionId } = useParams()
  const session = useResource<StorySession>('/stories/sessions/' + sessionId)
  if (session.loading) return <Loading/>
  if (session.error) return <ErrorPanel message={session.error} onRetry={session.reload}/>
  if (!session.data) return null
  if (session.data.studentId !== studentId) return <div className="story-empty"><Mascot/><h2>Hoạt động này thuộc hồ sơ khác</h2><p>Ba mẹ chọn đúng hồ sơ để tiếp tục nhé.</p><Link className="story-button" to={root}>Về kệ truyện</Link></div>
  return <Activity key={session.data.id + ':' + studentId} initial={session.data} readOnly={readOnly}/>
}
function Activity({ initial, readOnly }: { initial: StorySession; readOnly: boolean }) {
  const [session, setSession] = useState(initial), [started, setStarted] = useState(initial.answered > 0)
  const [selected, setSelected] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [feedback, setFeedback] = useState(false)
  const [pending, setPending] = useState<{ requestId: string; optionId: string; questionIndex: number } | null>(null)
  const audio = useReadingAudio(), navigate = useNavigate()
  const question = session.questions[session.answered]
  const send = async () => {
    if (!selected || busy) return
    stopReadingAudio()
    const input = pending || { requestId: crypto.randomUUID(), optionId: selected, questionIndex: session.answered }
    setPending(input); setBusy(true); setError('')
    try {
      const result = await api.post<StorySession>('/stories/sessions/' + session.id + '/answers', input)
      setSession(result.data); setFeedback(true); setPending(null); setSelected('')
      if (result.data.completed) navigate(root + '/ket-qua/' + session.id, { replace: true })
    } catch (error) { setError(apiError(error)) } finally { setBusy(false) }
  }
  if (!session.totalQuestions || session.completed || readOnly) return <Result session={session} readOnly={readOnly}/>
  if (!started) return <section className="story-pip-invite"><Mascot waving/><span className="story-eyebrow">CÙNG PIP KHÁM PHÁ</span><h1>Giỏi quá! Bây giờ Pip có vài câu hỏi nhỏ dành cho con nhé!</h1><p>{session.audienceLabel} · {session.totalQuestions} câu hỏi nhỏ của truyện “{session.title}”</p><button className="story-button" onClick={() => setStarted(true)}>Mình bắt đầu nhé →</button></section>
  if (feedback) {
    const result = session.answers.at(-1)!
    return <section className="story-feedback"><span aria-hidden="true">{result.correct ? '⭐' : '🌱'}</span><h1>{result.correct ? 'Con tìm được rồi!' : 'Mình cùng khám phá thêm nhé!'}</h1><p>{result.explanation}</p><button className="story-button" onClick={() => setFeedback(false)}>Câu tiếp theo →</button><p>{session.answered}/{session.totalQuestions} câu đã trả lời</p></section>
  }
  return <><Link className="story-back" to={root}>← Về kệ truyện</Link><section className="story-activity">
    <div className="story-activity-top"><span>{session.audienceLabel} · Câu {session.answered + 1}/{session.totalQuestions}</span><progress value={session.answered} max={session.totalQuestions}/></div>
    <div className="story-question-title"><h1>{question.prompt}</h1><button className="story-button story-button-soft" onClick={() => void audio.speak(question.prompt)}>🔊 Nghe câu hỏi</button></div>
    <div className="story-options" role="group" aria-label="Chọn câu trả lời">{question.options.map(option => <button type="button" key={option.id} className={selected === option.id ? 'is-selected' : ''} aria-pressed={selected === option.id} disabled={busy || !!pending} onClick={() => setSelected(option.id)}><span aria-hidden="true">{option.icon}</span><strong>{option.label}</strong></button>)}</div>
    {audio.message && <p className="story-note" role="status">{audio.message}</p>}{error && <p className="story-error" role="alert">{error}</p>}
    <button className="story-button" disabled={!selected || busy} onClick={() => void send()}>{busy ? 'Đang lưu câu trả lời…' : pending ? 'Thử gửi lại lựa chọn' : 'Con chọn câu này ✓'}</button>
  </section></>
}
function Result({ session, readOnly }: { session: StorySession; readOnly: boolean }) {
  const query = readOnly ? '?studentId=' + session.studentId : ''
  return <section className="story-result" data-testid="story-result"><Mascot waving/><span className="story-eyebrow">{session.completed ? 'MỘT ĐIỀU HAY ĐÃ ĐƯỢC LƯU' : 'HÀNH TRÌNH KỂ CHUYỆN'}</span><h1>{session.completed ? 'Con đã hoàn thành hoạt động!' : session.totalQuestions ? 'Hoạt động đang được khám phá' : 'Đã lưu lời xác nhận của con'}</h1><h2>{session.title}</h2>
    <p>{session.audienceLabel} · {new Date(session.completedAt || session.confirmedAt).toLocaleString('vi-VN')}</p>
    {session.totalQuestions > 0 ? <><strong className="story-result-count">{session.correct}/{session.totalQuestions}<small>câu đúng</small></strong><progress value={session.answered} max={session.totalQuestions}/><p>{session.answered}/{session.totalQuestions} câu đã trả lời</p></> : <p className="story-pending">{session.activityStatus === 'CONTENT_PENDING' ? 'Câu hỏi đang được duyệt theo nội dung thật. Hoạt động chưa được đánh dấu hoàn thành.' : 'Chưa có hoạt động phù hợp cho cấp học này.'}</p>}
    {!!session.understood.length && <div className="story-understood"><h3>Những ý con đã chọn đúng</h3><ul>{session.understood.map((text, i) => <li key={i}>✓ {text}</li>)}</ul></div>}
    {session.lesson && <div className="story-lesson"><span>🌱</span><div><h3>Bài học mang theo</h3><p>{session.lesson}</p></div></div>}
    {session.completed && <p>{session.encouragement}</p>}
    {session.answers.length > 0 && <details className="story-review"><summary>Cùng xem lại các câu trả lời</summary>{session.answers.map(answer => <article key={answer.questionId}><h4>{session.questions.find(q => q.id === answer.questionId)?.prompt}</h4><p>{answer.correct ? '✓ ' : '♡ '}{session.questions.find(q => q.id === answer.questionId)?.options.find(o => o.id === answer.optionId)?.label}</p><p>{answer.explanation}</p></article>)}</details>}
    <p className="story-note">Đã lưu xác nhận sẵn sàng sau khi xem; không khẳng định con đã xem hết video.</p><div className="story-result-actions"><Link className="story-button" to={root + (readOnly ? '' : '/hanh-trinh') + query}>Xem hành trình →</Link>{!readOnly && <Link className="story-button story-button-soft" to={root}>Chọn truyện tiếp theo</Link>}</div>
  </section>
}
