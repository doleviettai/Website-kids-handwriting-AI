import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useResource } from '../../hooks/useResource'
import { ErrorPanel, Loading } from '../Feedback'
import type { StoryHistory } from './story-types'
import './Story.css'

export function StoryHistoryPanel({ studentId, readOnly = false }: { studentId: number; readOnly?: boolean }) {
  const [page, setPage] = useState(0)
  const history = useResource<StoryHistory>('/stories/students/' + studentId + '/history?page=' + page)
  return <section className="story-history panel" aria-label="Hành trình kể chuyện">
    <div className="small-heading"><div><span className="eyebrow">MỖI CÂU CHUYỆN, MỘT ĐIỀU HAY</span><h2>Hành trình kể chuyện</h2></div>
      <button type="button" className="soft-button" onClick={history.reload}>↻ Làm mới</button></div>
    {history.loading ? <Loading/> : history.error ? <ErrorPanel message={history.error} onRetry={history.reload}/>
      : !history.data?.content.length ? <div className="story-history-empty"><p>Chưa có hoạt động kể chuyện được lưu.</p>{!readOnly && <Link className="soft-button" to="/the-gioi-ke-chuyen">Cùng Pip chọn truyện →</Link>}</div>
      : <><p><strong>{history.data.completedActivities}</strong> hoạt động hoàn thành · <strong>{history.data.totalElements}</strong> lượt tự xác nhận sẵn sàng sau khi xem</p>
        <p className="story-note">Xác nhận của bé không chứng minh video đã được xem hết.</p>
        <div className="story-history-list">{history.data.content.map(row => <article key={row.id}><span aria-hidden="true">📚</span><div><h3>{row.title}</h3><p>{row.audienceLabel} · {new Date(row.confirmedAt).toLocaleString('vi-VN')}</p><small>{row.completedAt ? 'Hoàn thành hoạt động · ' + row.correct + '/' + row.totalQuestions + ' câu đúng' : row.totalQuestions ? 'Đang khám phá · ' + row.answered + '/' + row.totalQuestions + ' câu' : 'Đã ghi nhận xác nhận · chưa có hoạt động đã duyệt'}</small>{row.lesson && <p>{row.lesson}</p>}</div>
          <Link className="soft-button" to={readOnly ? '/the-gioi-ke-chuyen/ket-qua/' + row.id + '?studentId=' + studentId : '/the-gioi-ke-chuyen/ket-qua/' + row.id}>Xem hoạt động →</Link></article>)}</div>
        <div className="story-pagination"><button className="soft-button" disabled={!page} onClick={() => setPage(v => v - 1)}>← Trước</button><span>Trang {page + 1}/{history.data.totalPages || 1}</span><button className="soft-button" disabled={page + 1 >= history.data.totalPages} onClick={() => setPage(v => v + 1)}>Sau →</button></div></>}
  </section>
}
