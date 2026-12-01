import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { api, apiError } from '../api/client'
import type { AiStatus, SubmissionDetail, WritingTemplate } from '../api/types'
import { useWorkspace } from '../context/workspace-context'
import { useResource } from '../hooks/useResource'
import { useReadingAudio } from '../hooks/useReadingAudio'
import { useReadingActivity } from '../hooks/useReadingActivity'
import { Loading, ErrorPanel } from '../components/Feedback'
import { Mascot } from '../components/Artwork'
import { ReadingAudioPlayer } from '../components/ReadingAudioPlayer'
import { DrawingCanvas } from '../components/DrawingCanvas'
import { SubmissionResult } from '../components/SubmissionResult'
import { LearningSession } from '../components/learning/LearningSession'
import { NumberArtwork } from '../components/learning/NumberArtwork'
import type { AgeBand, LearningHistory, LearningPreferences, LearningSummary, NumberCatalog, NumberItem } from '../components/learning/learning-types'
import './NumbersPage.css'

const ACTIVITIES = [
  { type:'COUNT', slug:'dem-do-vat',title:'Đếm cùng Pip',description:'Chạm mắt vào từng người bạn rồi tìm con số.',mark:'✿',tone:'mint' },
  { type:'MATCH', slug:'noi-so-luong',title:'Đôi bạn số lượng',description:'Nối nhóm đồ vật với con số của mình.',mark:'↔',tone:'peach' },
  { type:'COMPARE', slug:'so-sanh',title:'Ai nhiều hơn nhỉ?',description:'Làm quen với bé hơn, lớn hơn và bằng nhau.',mark:'<>',tone:'blue' },
  { type:'ORDER_ASC', slug:'sap-xep-tang',title:'Bậc thang đi lên',description:'Xếp các số từ bé đến lớn.',mark:'↗',tone:'lavender' },
  { type:'ORDER_DESC', slug:'sap-xep-giam',title:'Bậc thang đi xuống',description:'Xếp các số từ lớn đến bé.',mark:'↘',tone:'yellow' },
  { type:'LISTEN', slug:'nghe-chon-so',title:'Tai xinh tìm số',description:'Nghe tên rồi chọn con số đúng.',mark:'♫',tone:'rose' },
  { type:'MISSING_NUMBER',slug:'tim-so-thieu',title:'Con số trốn tìm',description:'Tìm bạn còn thiếu trong một dãy số.',mark:'?',tone:'peach' },
  { type:'ADD',slug:'phep-cong',title:'Thêm một niềm vui',description:'Cùng đếm thêm, làm quen phép cộng trong 10.',mark:'+',tone:'mint' },
  { type:'SUB',slug:'phep-tru',title:'Bớt đi còn mấy?',description:'Tìm số còn lại qua phép trừ trong 10.',mark:'−',tone:'lavender' },
  { type:'DAILY_CHALLENGE',slug:'thu-thach-hom-nay',title:'Thử thách hôm nay',description:'Năm khám phá nhỏ, dành riêng cho hôm nay.',mark:'✦',tone:'yellow' },
]

export function NumbersPage() {
  const { selected,students }=useWorkspace()
  if(students.loading)return <Loading message="Pip đang mở vương quốc số…" />
  if(students.error)return <ErrorPanel message={students.error} onRetry={students.reload} />
  if(!selected)return <div className="reading-module numbers-module"><div className="rd-empty"><Mascot waving /><h1>Vương quốc số đang đợi bé!</h1><p>Ba mẹ chọn hồ sơ để lưu những khám phá của riêng con nhé.</p><Link className="rd-button rd-primary" to="/ho-so">Chọn hồ sơ bé →</Link></div></div>
  return <NumbersWorkspace key={selected.id} studentId={selected.id} nickname={selected.nickname} />
}

function NumbersWorkspace({studentId,nickname}:{studentId:number;nickname:string}) {
  useReadingActivity(studentId,'learning')
  const [preferencesSaved,setPreferencesSaved]=useState(false)
  const {pathname}=useLocation()
  const preferences=useResource<LearningPreferences>(`/learning/students/${studentId}/preferences`)
  const summary=useResource<LearningSummary>(`/learning/students/${studentId}/summary`,pathname)
  if(preferences.loading)return <Loading message="Đang mở lộ trình của bé…" />
  if(preferences.error)return <ErrorPanel message={preferences.error} onRetry={preferences.reload} />
  if(!preferences.data)return null
  const prefs=preferences.data
  return <NumberCatalogWorkspace studentId={studentId} nickname={nickname} prefs={prefs} summary={summary} preferencesSaved={preferencesSaved} onPreferencesSaved={()=>{setPreferencesSaved(true);preferences.reload();summary.reload()}} />
}

function NumberCatalogWorkspace({studentId,nickname,prefs,summary,preferencesSaved,onPreferencesSaved}:{studentId:number;nickname:string;prefs:LearningPreferences;summary:{data:LearningSummary|null;error:string|null;reload:()=>void};preferencesSaved:boolean;onPreferencesSaved:()=>void}) {
  const {pathname}=useLocation()
  const catalog=useResource<NumberCatalog>(`/learning/numbers?ageBand=${prefs.ageBand}`)
  if(catalog.loading)return <Loading message="Đang mở các hoạt động phù hợp với bé…" />
  if(catalog.error)return <ErrorPanel message={catalog.error} onRetry={catalog.reload} />
  const allowedActivities=catalog.data?.activities??[]
  return <div className="reading-module numbers-module" data-testid="numbers-module"><div className="rd-module-bar"><Link className="rd-module-brand" to="/vuong-quoc-so"><span className="rd-brand-mark nm-brand">123</span><span>Vương quốc số<small>ĐẾM NIỀM VUI, THÊM KHÁM PHÁ</small></span></Link><div className="rd-header-earned"><span>✦ <strong>{summary.data?.rewards.stars??'—'}</strong></span><span>{prefs.ageBand.replace('-','–')} tuổi</span></div></div><nav className="rd-nav" aria-label="Điều hướng vương quốc số"><NavLink end to="/vuong-quoc-so">Khám phá</NavLink><NavLink to="/vuong-quoc-so/so">Bé học số</NavLink><NavLink to="/vuong-quoc-so/hanh-trinh">Hành trình</NavLink><NavLink to="/vuong-quoc-so/ba-me">Góc ba mẹ</NavLink></nav><ReadingAudioPlayer />{preferencesSaved&&pathname.endsWith('/ba-me')&&<p role="status" className="nm-settings-saved">✓ Đã lưu lộ trình vào hồ sơ bé.</p>}
    <Routes><Route index element={<NumberHome nickname={nickname} preferences={prefs} summary={summary.data} allowedActivities={allowedActivities} />} /><Route path="so" element={<NumberLibrary ageBand={prefs.ageBand} />} /><Route path="so/:number" element={<NumberStudy studentId={studentId} ageBand={prefs.ageBand} />} /><Route path="hoat-dong/:activity" element={<NumberActivity studentId={studentId} preferences={prefs} allowedActivities={allowedActivities} onActivity={summary.reload} />} /><Route path="hanh-trinh" element={<NumberJourney studentId={studentId} summary={summary.data} summaryError={summary.error} reload={summary.reload} />} /><Route path="ba-me" element={<NumberParent studentId={studentId} preferences={prefs} onSaved={onPreferencesSaved} summary={summary.data} />} /><Route path="*" element={<Navigate to="/vuong-quoc-so" replace />} /></Routes>
  </div>
}

function NumberHome({nickname,preferences,summary,allowedActivities}:{nickname:string;preferences:LearningPreferences;summary:LearningSummary|null;allowedActivities:string[]}) {
  const max=preferences.ageBand==='3-4'?10:preferences.ageBand==='5-6'?20:100
  return <div data-testid="numbers-home"><section className="nm-hero"><div><span className="rd-eyebrow">NHỮNG CON SỐ ĐÁNG YÊU Ở KHẮP QUANH MÌNH</span><h1>{nickname} ơi,<br />mình <em>đếm niềm vui!</em></h1><p>Từ một quả táo đến một khu vườn trăm điều mới. Cùng Pip đếm, ghép, viết và khám phá những con số.</p><Link className="rd-button rd-primary" to="/vuong-quoc-so/so">Làm quen các số →</Link><span className="nm-age-note">Lộ trình hiện tại: 0–{max} · Ba mẹ có thể điều chỉnh.</span></div><div className="nm-hero-scene" aria-hidden="true"><div className="nm-number-island"><span>1</span><span>2</span><span>3</span></div><Mascot waving /><div className="nm-scene-quantity"><NumberArtwork quantity={3} /></div><span className="nm-scene-spark">✦</span></div></section><div className="rd-home-stats"><div><span className="rd-stat-symbol rd-tone-mint">123</span><p><strong>{summary?.numbers.practicedItems??'—'}</strong><span>Nội dung đã luyện</span></p></div><div><span className="rd-stat-symbol rd-tone-peach">✓</span><p><strong>{summary?.numbers.correctAttempts??'—'}</strong><span>Câu trả lời khớp</span></p></div><div><span className="rd-stat-symbol rd-tone-lavender">✦</span><p><strong>{summary?.numbers.completedSessions??'—'}</strong><span>Hoạt động hoàn thành</span></p></div></div><div className="rd-section-title rd-section-compact"><div><span className="rd-eyebrow">NHÌN, NGHE, CHẠM VÀ KHÁM PHÁ</span><h2>Hôm nay bé muốn chơi gì?</h2></div></div><div className="nm-activities">{ACTIVITIES.filter((activity)=>allowedActivities.includes(activity.type)).map((activity)=><Link key={activity.type} className={`nm-activity rd-tone-${activity.tone}`} to={`/vuong-quoc-so/hoat-dong/${activity.slug}`} data-testid="number-activity"><span>{activity.mark}</span><div><h3>{activity.title}</h3><p>{activity.description}</p></div><b aria-hidden="true">↗</b></Link>)}</div><section className="nm-writing-banner"><div><span className="rd-eyebrow">ĐƯỜNG ĐI CỦA NHỮNG CON SỐ</span><h2>Ngón tay nhỏ, nét số xinh.</h2><p>Bé thử viết trên khung bằng chuột, bút hoặc ngón tay.</p></div><Link className="rd-button rd-soft" to="/vuong-quoc-so/so/1">Tập viết số 1 →</Link></section><div className="rd-writing-door"><Link to="/hoc-doc">Ghé thế giới tiếng Việt →</Link><Link to="/luyen-tap/chu-don">Về góc luyện viết →</Link></div></div>
}

function NumberLibrary({ageBand}:{ageBand:AgeBand}) {
  const catalog=useResource<NumberCatalog>(`/learning/numbers?ageBand=${ageBand}`)
  const [query,setQuery]=useState('')
  if(catalog.loading)return <Loading message="Các con số đang xếp hàng chào bé…" />
  if(catalog.error)return <ErrorPanel message={catalog.error} onRetry={catalog.reload} />
  const items=catalog.data?.items.filter((item)=>!query||item.text.includes(query)||item.spokenText.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')))??[]
  return <div><div className="rd-section-title"><div><span className="rd-eyebrow">MỖI CON SỐ, MỘT NGƯỜI BẠN</span><h1>Bé làm quen số 0–{catalog.data?.maxNumber}</h1><p>Chọn một con số để nghe tên, đếm đồ vật và tập viết nhé.</p></div></div><label className="rd-search nm-search"><span aria-hidden="true">⌕</span><input aria-label="Tìm con số" value={query} onChange={(event)=>setQuery(event.target.value)} placeholder="Bé muốn tìm số nào?" /></label><div className="nm-number-library">{items.map((item)=><Link key={item.id} data-testid="number-card" to={`/vuong-quoc-so/so/${item.value}`}><strong>{item.value}</strong><span>{item.spokenText}</span>{item.value<=10&&<i>{Array.from({length:item.value},(_,index)=><b key={index} />)}</i>}</Link>)}</div>{!items.length&&<div className="rd-empty"><p>Chưa tìm thấy con số này trong lộ trình của bé.</p><button className="rd-button rd-soft" onClick={()=>setQuery('')}>Xem tất cả con số</button></div>}</div>
}

function NumberStudy({studentId,ageBand}:{studentId:number;ageBand:AgeBand}) {
  const {number}=useParams()
  const catalog=useResource<NumberCatalog>(`/learning/numbers?ageBand=${ageBand}`)
  if(catalog.loading)return <Loading />
  if(catalog.error)return <ErrorPanel message={catalog.error} onRetry={catalog.reload} />
  const item=catalog.data?.items.find((item)=>item.value===Number(number))
  if(!item)return <div className="rd-empty"><h2>Con số này chưa có trong lộ trình.</h2><Link className="rd-button rd-primary" to="/vuong-quoc-so/so">Về thư viện số →</Link></div>
  return <NumberStudySession key={`${studentId}:${item.id}`} item={item} studentId={studentId} max={catalog.data!.maxNumber} />
}

function NumberStudySession({item,studentId,max}:{item:NumberItem;studentId:number;max:number}) {
  const sound=useReadingAudio()
  const [theme,setTheme]=useState(item.illustration||'apple')
  const {overview}=useWorkspace()
  const status=useResource<AiStatus>(item.writingItemId?'/ai/status':null)
  const [drawing,setDrawing]=useState<WritingTemplate|null>(null)
  const [active,setActive]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [result,setResult]=useState<SubmissionDetail|null>(null)
  const pending=useRef<AbortController|null>(null)
  const submitting=useRef(false)
  useEffect(()=>()=>pending.current?.abort(),[])
  async function save() {
    if(!drawing||active||submitting.current||!item.writingItemId)return
    submitting.current=true;setBusy(true);setError('');sound.stopAll()
    const request=new AbortController();pending.current=request
    try {
      const {data}=await api.post<SubmissionDetail>('/submissions',{studentId,itemId:item.writingItemId,...drawing,wordEnds:[]},{signal:request.signal,timeout:110000})
      if(!request.signal.aborted){setResult(data);overview.reload();sound.effect(data.correct?'correct':'retry')}
    } catch(failure){if(!request.signal.aborted)setError(apiError(failure))}
    finally{submitting.current=false;if(!request.signal.aborted)setBusy(false)}
  }
  return <div data-testid="number-study"><Link className="rd-back" to="/vuong-quoc-so/so">← Về thư viện số</Link><div className="nm-number-study"><section className="nm-number-intro"><span className="rd-eyebrow">CHÀO BÉ, MÌNH LÀ</span><strong>{item.value}</strong><h1>Số {item.spokenText}</h1><button type="button" className="rd-button rd-listen" onClick={()=>void sound.speak(item.spokenText)}>♫ Nghe tên số</button><ReadingAudioPlayer /><div className="nm-themes" role="group" aria-label="Chọn nhóm đồ vật để đếm">{[{id:"apple",label:"Hoa quả"},{id:"cat",label:"Con vật"},{id:"flower",label:"Bông hoa"},{id:"bag",label:"Đồ vật"}].map((option)=><button key={option.id} type="button" aria-pressed={theme===option.id} className={theme===option.id?"is-selected":""} onClick={()=>setTheme(option.id)}>{option.label}</button>)}</div><NumberArtwork quantity={item.quantity} illustration={theme} /><p>{item.quantity>20?`${Math.floor(item.quantity/10)} nhóm mười${item.quantity%10?` và ${item.quantity%10} đồ vật lẻ`:''}`:`${item.quantity} đồ vật, bé cùng đếm nhé!`}</p></section><section className="nm-trace-card"><span className="rd-eyebrow">BÉ THỬ VIẾT SỐ NHÉ</span><h2>Theo nét số {item.value}</h2><p>Bật chữ gợi ý nếu bé muốn nhìn theo. Mỗi nét của bé đều được giữ nguyên.</p><DrawingCanvas value={drawing} onChange={(value)=>{setDrawing(value);setResult(null)}} guide={item.text} mode="practice" layout="single" disabled={busy} onActivityChange={setActive} />{item.writingItemId?<><p className="rd-small-note">Gửi bài sẽ nhận dạng bằng model viết tay thật và lưu vào lịch sử viết của bé.</p><button className="rd-button rd-primary" type="button" data-testid="number-writing-send" disabled={busy||active||!drawing||Boolean(result)||status.data?.models.SINGLE_CHAR?.ready!==true} onClick={()=>void save()}>{busy?'Đang nhận dạng nét viết…':result?'✓ Đã lưu bài viết':'Gửi bài viết của bé'}</button>{status.loading?<p className="rd-small-note">Đang kiểm tra model viết tay…</p>:status.error||status.data?.models.SINGLE_CHAR?.ready!==true?<div className="rd-error" role="alert"><p>{status.error||'Model viết tay chưa sẵn sàng. Nét của bé vẫn được giữ để thử lại.'}</p><button onClick={status.reload}>Kiểm tra lại</button></div>:null}</>:<p className="nm-trace-note">Đây là khung luyện nét tham khảo. {item.value>9?'Model hiện nhận từng chữ số 0–9; số nhiều chữ số chưa được chấm tự động.':'Chưa có nội dung viết tương ứng trong thư viện hiện tại.'} Bé có thể tiếp tục tập viết, không có kết quả AI hoặc điểm được tạo cho khung này.</p>}{error&&<div className="rd-error" role="alert"><p>{error}</p></div>}</section></div>{result&&<div className="nm-writing-result"><SubmissionResult result={result} /><Link className="rd-text-link" to={`/bai-viet/${result.id}`}>Xem lại bài viết đã lưu →</Link></div>}<div className="rd-practice-next">{item.value>0?<Link className="rd-button rd-soft" to={`/vuong-quoc-so/so/${item.value-1}`}>← Số trước</Link>:<span/>}{item.value<max?<Link className="rd-button rd-soft" to={`/vuong-quoc-so/so/${item.value+1}`}>Số tiếp theo →</Link>:<Link className="rd-button rd-soft" to="/vuong-quoc-so/so">Về thư viện →</Link>}</div></div>
}

function NumberActivity({studentId,preferences,allowedActivities,onActivity}:{studentId:number;preferences:LearningPreferences;allowedActivities:string[];onActivity:()=>void}) {
  const {activity}=useParams()
  const definition=ACTIVITIES.find((value)=>value.slug===activity)
  if(!definition)return <Navigate to="/vuong-quoc-so" replace />
  if(!allowedActivities.includes(definition.type))return <div className="rd-empty"><Mascot waving/><h2>Hoạt động này dành cho bước khám phá tiếp theo.</h2><p>Lộ trình {preferences.ageBand.replace('-','–')} tuổi đang ưu tiên các hoạt động phù hợp với bé. Ba mẹ có thể điều chỉnh lộ trình khi con sẵn sàng.</p><div className="rd-action-row"><Link className="rd-button rd-primary" to="/vuong-quoc-so">Chọn hoạt động của bé →</Link><Link className="rd-button rd-soft" to="/vuong-quoc-so/ba-me">Ba mẹ điều chỉnh lộ trình</Link></div></div>
  return <LearningSession key={`${studentId}:${definition.type}`} studentId={studentId} domain="NUMBERS" activityType={definition.type} title={definition.title} description={definition.description} ageBand={preferences.ageBand} difficulty={preferences.difficulty} home="/vuong-quoc-so" onActivity={onActivity} />
}

function NumberJourney({studentId,summary,summaryError,reload}:{studentId:number;summary:LearningSummary|null;summaryError:string|null;reload:()=>void}) {
  const [page,setPage]=useState(0)
  const history=useResource<LearningHistory>(`/learning/students/${studentId}/history?page=${page}`)
  return <div><div className="rd-section-title"><div><span className="rd-eyebrow">TỪ TỪ KHÁM PHÁ, MỖI NGÀY THÊM VUI</span><h1>Hành trình những con số</h1><p>Kết quả từ những hoạt động bé đã thực sự hoàn thành.</p></div><button className="rd-button rd-soft" onClick={()=>{reload();history.reload()}}>↻ Làm mới</button></div>{summaryError?<ErrorPanel message={summaryError} onRetry={reload}/>:!summary?<Loading/>:<div className="rd-summary-stats"><div><strong>{summary.numbers.attempts}</strong><p>Câu hỏi đã trả lời</p></div><div><strong>{summary.numbers.correctAttempts}</strong><p>Câu khớp đáp án</p></div><div><strong>{summary.numbers.completedSessions}</strong><p>Hoạt động hoàn thành</p></div><div><strong>{summary.rewards.stars}</strong><p>Sao trong hành trình học</p></div></div>}<section className="rd-history"><h2>Nhật ký khám phá</h2>{history.loading?<Loading/>:history.error?<ErrorPanel message={history.error} onRetry={history.reload}/>:!history.data?.content.length?<div className="rd-empty"><Mascot/><h3>Trang đầu tiên đang đợi bé!</h3><Link to="/vuong-quoc-so" className="rd-button rd-primary">Chọn hoạt động →</Link></div>:<><div className="nm-learning-history">{history.data.content.map((row)=><article key={row.id}><span>{row.domain==='NUMBERS'?'123':'Aa'}</span><div><strong>{ACTIVITIES.find((item)=>item.type===row.activityType)?.title||'Hoạt động tiếng Việt'}</strong><small>{new Date(row.completedAt||row.startedAt).toLocaleString('vi-VN')}</small></div><p>{row.correct}/{row.answered} câu khớp</p><b>{row.completedAt?'✓ Hoàn thành':'Đang khám phá'}</b></article>)}</div><div className="rd-pagination"><button className="rd-button rd-soft" disabled={!page} onClick={()=>setPage((value)=>value-1)}>← Trang trước</button><span>Trang {page+1}/{history.data.totalPages||1}</span><button className="rd-button rd-soft" disabled={page+1>=history.data.totalPages} onClick={()=>setPage((value)=>value+1)}>Trang sau →</button></div></>}</section><div className="rd-writing-door"><Link to="/hoc-doc/hanh-trinh">Xem hành trình học đọc →</Link><Link to="/phu-huynh">Xem bài viết của bé →</Link></div></div>
}

function NumberParent({studentId,preferences,onSaved,summary}:{studentId:number;preferences:LearningPreferences;onSaved:()=>void;summary:LearningSummary|null}) {
  const [ageBand,setAgeBand]=useState(preferences.ageBand)
  const [difficulty,setDifficulty]=useState(preferences.difficulty)
  const [dailyMinutes,setDailyMinutes]=useState(preferences.dailyMinutes)
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  async function save(){if(busy)return;setBusy(true);setError('');try{await api.put(`/learning/students/${studentId}/preferences`,{ageBand,difficulty,dailyMinutes});onSaved()}catch(failure){setError(apiError(failure))}finally{setBusy(false)}}
  return <div><div className="rd-section-title"><div><span className="rd-eyebrow">BA MẸ CHỌN NHỊP HỌC PHÙ HỢP</span><h1>Mỗi bé, một hành trình</h1><p>Điều chỉnh lộ trình và khoảng học ngắn để con luôn vui khi khám phá.</p></div><Mascot waving/></div><section className="nm-parent-settings"><form onSubmit={(event)=>{event.preventDefault();void save()}}><h2>Lộ trình của bé</h2><label>Nhóm tuổi<select value={ageBand} onChange={(event)=>{setAgeBand(event.target.value as AgeBand)}}><option value="3-4">3–4 tuổi · số 0–10</option><option value="5-6">5–6 tuổi · số 0–20</option><option value="6-7">6–7 tuổi · số 0–100</option></select></label><label>Mức độ<select value={difficulty} onChange={(event)=>{setDifficulty(Number(event.target.value))}}><option value={1}>Làm quen</option><option value={2}>Thử sức</option><option value={3}>Khám phá</option></select></label><label>Thời lượng một ngày<select value={dailyMinutes} onChange={(event)=>{setDailyMinutes(Number(event.target.value))}}>{[5,10,15,20,30].map((minutes)=><option key={minutes} value={minutes}>{minutes} phút</option>)}</select></label><p className="rd-small-note">Đây là mục tiêu thời lượng để ba mẹ đồng hành, không phải giới hạn khóa bài. Cộng/trừ luôn trong phạm vi 10. Thay đổi áp dụng cho lượt học mới.</p><button className="rd-button rd-primary" disabled={busy}>{busy?'Đang lưu…':'Lưu lộ trình của bé'}</button>{error&&<div className="rd-error" role="alert">{error}</div>}</form><div className="nm-parent-note"><NumberArtwork quantity={5}/><h2>Một chút mỗi ngày,<br/>thêm nhiều tự tin.</h2><p>Hãy cùng bé đếm những đồ vật có thật quanh nhà. Khen nỗ lực, cho con thời gian suy nghĩ và dừng lại khi bé cần nghỉ.</p>{summary&&<><p className="nm-day-goal">{summary.numbers.completedSessions} hoạt động số đã hoàn thành.</p><div className="nm-parent-minutes"><span>Hôm nay bé đã hoạt động <strong>{summary.dailyActiveMinutes} phút</strong></span><span>{summary.recommendedRemainingMinutes>0?`Còn ${summary.recommendedRemainingMinutes} phút so với mục tiêu hôm nay.`:'Bé đã đạt mục tiêu thời lượng hôm nay. Mình nghỉ một chút nhé!'}</span></div></>}<Link className="rd-text-link" to="/vuong-quoc-so/hanh-trinh">Xem nhật ký khám phá →</Link></div></section></div>
}
