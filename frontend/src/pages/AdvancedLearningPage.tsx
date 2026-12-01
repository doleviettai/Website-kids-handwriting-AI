import { useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { useWorkspace } from '../context/workspace-context'
import { useResource } from '../hooks/useResource'
import { useReadingActivity } from '../hooks/useReadingActivity'
import { useReadingAudio } from '../hooks/useReadingAudio'
import { ReadingAudioPlayer } from '../components/ReadingAudioPlayer'
import { Mascot } from '../components/Artwork'
import { ReadingArt } from '../components/ReadingArt'
import { Loading, ErrorPanel } from '../components/Feedback'
import { LearningSession } from '../components/learning/LearningSession'
import type { LearningHistory, LearningPreferences, LearningSummary } from '../components/learning/learning-types'
import type { ReadingLesson } from '../components/reading-types'
import './NumbersPage.css'
import './AdvancedLearningPage.css'

type AdvancedCatalog={activities:{id:string;title:string;description:string}[];examples:{itemId:string;onset:string;rhyme:string;parts:string[]}[]}
const ACTIVITIES=[
  {type:'INITIAL_SOUND',slug:'am-dau',title:'Âm đầu thân quen',description:'Lắng nghe và tìm âm đầu trong từ.',art:'cat',tone:'peach'},
  {type:'RHYME',slug:'van-vui',title:'Khu vườn vần vui',description:'Khám phá những từ có phần vần quen thuộc.',art:'flower',tone:'mint'},
  {type:'BLEND',slug:'ghep-am',title:'Xưởng ghép âm',description:'Nghe từng phần rồi tìm từ được ghép lại.',art:'book',tone:'lavender'},
  {type:'IMAGE_WORD',slug:'hinh-va-tu',title:'Bức hình tìm tên',description:'Ghép một bức hình với từ tiếng Việt.',art:'apple',tone:'rose'},
  {type:'AUDIO_MEMORY',slug:'tri-nho-am-thanh',title:'Đôi tai ghi nhớ',description:'Lật thẻ, nghe âm và tìm những đôi bạn.',art:'butterfly',tone:'blue'},
  {type:'MISSING_LETTER',slug:'chu-cai-con-thieu',title:'Chữ cái trốn tìm',description:'Tìm chữ còn thiếu để hoàn thành một từ.',art:'pen',tone:'yellow'},
  {type:'MISSING_NUMBER',slug:'con-so-con-thieu',title:'Con số bí mật',description:'Tìm một con số đang trốn trong dãy.',art:'bag',tone:'mint'},
  {type:'DAILY_CHALLENGE',slug:'thu-thach-moi-ngay',title:'Hộp quà hôm nay',description:'Một hành trình nhỏ khác nhau mỗi ngày.',art:'book',tone:'peach'},
]

export function AdvancedLearningPage(){
  const {students,selected}=useWorkspace()
  if(students.loading)return <Loading message="Pip đang mở xưởng khám phá…"/>
  if(students.error)return <ErrorPanel message={students.error} onRetry={students.reload}/>
  if(!selected)return <div className="reading-module advanced-module"><div className="rd-empty"><Mascot waving/><h1>Mình cùng khám phá thêm nhé!</h1><p>Ba mẹ chọn hồ sơ để lưu hành trình của riêng bé.</p><Link className="rd-button rd-primary" to="/ho-so">Chọn hồ sơ bé →</Link></div></div>
  return <AdvancedWorkspace key={selected.id} studentId={selected.id} nickname={selected.nickname}/>
}

function AdvancedWorkspace({studentId,nickname}:{studentId:number;nickname:string}){
  useReadingActivity(studentId,'learning')
  const {pathname}=useLocation()
  const preferences=useResource<LearningPreferences>(`/learning/students/${studentId}/preferences`)
  const catalog=useResource<AdvancedCatalog>('/learning/vietnamese')
  const summary=useResource<LearningSummary>(`/learning/students/${studentId}/summary`,pathname)
  if(preferences.loading||catalog.loading)return <Loading message="Đang chuẩn bị những thử thách nhỏ…"/>
  if(preferences.error||catalog.error)return <ErrorPanel message={preferences.error||catalog.error!} onRetry={()=>{preferences.reload();catalog.reload()}}/>
  if(!preferences.data||!catalog.data)return null
  return <div className="reading-module advanced-module" data-testid="advanced-module"><div className="rd-module-bar"><Link className="rd-module-brand" to="/hoc-nang-cao"><span className="rd-brand-mark av-brand">a+</span><span>Xưởng khám phá<small>GHÉP ÂM, TÌM VẦN, THÊM ĐIỀU HAY</small></span></Link><div className="rd-header-earned"><span>✦ <strong>{summary.data?.rewards.stars??'—'}</strong></span><span>Cấp <strong>{summary.data?.rewards.level??'—'}</strong></span></div></div><nav className="rd-nav" aria-label="Điều hướng khám phá nâng cao"><NavLink to="/hoc-nang-cao" end>Khám phá</NavLink><NavLink to="/hoc-nang-cao/am-va-van">Âm & vần</NavLink><NavLink to="/hoc-nang-cao/hanh-trinh">Hành trình</NavLink><Link to="/vuong-quoc-so/ba-me">Lộ trình của bé</Link></nav><ReadingAudioPlayer/><Routes><Route index element={<AdvancedHome nickname={nickname} catalog={catalog.data} summary={summary.data} ageBand={preferences.data.ageBand}/>}/><Route path="am-va-van" element={<PhonicsLibrary catalog={catalog.data}/>}/><Route path="hoat-dong/:activity" element={<AdvancedActivity studentId={studentId} preferences={preferences.data} onActivity={summary.reload}/>}/><Route path="hanh-trinh" element={<AdvancedJourney studentId={studentId} summary={summary.data} error={summary.error} reload={summary.reload}/>}/><Route path="*" element={<Navigate to="/hoc-nang-cao" replace/>}/></Routes></div>
}

function AdvancedHome({nickname,catalog,summary,ageBand}:{nickname:string;catalog:AdvancedCatalog;summary:LearningSummary|null;ageBand:string}){
  const available=new Set(catalog.activities.map((activity)=>activity.id))
  return <div data-testid="advanced-home"><section className="av-hero"><div><span className="rd-eyebrow">NHỮNG MẢNH GHÉP NHỎ, KHÁM PHÁ THẬT TO</span><h1>{nickname} cùng Pip<br/><em>ghép thêm điều hay!</em></h1><p>Từ một âm đầu đến một từ trọn vẹn. Mình cùng nghe, thử, ghi nhớ và khám phá tiếng Việt theo cách thật vui.</p><Link className="rd-button rd-primary" to="/hoc-nang-cao/am-va-van">Ghé khu vườn âm & vần →</Link></div><div className="av-hero-art"><div className="av-floating-syllable">m<span>+</span>èo</div><Mascot waving/><ReadingArt kind="cat"/></div></section><div className="rd-home-stats"><div><span className="rd-stat-symbol rd-tone-lavender">Aa</span><p><strong>{summary?.vietnamese.practicedItems??'—'}</strong><span>Nội dung đã luyện</span></p></div><div><span className="rd-stat-symbol rd-tone-peach">✓</span><p><strong>{summary?.vietnamese.correctAttempts??'—'}</strong><span>Câu trả lời khớp</span></p></div><div><span className="rd-stat-symbol rd-tone-mint">✦</span><p><strong>{summary?.vietnamese.completedSessions??'—'}</strong><span>Hoạt động hoàn thành</span></p></div></div><div className="rd-section-title rd-section-compact"><div><span className="rd-eyebrow">BÉ CHỌN MỘT THỬ THÁCH NHỎ</span><h2>Chạm một chút, học thêm một chút</h2></div></div><div className="av-activity-grid">{ACTIVITIES.filter((activity)=>available.has(activity.type)&&(activity.type!=='MISSING_NUMBER'||ageBand!=='3-4')).map((activity)=><Link key={activity.type} data-testid="advanced-activity" to={`/hoc-nang-cao/hoat-dong/${activity.slug}`} className={`av-activity rd-tone-${activity.tone}`}><div><ReadingArt kind={activity.art}/></div><span className="rd-card-kicker">{activity.type==='AUDIO_MEMORY'?'LẮNG NGHE & GHI NHỚ':activity.type==='DAILY_CHALLENGE'?'MỖI NGÀY MỘT NIỀM VUI':'CHƠI CÙNG TIẾNG VIỆT'}</span><h3>{activity.title}</h3><p>{activity.description}</p><b aria-hidden="true">↗</b></Link>)}</div><p className="av-learning-note">Âm và vần ở đây là nội dung học có đáp án. Hệ thống không chấm độ chuẩn âm vị hoặc thanh điệu của giọng bé.</p><div className="rd-writing-door"><Link to="/hoc-doc">Bé muốn luyện đọc? →</Link><Link to="/vuong-quoc-so">Ghé vương quốc số →</Link></div></div>
}

function PhonicsLibrary({catalog}:{catalog:AdvancedCatalog}){
  const lessons=useResource<ReadingLesson[]>('/reading/lessons')
  const [query,setQuery]=useState('')
  const sound=useReadingAudio()
  if(lessons.loading)return <Loading/>
  if(lessons.error)return <ErrorPanel message={lessons.error} onRetry={lessons.reload}/>
  const items=lessons.data?.flatMap((lesson)=>lesson.items)??[]
  const examples=catalog.examples.filter((example)=>{const item=items.find((value)=>value.id===example.itemId);return item&&(!query||item.text.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')))})
  return <div><div className="rd-section-title"><div><span className="rd-eyebrow">MỖI TỪ LÀ MỘT KHÁM PHÁ</span><h1>Khu vườn âm và vần</h1><p>Nghe từ trọn vẹn, nhìn từng phần để làm quen với cách ghép tiếng.</p></div></div><label className="rd-search nm-search"><span aria-hidden="true">⌕</span><input aria-label="Tìm từ học âm và vần" placeholder="Tìm một từ quen thuộc…" value={query} onChange={(event)=>setQuery(event.target.value)}/></label><div className="av-phonics-grid">{examples.map((example)=>{const item=items.find((value)=>value.id===example.itemId)!;return <article key={example.itemId}><ReadingArt kind={item.illustration} text={item.text}/><h2>{item.text}</h2><dl><div><dt>Âm đầu</dt><dd>{example.onset||'—'}</dd></div><div><dt>Phần vần</dt><dd>{example.rhyme}</dd></div></dl><div className="av-parts">{example.parts.map((part,index)=><span key={index}>{part}</span>)}</div><button className="rd-button rd-soft" onClick={()=>void sound.speak(item.text)}>♫ Nghe từ mẫu</button><Link className="rd-text-link" to={`/hoc-doc/luyen-doc/${item.id}`}>Bé đọc từ này →</Link></article>})}</div>{!examples.length&&<div className="rd-empty"><p>Chưa tìm thấy từ này trong khu vườn.</p><button className="rd-button rd-soft" onClick={()=>setQuery('')}>Xem tất cả từ</button></div>}</div>
}

function AdvancedActivity({studentId,preferences,onActivity}:{studentId:number;preferences:LearningPreferences;onActivity:()=>void}){
  const {activity}=useParams()
  const definition=ACTIVITIES.find((value)=>value.slug===activity)
  if(!definition)return <Navigate to="/hoc-nang-cao" replace/>
  if(definition.type==='MISSING_NUMBER'&&preferences.ageBand==='3-4')return <div className="rd-empty"><Mascot waving/><h2>Mình làm quen với đếm và nghe số trước nhé!</h2><p>Tìm số còn thiếu dành cho lộ trình 5 tuổi trở lên. Ba mẹ có thể điều chỉnh khi bé sẵn sàng.</p><div className="rd-action-row"><Link className="rd-button rd-primary" to="/vuong-quoc-so">Ghé vương quốc số →</Link><Link className="rd-button rd-soft" to="/vuong-quoc-so/ba-me">Điều chỉnh lộ trình</Link></div></div>
  return <LearningSession key={`${studentId}:${definition.type}`} studentId={studentId} domain="VIETNAMESE" activityType={definition.type} title={definition.title} description={definition.description} ageBand={preferences.ageBand} difficulty={preferences.difficulty} home="/hoc-nang-cao" onActivity={onActivity}/>
}

function AdvancedJourney({studentId,summary,error,reload}:{studentId:number;summary:LearningSummary|null;error:string|null;reload:()=>void}){
  const [page,setPage]=useState(0)
  const history=useResource<LearningHistory>(`/learning/students/${studentId}/history?page=${page}`)
  return <div><div className="rd-section-title"><div><span className="rd-eyebrow">TỪ NHỮNG LẦN BÉ THỬ</span><h1>Hành trình khám phá thêm</h1><p>Những hoạt động học thật được lưu trong hồ sơ bé.</p></div><button className="rd-button rd-soft" onClick={()=>{reload();history.reload()}}>↻ Làm mới</button></div>{error?<ErrorPanel message={error} onRetry={reload}/>:!summary?<Loading/>:<div className="rd-summary-stats"><div><strong>{summary.vietnamese.attempts}</strong><p>Câu hỏi đã trả lời</p></div><div><strong>{summary.vietnamese.correctAttempts}</strong><p>Câu khớp đáp án</p></div><div><strong>{summary.vietnamese.completedSessions}</strong><p>Hoạt động hoàn thành</p></div><div><strong>{summary.rewards.xp}</strong><p>Kinh nghiệm toàn hành trình</p></div></div>}<section className="rd-history"><h2>Nhật ký học tập</h2>{history.loading?<Loading/>:history.error?<ErrorPanel message={history.error} onRetry={history.reload}/>:!history.data?.content.length?<div className="rd-empty"><Mascot/><h3>Hôm nay mình bắt đầu nhé!</h3><Link className="rd-button rd-primary" to="/hoc-nang-cao">Chọn hoạt động →</Link></div>:<><div className="nm-learning-history">{history.data.content.map((row)=><article key={row.id}><span>{row.domain==='VIETNAMESE'?'Aa':'123'}</span><div><strong>{ACTIVITIES.find((activity)=>row.domain==='VIETNAMESE'&&activity.type===row.activityType)?.title||'Khám phá các con số'}</strong><small>{new Date(row.completedAt||row.startedAt).toLocaleString('vi-VN')}</small></div><p>{row.correct}/{row.answered} câu khớp</p><b>{row.completedAt?'✓ Hoàn thành':'Đang khám phá'}</b></article>)}</div><div className="rd-pagination"><button className="rd-button rd-soft" disabled={!page} onClick={()=>setPage((value)=>value-1)}>← Trang trước</button><span>Trang {page+1}/{history.data.totalPages||1}</span><button className="rd-button rd-soft" disabled={page+1>=history.data.totalPages} onClick={()=>setPage((value)=>value+1)}>Trang sau →</button></div></>}</section><div className="rd-writing-door"><Link to="/hoc-doc/ba-me">Góc ba mẹ học đọc →</Link><Link to="/vuong-quoc-so/ba-me">Điều chỉnh lộ trình và thời lượng →</Link></div></div>
}
