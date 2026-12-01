import { useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { useWorkspace } from '../context/workspace-context'
import { useResource } from '../hooks/useResource'
import { useReadingAudio } from '../hooks/useReadingAudio'
import { useReadingActivity } from '../hooks/useReadingActivity'
import { Mascot } from '../components/Artwork'
import { Loading, ErrorPanel } from '../components/Feedback'
import { ReadingArt, ReadingLandscape } from '../components/ReadingArt'
import { ReadingPractice } from '../components/ReadingPractice'
import { READING_WORLDS } from '../components/reading-types'
import type { ReadingHistory, ReadingLesson, ReadingSummary } from '../components/reading-types'
import { ReadingGames } from './ReadingGames'
import './ReadingPage.css'

export function ReadingPage() {
  const { selected, students } = useWorkspace()
  const { pathname } = useLocation()
  useReadingActivity(selected?.id ?? null)
  const sound = useReadingAudio()
  const lessons = useResource<ReadingLesson[]>('/reading/lessons')
  const summary = useResource<ReadingSummary>(selected ? `/reading/students/${selected.id}/summary` : null, pathname)
  if (students.loading) return <Loading message="Pip đang mở thế giới của bé…" />
  if (students.error) return <ErrorPanel message={students.error} onRetry={students.reload} />
  if (!selected) return <div className="reading-module"><div className="rd-empty"><Mascot waving /><span className="rd-eyebrow">CHÀO MỪNG ĐẾN THẾ GIỚI TIẾNG VIỆT</span><h1>Mình làm quen trước nhé!</h1><p>Ba mẹ tạo hoặc chọn hồ sơ để lưu hành trình học đọc của riêng bé.</p><Link className="rd-button rd-primary" to="/ho-so">Thêm hồ sơ của bé →</Link><Link className="rd-back" to="/">Về góc học tập</Link></div></div>
  return <div className="reading-module" key={selected.id}>
    <div className="rd-module-bar"><Link to="/hoc-doc" className="rd-module-brand"><span className="rd-brand-mark">Aa</span><span>Thế giới tiếng Việt<small>CÙNG PIP KHÁM PHÁ MỖI NGÀY</small></span></Link><div className="rd-header-earned"><span title="Sao từ những hoạt động đã hoàn thành">✦ <strong>{summary.data?.stars ?? '—'}</strong></span><span>Cấp <strong>{summary.data?.level ?? '—'}</strong></span></div></div>
    <div className="rd-nav-row"><nav className="rd-nav" aria-label="Điều hướng học đọc"><NavLink to="/hoc-doc" end>Khám phá</NavLink><NavLink to="/hoc-doc/tro-choi">Sân chơi</NavLink><NavLink to="/hoc-doc/thanh-tich">Thành tích</NavLink><NavLink to="/hoc-doc/hanh-trinh">Hành trình</NavLink><NavLink to="/hoc-doc/ba-me">Góc ba mẹ</NavLink></nav><details className="rd-sound-options"><summary aria-label="Cài đặt âm thanh">♫</summary><div><label><input type="checkbox" checked={!sound.muted} onChange={(event) => sound.setMuted(!event.target.checked)} />Bật âm thanh</label><label><input type="checkbox" checked={sound.musicEnabled} onChange={(event) => sound.setMusicEnabled(event.target.checked)} />Nhạc nền nhẹ</label><label>Âm lượng<input aria-label="Âm lượng học đọc" type="range" min="0" max="1" step=".1" value={sound.volume} onChange={(event) => sound.setVolume(Number(event.target.value))} /></label></div></details></div>
    {summary.error && <div className="rd-summary-error" role="status">Chưa tải được tiến độ của bé. <button type="button" onClick={summary.reload}>Tải lại</button></div>}
    {lessons.loading ? <Loading message="Đang mở những bài học nhỏ…" /> : lessons.error ? <ErrorPanel message={lessons.error} onRetry={lessons.reload} /> : <Routes>
      <Route index element={<ReadingHome nickname={selected.nickname} lessons={lessons.data ?? []} summary={summary.data} />} />
      <Route path="the-gioi/:category" element={<ReadingWorld lessons={lessons.data ?? []} summary={summary.data} />} />
      <Route path="luyen-doc/:itemId" element={<PracticeRoute lessons={lessons.data ?? []} studentId={selected.id} onActivity={summary.reload} />} />
      <Route path="tro-choi" element={<ReadingGames studentId={selected.id} onActivity={summary.reload} />} />
      <Route path="tro-choi/:gameSlug" element={<ReadingGames studentId={selected.id} onActivity={summary.reload} />} />
      <Route path="thanh-tich" element={<ReadingAchievements lessons={lessons.data ?? []} summary={summary.data} error={summary.error} reload={summary.reload} />} />
      <Route path="hanh-trinh" element={<ReadingJourney key={selected.id} studentId={selected.id} nickname={selected.nickname} summary={summary.data} error={summary.error} reload={summary.reload} />} />
      <Route path="ba-me" element={<ReadingJourney key={`${selected.id}:parent`} parent studentId={selected.id} nickname={selected.nickname} summary={summary.data} error={summary.error} reload={summary.reload} />} />
      <Route path="chu-cai" element={<Navigate to="/hoc-doc/the-gioi/alphabet" replace />} />
      <Route path="*" element={<Navigate to="/hoc-doc" replace />} />
    </Routes>}
  </div>
}

function ReadingHome({ nickname, lessons, summary }: { nickname: string; lessons: ReadingLesson[]; summary: ReadingSummary | null }) {
  const learned = new Set(summary?.progress.map((value) => value.itemId))
  const next = lessons.flatMap((lesson) => lesson.items).find((item) => !learned.has(item.id)) ?? lessons[0]?.items[0]
  return <div data-testid="reading-home">
    <section className="rd-hero"><div className="rd-hero-copy"><span className="rd-eyebrow">MỖI TIẾNG NÓI, MỘT ĐIỀU KỲ DIỆU</span><h1>Chào {nickname},<br />mình cùng <em>khám phá!</em></h1><p>Một khu vườn đầy chữ cái, những người bạn nhỏ và thật nhiều câu chuyện đang đợi bé.</p>{next && <Link className="rd-button rd-primary" to={`/hoc-doc/luyen-doc/${next.id}`}>{summary?.attempts ? 'Tiếp tục hành trình' : 'Bé bắt đầu nhé'}<span>→</span></Link>}<span className="rd-hero-note">Nghe một chút. Đọc một chút. Vui thật nhiều.</span></div><div className="rd-hero-scene"><ReadingLandscape /><div className="rd-floating-letter rd-float-one">A<span>a</span></div><div className="rd-floating-letter rd-float-two">B<span>b</span></div><div className="rd-scene-cat"><ReadingArt kind="cat" /></div><Mascot className="rd-scene-pip" waving /><span className="rd-scene-message">Hôm nay bé muốn học gì?</span></div></section>
    <div className="rd-home-stats"><div><span className="rd-stat-symbol rd-tone-lavender">Aa</span><p><strong>{summary?.practicedItems ?? '—'}</strong><span>Nội dung đã luyện</span></p></div><div><span className="rd-stat-symbol rd-tone-peach">♫</span><p><strong>{summary?.attempts ?? '—'}</strong><span>Bài đọc đã lưu</span></p></div><div><span className="rd-stat-symbol rd-tone-mint">✦</span><p><strong>{summary?.completedGames ?? '—'}</strong><span>Trò chơi hoàn thành</span></p></div></div>
    <div className="rd-section-title rd-section-compact"><div><span className="rd-eyebrow">MỖI THẾ GIỚI, MỘT NIỀM VUI</span><h2>Bé chọn một nơi để khám phá</h2></div><span className="rd-handwritten">Đi cùng Pip nhé! <span>↘</span></span></div>
    <div className="rd-world-grid">{READING_WORLDS.map((world) => { const items = worldItems(lessons, world.id); const completed = items.filter((item) => learned.has(item.id)).length; return <Link data-testid="world-card" key={world.id} className={`rd-world-card rd-tone-${world.tone}`} to={`/hoc-doc/the-gioi/${world.id}`}><div className="rd-world-art">{world.id === 'alphabet' ? <div className="rd-alphabet-art"><span>A</span><span>b</span><span>c</span></div> : <ReadingArt kind={world.art} />}</div><div className="rd-world-copy"><span className="rd-card-kicker">{world.label} · {items.length} nội dung</span><h3>{world.title}</h3><p>{world.description}</p><div className="rd-world-bottom"><span>{completed ? `${completed} nội dung đã ghé thăm` : 'Một thế giới mới đang chờ'}</span><b aria-hidden="true">↗</b></div></div></Link> })}</div>
    <section className="rd-game-banner"><div className="rd-banner-art"><ReadingArt kind="butterfly" /><span>✦</span></div><div><span className="rd-eyebrow">NGHỈ MỘT CHÚT, HỌC THÊM MỘT CHÚT</span><h2>Mình ra sân chơi thôi!</h2><p>Ghép chữ, nối hình, lắng nghe và khám phá bí mật cùng Pip.</p></div><Link className="rd-button rd-primary" to="/hoc-doc/tro-choi" data-testid="reading-games">Chọn trò chơi →</Link></section>
    <div className="rd-writing-door"><span>Đọc vui rồi, mình thử viết nhé?</span><Link to="/luyen-tap/chu-don">Ghé góc luyện viết <span>→</span></Link></div>
  </div>
}

function worldItems(lessons: ReadingLesson[], category: string) {
  const categories = category === 'plants' ? ['plants', 'flowers', 'nature'] : category === 'sentences' ? ['words', 'sentences'] : [category]
  return lessons.filter((lesson) => categories.includes(lesson.category)).flatMap((lesson) => lesson.items)
}

function ReadingWorld({ lessons, summary }: { lessons: ReadingLesson[]; summary: ReadingSummary | null }) {
  const { category = 'alphabet' } = useParams()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const sound = useReadingAudio()
  const world = READING_WORLDS.find((value) => value.id === category)
  const items = worldItems(lessons, category)
  if (!world) return <Navigate to="/hoc-doc" replace />
  const learned = new Set(summary?.progress.map((value) => value.itemId))
  const categoryFilters = category === 'plants' ? [{ id:'plants', name:'Cây xanh' }, { id:'flowers', name:'Các loài hoa' }, { id:'nature', name:'Thiên nhiên' }] : category === 'sentences' ? [{ id:'words',name:'Từ đầu tiên' },{ id:'sentences',name:'Câu ngắn' }] : category === 'animals' ? [{id:'domestic',name:'Gần gũi'},{id:'wild',name:'Trong rừng'},{id:'water',name:'Dưới nước'},{id:'sky',name:'Chim & côn trùng'}] : []
  const animalGroups: Record<string,string[]> = { domestic:['chó','mèo','gà','vịt','trâu','bò','lợn','ngựa','thỏ'], wild:['voi','hổ','sư tử','khỉ','hươu','gấu','hươu cao cổ'], water:['cá','tôm','cua','cá heo'], sky:['chim','chim sẻ','bướm','ong','kiến'] }
  const visible = items.filter((item) => (!query || item.text.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'))) && (filter === 'all' || (category === 'animals' ? animalGroups[filter]?.includes(item.text) : item.lessonId === filter)))
  return <div><Link className="rd-back" to="/hoc-doc">← Về bản đồ khám phá</Link><section className={`rd-world-heading rd-tone-${world.tone}`}><div><span className="rd-eyebrow">{items.length} ĐIỀU NHỎ ĐỂ KHÁM PHÁ</span><h1>{world.title}</h1><p>{world.description}</p><span className="rd-world-learned">{items.filter((item) => learned.has(item.id)).length}/{items.length} nội dung đã luyện</span></div><ReadingArt kind={world.art} /></section>
    <div className="rd-world-toolbar"><div className="rd-filters" role="group" aria-label="Lọc nội dung"><button className={filter === 'all' ? 'is-active' : ''} onClick={() => setFilter('all')}>Tất cả</button>{categoryFilters.map((value) => <button key={value.id} className={filter === value.id ? 'is-active' : ''} onClick={() => setFilter(value.id)}>{value.name}</button>)}</div><label className="rd-search"><span className="sr-only">Tìm nội dung học đọc</span><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm một người bạn…" /></label></div>
    <div className={`rd-item-grid ${category === 'alphabet' ? 'rd-alphabet-grid' : ''}`}>{visible.map((item) => <article data-testid="reading-item" key={item.id} className={`rd-item-card ${learned.has(item.id) ? 'is-visited' : ''}`}><Link to={`/hoc-doc/luyen-doc/${item.id}`} aria-label={`Luyện đọc ${item.text}`}>{item.kind === 'LETTER' ? <div className="rd-letter-tile"><strong>{item.uppercase}</strong><span>{item.text}</span></div> : <ReadingArt kind={item.illustration} text={item.text} />}<h2>{item.kind === 'LETTER' ? `${item.uppercase} · ${item.text}` : item.text}</h2>{learned.has(item.id) && <span className="rd-visited" title="Đã có bài luyện được lưu">✓ Đã luyện</span>}</Link><button type="button" className="rd-item-listen" onClick={() => void sound.speak(item.sampleText)}>♫ <span>Nghe mẫu</span></button></article>)}</div>
    {!visible.length && <div className="rd-empty"><h2>Chưa tìm thấy người bạn này.</h2><button className="rd-button rd-soft" onClick={() => { setQuery(''); setFilter('all') }}>Xem tất cả nội dung</button></div>}
    {sound.message && <div className="rd-audio-toast" role="status">{sound.message}<button type="button" onClick={sound.stopAll} aria-label="Dừng âm thanh">■</button></div>}
  </div>
}

function PracticeRoute({ lessons, studentId, onActivity }: { lessons: ReadingLesson[]; studentId: number; onActivity: () => void }) {
  const { itemId } = useParams()
  const items = lessons.flatMap((lesson) => lesson.items)
  const item = items.find((value) => value.id === itemId)
  if (!item) return <div className="rd-empty"><Mascot /><h2>Chưa tìm thấy bài đọc này.</h2><Link className="rd-button rd-primary" to="/hoc-doc">Chọn một bài đọc khác →</Link></div>
  const siblings = items.filter((value) => value.lessonId === item.lessonId)
  const index = siblings.findIndex((value) => value.id === item.id)
  const category = item.lessonId === 'flowers' || item.lessonId === 'nature' ? 'plants' : item.lessonId === 'words' ? 'sentences' : item.lessonId
  return <div data-testid="reading-practice"><div className="rd-practice-breadcrumb"><Link className="rd-back" to={`/hoc-doc/the-gioi/${category}`}>← Về thế giới của bé</Link><span>Bài {index + 1}/{siblings.length}</span></div><ReadingPractice key={`${studentId}:${item.id}`} item={item} studentId={studentId} onSaved={onActivity} /><div className="rd-practice-next">{index > 0 ? <Link className="rd-button rd-soft" to={`/hoc-doc/luyen-doc/${siblings[index-1].id}`}>← Bài trước</Link> : <span />}{index < siblings.length - 1 ? <Link className="rd-button rd-soft" to={`/hoc-doc/luyen-doc/${siblings[index+1].id}`}>Khám phá tiếp →</Link> : <Link className="rd-button rd-soft" to={`/hoc-doc/the-gioi/${category}`}>Về thư viện →</Link>}</div></div>
}

function ReadingAchievements({ lessons, summary, error, reload }: { lessons: ReadingLesson[]; summary: ReadingSummary | null; error: string | null; reload: () => void }) {
  if (error) return <ErrorPanel message={error} onRetry={reload} />
  if (!summary) return <Loading message="Pip đang mở vườn thành tích…" />
  const collection = new Set(summary.collectionItemIds)
  const items = lessons.flatMap((lesson) => lesson.items).filter((item) => item.kind === 'WORD')
  return <div><section className="rd-achievement-hero"><div><span className="rd-eyebrow">TỪ NHỮNG CỐ GẮNG NHỎ</span><h1>Vườn thành tích của bé</h1><p>Mỗi bài đọc, mỗi trò chơi đã hoàn thành<br />đều là một điều thật đáng tự hào.</p><div className="rd-earned"><span>✦ {summary.stars} sao</span><span>{summary.xp} kinh nghiệm</span><span>Cấp {summary.level}</span></div></div><Mascot waving /></section><div className="rd-section-title rd-section-compact"><div><span className="rd-eyebrow">TỪNG BƯỚC, TỪNG NIỀM VUI</span><h2>Những huy hiệu của bé</h2></div><Link to="/hoc-doc/tro-choi" className="rd-text-link">Ghé sân chơi →</Link></div><div className="rd-badge-grid">{summary.badges.map((badge, index) => <article key={badge.id} className={`rd-badge ${badge.earned ? 'is-earned' : ''}`}><div className="rd-medal"><span>{['✦','Aa','♫','♡','✿'][index%5]}</span></div><h3>{badge.title}</h3><p>{badge.description}</p><span className="rd-badge-status">{badge.earned ? '✓ Bé đã đạt được' : 'Cùng cố gắng mỗi ngày'}</span></article>)}</div><div className="rd-section-title rd-section-compact"><div><span className="rd-eyebrow">BỘ SƯU TẬP NHỎ XINH</span><h2>Những người bạn đã gặp</h2></div><span>{collection.size} người bạn</span></div>{!collection.size && <p className="rd-info-note">Bé hoàn thành những hoạt động học để từng người bạn xuất hiện trong bộ sưu tập nhé.</p>}<div className="rd-collection">{items.map((item) => <Link key={item.id} to={`/hoc-doc/luyen-doc/${item.id}`} className={collection.has(item.id) ? 'is-unlocked' : 'is-locked'} aria-label={`${item.text}${collection.has(item.id) ? ', đã gặp' : ', khám phá để làm quen'}`}><ReadingArt kind={item.illustration} text={item.text} /><span>{collection.has(item.id) ? item.text : 'Chưa khám phá'}</span></Link>)}</div></div>
}

function ReadingJourney({ studentId, nickname, summary, error, reload, parent = false }: { studentId: number; nickname: string; summary: ReadingSummary | null; error: string | null; reload: () => void; parent?: boolean }) {
  const { overview } = useWorkspace()
  const [page, setPage] = useState(0)
  const history = useResource<ReadingHistory>(`/reading/students/${studentId}/history?page=${page}`)
  const [onlyUnmatched, setOnlyUnmatched] = useState(false)
  const days = summary?.days.slice(-7) ?? []
  const max = Math.max(1,...days.map((day) => day.attempts + day.gameRounds))
  const rows = history.data?.content.filter((attempt) => !onlyUnmatched || !attempt.comparison.matched) ?? []
  return <div><div className="rd-section-title"><div><span className="rd-eyebrow">{parent ? 'CÙNG CON LỚN LÊN TỪNG NGÀY' : 'MỖI NGÀY MỘT CHÚT TIẾN BỘ'}</span><h1>{parent ? `Ba mẹ đồng hành cùng ${nickname}` : `Hành trình của ${nickname}`}</h1><p>{parent ? 'Lắng nghe sự cố gắng của con qua những hoạt động đã được lưu.' : 'Mỗi lần bé thử, Pip đều nhớ!'}</p></div><button className="rd-button rd-soft" onClick={() => { reload(); history.reload() }}>↻ Làm mới</button></div>
    {error ? <ErrorPanel message={error} onRetry={reload} /> : !summary ? <Loading /> : <><div className="rd-summary-stats">{[{name:'Bài đọc đã lưu',value:summary.attempts,mark:'♫'},{name:'Nội dung đã luyện',value:summary.practicedItems,mark:'Aa'},{name:'Lượt khớp nội dung',value:summary.matchedAttempts,mark:'✓'},{name:'Trò chơi hoàn thành',value:summary.completedGames,mark:'✦'}].map((stat) => <div key={stat.name}><span>{stat.mark}</span><strong>{stat.value}</strong><p>{stat.name}</p></div>)}</div><div className="rd-parent-panels"><section className="rd-activity-chart"><h2>Một tuần của bé</h2><p>Bài đọc và câu hỏi trò chơi đã lưu</p><div className="rd-chart">{days.map((day) => <div key={day.date}><strong>{day.attempts+day.gameRounds}</strong><div><i style={{height:`${(day.attempts+day.gameRounds)/max*100}%`}} /></div><span>{new Date(`${day.date}T12:00:00`).toLocaleDateString('vi-VN',{weekday:'short'})}</span></div>)}</div>{!days.length && <p>Chưa có hoạt động trong khoảng thời gian này.</p>}</section><section className="rd-parent-guidance"><span className="rd-eyebrow">MỘT CHÚT ĐỒNG HÀNH</span><h2>{summary.attempts ? 'Khen con vì đã thử.' : 'Bắt đầu từ một từ quen thuộc.'}</h2><p>{summary.unmatchedAttempts ? 'Khi máy nghe chưa khớp, ba mẹ cho bé nghe lại mẫu và đọc chậm trong không gian yên tĩnh. Kết quả có thể chịu ảnh hưởng của tiếng ồn hoặc khả năng nhận dạng của hệ thống.' : 'Một bài học ngắn, một lời động viên nhẹ nhàng sẽ giúp bé tự tin khám phá tiếng Việt mỗi ngày.'}</p><Link to="/hoc-doc" className="rd-button rd-soft">Cùng con chọn bài →</Link><p className="rd-small-note">Độ khớp văn bản không phải điểm phát âm. Phần thưởng ghi nhận hoạt động đã hoàn thành.</p></section></div></>}
    {parent && summary && <section className="rd-parent-extras"><div><span className="rd-eyebrow">NHỊP HỌC CỦA CON</span><dl><div><dt>Chữ cái đã luyện</dt><dd>{summary.practicedLetters}/29</dd></div><div><dt>Từ đã luyện</dt><dd>{summary.practicedWords}</dd></div><div><dt>Chuỗi ngày hoạt động</dt><dd>{summary.streakDays} ngày</dd></div><div><dt>Thời gian học đang hoạt động</dt><dd>{Math.floor(summary.studySeconds/60)} phút {Math.floor(summary.studySeconds%60)} giây</dd></div><div><dt>Thời lượng bản ghi</dt><dd>{Math.floor(summary.recordedSeconds/60)} phút {Math.floor(summary.recordedSeconds%60)} giây</dd></div></dl><p className="rd-small-note">Thời gian học chỉ tính khi trang học đọc hiển thị và bé có tương tác gần đây.</p></div><div><span className="rd-eyebrow">ĐỌC VÀ VIẾT, CÙNG TIẾN BỘ</span><h3>{overview.data ? `${overview.data.submissions} bài luyện viết đã lưu` : 'Hành trình luyện viết của bé'}</h3><p>Ba mẹ có thể xem nét viết, kết quả và nhận xét ở góc luyện viết.</p><Link className="rd-text-link" to="/phu-huynh">Xem hành trình viết →</Link></div></section>}
    <section className="rd-history"><div className="rd-history-heading"><h2>Nhật ký đọc của bé</h2><label><input type="checkbox" checked={onlyUnmatched} onChange={(event) => setOnlyUnmatched(event.target.checked)} />Chỉ xem bài chưa khớp trong trang</label></div>{history.loading ? <Loading message="Đang mở nhật ký…" /> : history.error ? <ErrorPanel message={history.error} onRetry={history.reload} /> : !history.data?.totalElements ? <div className="rd-empty rd-history-empty"><ReadingArt kind="book" /><h3>Trang đầu tiên đang đợi bé.</h3><p>Bài đọc của bé sẽ xuất hiện ở đây sau khi được nhận diện và lưu.</p><Link className="rd-button rd-primary" to="/hoc-doc">Khám phá bài đầu tiên →</Link></div> : <><div className="rd-history-list">{rows.map((attempt) => <details key={attempt.id}><summary><span className={`rd-history-check ${attempt.comparison.matched ? 'is-match' : ''}`}>{attempt.comparison.matched ? '✓' : '♡'}</span><div><strong>{attempt.expectedText}</strong><span>{new Date(attempt.createdAt).toLocaleString('vi-VN')}</span></div><span className="rd-history-label">{attempt.comparison.matched ? 'Khớp nội dung' : 'Cùng nghe lại'}</span><b aria-hidden="true">⌄</b></summary><div className="rd-history-detail"><div><small>NỘI DUNG MẪU</small><p>{attempt.expectedText}</p></div><div><small>MÁY NGHE ĐƯỢC</small><p>{attempt.transcript || 'Chưa có lời đọc rõ.'}</p></div><p>{attempt.feedback}</p><Link className="rd-text-link" to={`/hoc-doc/luyen-doc/${attempt.itemId}`}>Luyện đọc lại →</Link></div></details>)}</div>{!rows.length && <p className="rd-info-note">Không có bài chưa khớp trong trang này.</p>}<div className="rd-pagination"><button className="rd-button rd-soft" disabled={page === 0} onClick={() => setPage((value) => value-1)}>← Trang trước</button><span>Trang {page+1}/{history.data.totalPages || 1}</span><button className="rd-button rd-soft" disabled={page+1 >= history.data.totalPages} onClick={() => setPage((value) => value+1)}>Trang sau →</button></div></>}</section>
  </div>
}
