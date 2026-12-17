import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, apiError } from '../../api/client'
import type {
  AiBatchGradeSummary,
  EvaluationRating,
  HomeworkDetail,
  HomeworkPage,
  HomeworkSubmissionRow,
} from '../../api/types'
import { gradeLabels, subjectLabels } from '../../data'
import { useResource } from '../../hooks/useResource'
import { ErrorPanel, Loading } from '../../components/Feedback'
import { Modal } from '../../components/Modal'
import { AuthImage } from '../../components/AuthImage'
import { HomeworkAiSummary } from '../../components/HomeworkAiSummary'
import { Icon } from '../../components/Icons'

type FilterKey = 'ALL' | 'SUBMITTED' | 'UNGRADED' | 'GRADED'

function formatDateTime(iso: string | null) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
  } catch {
    return iso
  }
}

function isRowGraded(row: HomeworkSubmissionRow) {
  return (
    row.score !== null ||
    row.rating !== null ||
    Boolean(row.teacherComment && row.teacherComment.trim().length > 0)
  )
}

function normalizeSearch(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim()
}

export function TeacherHomeworkPage() {
  const { batchId } = useParams()
  const detail = useResource<HomeworkDetail>(
    batchId ? `/teacher/homework/${batchId}` : null,
  )
  const [zoomPage, setZoomPage] = useState<HomeworkPage | null>(null)
  const [filter, setFilter] = useState<FilterKey>('ALL')
  const [search, setSearch] = useState('')
  const [showPublishModal, setShowPublishModal] = useState(false)
  const [showAiBatchModal, setShowAiBatchModal] = useState(false)
  const [banner, setBanner] = useState('')
  const refreshDetail = detail.refresh

  useEffect(() => {
    if (!batchId) return
    const onFocus = () => refreshDetail()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshDetail()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [batchId, refreshDetail])

  if (detail.loading) return <Loading message="Đang mở đợt bài tập..." />
  if (detail.error)
    return <ErrorPanel message={detail.error} onRetry={detail.reload} />
  if (!detail.data) return null

  const hw = detail.data
  const totalCount = hw.rows.length
  const submittedRows = hw.rows.filter((r) => r.pages.length > 0)
  const unsubmittedRows = hw.rows.filter((r) => r.pages.length === 0)
  const gradedCount = hw.rows.filter(isRowGraded).length
  const ungradedCount = totalCount - gradedCount
  const sentCount = hw.rows.filter((r) => r.sentToParentAt !== null).length

  const needle = normalizeSearch(search)
  const visibleRows = hw.rows.filter((row) => {
    if (filter === 'SUBMITTED' && row.pages.length === 0) return false
    if (filter === 'GRADED' && !isRowGraded(row)) return false
    if (filter === 'UNGRADED' && isRowGraded(row)) return false
    if (!needle) return true
    const haystack = normalizeSearch(
      `${row.displayName} ${row.parentName ?? ''} ${row.parentEmail ?? ''}`,
    )
    return haystack.includes(needle)
  })

  return (
    <div className="page-enter">
      <Link to={`/giao-vien/lop/${hw.classroomId}`} className="back-link">
        ← Về lớp {hw.classroomName}
      </Link>

      <header className="section-heading page-title">
        <div>
          <span className="eyebrow">
            {subjectLabels[hw.subject]} · {hw.classroomName} ·{' '}
            {gradeLabels[hw.gradeLevel]}
          </span>
          <h1>{hw.title}</h1>
          {hw.description && <p className="hw-description">{hw.description}</p>}
          <p className="hw-meta">
            Yêu cầu: <strong>{hw.requiredPages} trang ảnh</strong>
            {hw.dueAt ? ` · Hạn nộp: ${formatDateTime(hw.dueAt)}` : ''}
          </p>
        </div>
        <Link
          to={`/giao-vien/lop/${hw.classroomId}/bang-diem`}
          className="soft-button"
        >
          Xem bảng điểm lớp
          <Icon name="chart" size={17} />
        </Link>
      </header>

      <section className="panel hw-toolbar">
        <div className="hw-toolbar-top">
          <div className="hw-summary-pills">
            <span className="hw-stat-pill">
              Đã nộp ảnh: <strong>{submittedRows.length}/{totalCount}</strong>
            </span>
            <span className="hw-stat-pill is-graded">
              Đã chấm: <strong>{gradedCount}/{totalCount}</strong>
            </span>
            <span className="hw-stat-pill is-pending">
              Chưa chấm: <strong>{ungradedCount}</strong>
            </span>
            <span className="hw-stat-pill is-sent">
              Đã gửi PH: <strong>{sentCount}</strong>
            </span>
          </div>
          <div className="hw-toolbar-actions">
            <button
              type="button"
              className="ai-button"
              onClick={() => setShowAiBatchModal(true)}
            >
              <Icon name="sparkles" size={17} />
              Chấm nhanh bằng AI
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => setShowPublishModal(true)}
            >
              Gửi điểm cho cả lớp
              <Icon name="arrow" size={16} />
            </button>
          </div>
        </div>

        <div className="hw-filter-row">
          <div className="hw-filter-tabs" role="tablist" aria-label="Lọc bài nộp">
            {(
              [
                ['ALL', `Tất cả (${totalCount})`],
                ['SUBMITTED', `Đã nộp ảnh (${submittedRows.length})`],
                ['UNGRADED', `Chưa chấm (${ungradedCount})`],
                ['GRADED', `Đã chấm (${gradedCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                className={filter === key ? 'is-active' : ''}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="search-field hw-search-field">
            <Icon name="search" size={16} />
            <input
              type="search"
              aria-label="Tìm tên học sinh"
              placeholder="Tìm tên học sinh, phụ huynh..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>

        {banner && (
          <p role="status" className="form-success">
            {banner}
          </p>
        )}
      </section>

      {visibleRows.length === 0 ? (
        <div className="panel hw-empty-filter">
          <p>Không có học sinh nào trong bộ lọc này.</p>
        </div>
      ) : (
        <div className="hw-submissions-list">
          {visibleRows.map((row) => (
            <StudentHomeworkCard
              key={`${row.enrollmentId}:${row.score ?? ''}:${row.rating ?? ''}:${row.aiResult?.elapsed_ms ?? ''}`}
              batchId={hw.batchId}
              row={row}
              onZoom={setZoomPage}
              onSaved={detail.reload}
            />
          ))}
        </div>
      )}

      {showPublishModal && (
        <PublishClassModal
          batchId={hw.batchId}
          totalCount={totalCount}
          gradedCount={gradedCount}
          ungradedCount={ungradedCount}
          sentCount={sentCount}
          onClose={() => setShowPublishModal(false)}
          onDone={(msg) => {
            setShowPublishModal(false)
            setBanner(msg)
            detail.reload()
          }}
        />
      )}

      {showAiBatchModal && (
        <AiBatchGradeModal
          batchId={hw.batchId}
          submittedRows={submittedRows}
          unsubmittedNames={unsubmittedRows.map((r) => r.displayName)}
          onClose={() => setShowAiBatchModal(false)}
          onProgressRefresh={detail.refresh}
          onCompleted={(msg) => {
            setBanner(msg)
            detail.refresh()
          }}
        />
      )}

      {zoomPage && (
        <Modal
          title={`Trang ${zoomPage.pageNumber} — ${zoomPage.originalFilename}`}
          onClose={() => setZoomPage(null)}
        >
          <div className="hw-zoom-wrap">
            <AuthImage
              url={zoomPage.imageUrl}
              alt={zoomPage.originalFilename}
              className="hw-zoom-img"
            />
          </div>
        </Modal>
      )}
    </div>
  )
}

function PublishClassModal({
  batchId,
  totalCount,
  gradedCount,
  ungradedCount,
  sentCount,
  onClose,
  onDone,
}: {
  batchId: number
  totalCount: number
  gradedCount: number
  ungradedCount: number
  sentCount: number
  onClose: () => void
  onDone: (message: string) => void
}) {
  const [mode, setMode] = useState<'NOW' | 'SCHEDULE'>('NOW')
  const [scheduleAt, setScheduleAt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    if (busy) return
    if (gradedCount === 0) {
      setError('Chưa có học sinh nào được chấm điểm để gửi cho phụ huynh.')
      return
    }
    if (mode === 'SCHEDULE' && !scheduleAt) {
      setError('Cô vui lòng chọn ngày và giờ hẹn gửi điểm.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const sendNow = mode === 'NOW'
      const res = await api.post<{
        sentCount: number
        skippedUnlinked: number
        skippedEmpty: number
      }>(`/teacher/homework/${batchId}/schedule-send`, {
        sendNow,
        scheduledSendAt: sendNow ? null : `${scheduleAt}:00`,
      })
      onDone(
        sendNow
          ? `Đã gửi điểm ngay cho ${res.data.sentCount} phụ huynh (bỏ qua ${res.data.skippedEmpty} bài chưa chấm).`
          : `Đã hẹn giờ gửi điểm lúc ${formatDateTime(scheduleAt)} cho ${res.data.sentCount} bài đã chấm.`,
      )
    } catch (failure) {
      setError(apiError(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Gửi điểm cho cả lớp" busy={busy} onClose={onClose}>
      <div className="hw-publish-stats">
        <div className="hw-publish-stat is-ok">
          <span>Đã chấm</span>
          <strong>
            {gradedCount}/{totalCount}
          </strong>
        </div>
        <div className="hw-publish-stat is-warn">
          <span>Chưa chấm</span>
          <strong>{ungradedCount}</strong>
        </div>
        <div className="hw-publish-stat">
          <span>Đã gửi trước đó</span>
          <strong>{sentCount}</strong>
        </div>
      </div>

      {ungradedCount > 0 && (
        <p className="hw-publish-note">
          Các học sinh chưa chấm ({ungradedCount} em) sẽ được bỏ qua, chỉ gửi
          kết quả cho các bài đã chấm.
        </p>
      )}

      <div className="hw-mode-group">
        <label className={`hw-radio-card ${mode === 'NOW' ? 'is-selected' : ''}`}>
          <input
            type="radio"
            name="publishMode"
            checked={mode === 'NOW'}
            onChange={() => setMode('NOW')}
          />
          <div>
            <strong>Gửi luôn cho phụ huynh</strong>
            <small>Phụ huynh nhận thông báo và xem điểm ngay lập tức.</small>
          </div>
        </label>

        <label
          className={`hw-radio-card ${mode === 'SCHEDULE' ? 'is-selected' : ''}`}
        >
          <input
            type="radio"
            name="publishMode"
            checked={mode === 'SCHEDULE'}
            onChange={() => setMode('SCHEDULE')}
          />
          <div>
            <strong>Chọn mốc thời gian khác</strong>
            <small>Hệ thống tự động gửi đồng loạt vào thời điểm cô chọn.</small>
          </div>
        </label>
      </div>

      {mode === 'SCHEDULE' && (
        <label className="hw-field hw-schedule-field">
          <span>Thời gian gửi điểm</span>
          <input
            type="datetime-local"
            value={scheduleAt}
            disabled={busy}
            onChange={(e) => setScheduleAt(e.target.value)}
          />
        </label>
      )}

      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}

      <div className="dialog-actions">
        <button
          type="button"
          className="soft-button"
          disabled={busy}
          onClick={onClose}
        >
          Đóng
        </button>
        <button
          type="button"
          className="primary-button"
          disabled={busy || gradedCount === 0}
          onClick={() => void submit()}
        >
          {busy
            ? 'Đang xử lý...'
            : mode === 'NOW'
              ? `Gửi ngay (${gradedCount} bài)`
              : `Xác nhận hẹn giờ (${gradedCount} bài)`}
        </button>
      </div>
    </Modal>
  )
}

function AiBatchGradeModal({
  batchId,
  submittedRows,
  unsubmittedNames,
  onClose,
  onProgressRefresh,
  onCompleted,
}: {
  batchId: number
  submittedRows: HomeworkSubmissionRow[]
  unsubmittedNames: string[]
  onClose: () => void
  onProgressRefresh: () => void
  onCompleted: (msg: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [regradeAll, setRegradeAll] = useState(false)
  const [progress, setProgress] = useState<{
    done: number
    total: number
    currentName: string
  } | null>(null)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState<AiBatchGradeSummary | null>(null)

  const pendingRows = submittedRows.filter(
    (r) => !r.aiResult && !isRowGraded(r),
  )
  const alreadyAiCount = submittedRows.length - pendingRows.length
  const targetRows = regradeAll ? submittedRows : pendingRows

  async function runAiBatch() {
    if (busy || targetRows.length === 0) return
    setBusy(true)
    setError('')
    let gradedCount = 0
    const failedStudents: string[] = []
    const total = targetRows.length

    for (let i = 0; i < total; i++) {
      const student = targetRows[i]
      setProgress({
        done: i,
        total,
        currentName: student.displayName,
      })
      try {
        await api.post<HomeworkSubmissionRow>(
          `/teacher/homework/${batchId}/enrollments/${student.enrollmentId}/ai-grade`,
          undefined,
          { timeout: 120000 },
        )
        gradedCount += 1
        onProgressRefresh()
      } catch {
        failedStudents.push(student.displayName)
      }
    }

    setProgress({ done: total, total, currentName: '' })
    const result: AiBatchGradeSummary = {
      gradedCount,
      skippedUnsubmitted: unsubmittedNames.length,
      failedCount: failedStudents.length,
      unsubmittedStudents: unsubmittedNames,
      failedStudents,
    }
    setSummary(result)
    setBusy(false)
    onCompleted(
      `AI đã chấm xong ${gradedCount} bài nộp (chưa nộp: ${unsubmittedNames.length}${failedStudents.length > 0 ? `, lỗi: ${failedStudents.length}` : ''}). Cô vui lòng xem lại trước khi gửi điểm cho phụ huynh.`,
    )
  }

  const pct =
    progress && progress.total > 0
      ? Math.round((progress.done / progress.total) * 100)
      : 0

  return (
    <Modal title="Chấm nhanh cả lớp bằng AI" busy={busy} onClose={onClose}>
      <div className="hw-publish-stats">
        <div className="hw-publish-stat is-ok">
          <span>Đã nộp ảnh</span>
          <strong>{submittedRows.length}</strong>
        </div>
        <div className="hw-publish-stat">
          <span>Chờ AI chấm</span>
          <strong>{pendingRows.length}</strong>
        </div>
        <div className="hw-publish-stat is-warn">
          <span>Chưa nộp bài</span>
          <strong>{unsubmittedNames.length}</strong>
        </div>
      </div>

      {summary ? (
        <div className="hw-ai-status-box">
          <strong>Đã chấm xong {summary.gradedCount} bài nộp!</strong>
          <p>
            Điểm gợi ý, xếp loại và nhận xét đã được điền sẵn vào từng thẻ học
            sinh (chưa gửi phụ huynh). Cô hãy xem lại, chỉnh sửa nếu cần rồi bấm{' '}
            <strong>Gửi điểm cho cả lớp</strong> nhé.
          </p>
          {summary.failedCount > 0 && (
            <p className="form-error">
              Không chấm được {summary.failedCount} bài:{' '}
              {summary.failedStudents.join(', ')}.
            </p>
          )}
        </div>
      ) : busy && progress ? (
        <div className="hw-ai-status-box">
          <strong>
            Đang dùng AI chấm điểm ({Math.min(progress.done + 1, progress.total)}
            /{progress.total})...
          </strong>
          <p>
            {progress.currentName
              ? `Đang chấm bài của ${progress.currentName}. Cô vui lòng đợi trong giây lát nhé!`
              : 'Đang hoàn tất chấm điểm. Cô vui lòng đợi trong giây lát nhé!'}
          </p>
          <div className="hw-ai-progress-track" aria-hidden="true">
            <div className="hw-ai-progress-bar" style={{ width: `${pct}%` }} />
          </div>
        </div>
      ) : (
        <div className="hw-ai-status-box">
          <strong>Chấm nhanh bài làm bằng AI</strong>
          {targetRows.length > 0 ? (
            <p>
              Hệ thống sẽ dùng AI chấm điểm gợi ý, xếp loại và nhận xét cho{' '}
              <strong>{targetRows.length} bài chưa chấm</strong>
              {alreadyAiCount > 0 && !regradeAll
                ? ` (tự động bỏ qua ${alreadyAiCount} bài đã chấm)`
                : ''}{' '}
              để cô xem lại trước khi gửi phụ huynh.
            </p>
          ) : (
            <p>
              Tất cả bài đã nộp đều đã được chấm. Cô có thể đóng để xem lại hoặc
              chọn chấm lại bên dưới nhé.
            </p>
          )}
        </div>
      )}

      {!summary && !busy && alreadyAiCount > 0 && (
        <label
          className="hw-checkbox-label"
          style={{ marginBottom: 12, display: 'inline-flex' }}
        >
          <input
            type="checkbox"
            checked={regradeAll}
            onChange={(e) => setRegradeAll(e.target.checked)}
          />
          <span>Chấm lại cả {alreadyAiCount} bài đã chấm trước đó</span>
        </label>
      )}

      {unsubmittedNames.length > 0 && (
        <div className="hw-unsubmitted-list">
          <span>Danh sách chưa nộp ảnh ({unsubmittedNames.length}):</span>
          <p>{unsubmittedNames.join(', ')}</p>
        </div>
      )}

      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}

      <div className="dialog-actions">
        <button
          type="button"
          className="soft-button"
          disabled={busy}
          onClick={onClose}
        >
          {summary ? 'Đóng & xem lại bài' : 'Hủy'}
        </button>
        {!summary && (
          <button
            type="button"
            className="primary-button"
            disabled={busy || targetRows.length === 0}
            onClick={() => void runAiBatch()}
          >
            <Icon name="sparkles" size={16} />
            {busy
              ? `Đang chấm AI (${progress?.done ?? 0}/${targetRows.length})...`
              : `Bắt đầu chấm AI (${targetRows.length} bài)`}
          </button>
        )}
      </div>
    </Modal>
  )
}

function StudentHomeworkCard({
  batchId,
  row,
  onZoom,
  onSaved,
}: {
  batchId: number
  row: HomeworkSubmissionRow
  onZoom: (p: HomeworkPage) => void
  onSaved: () => void
}) {
  const [score, setScore] = useState(row.score == null ? '' : String(row.score))
  const [rating, setRating] = useState<EvaluationRating | ''>(row.rating ?? '')
  const [comment, setComment] = useState(row.teacherComment ?? '')
  const [needsAttention, setNeedsAttention] = useState(row.needsAttention)
  const [aiResult, setAiResult] = useState(row.aiResult)
  const [busy, setBusy] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [showImageModal, setShowImageModal] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [aiNote, setAiNote] = useState('')

  const graded = isRowGraded(row)

  async function saveDraft() {
    if (busy || aiBusy) return
    setBusy(true)
    setMsg('')
    setErr('')
    setAiNote('')
    try {
      await api.put(
        `/teacher/homework/${batchId}/enrollments/${row.enrollmentId}/grade`,
        {
          score: score.trim() === '' ? null : Number(score),
          rating: rating === '' ? null : rating,
          teacherComment: comment.trim() || null,
          needsAttention,
          gradingMode: aiResult ? 'AI_ASSISTED' : 'MANUAL',
          sendNow: false,
          scheduledSendAt: null,
        },
      )
      setMsg('Đã lưu điểm đánh giá. Cô có thể bấm “Gửi điểm cho cả lớp” ở trên khi chấm xong.')
      onSaved()
    } catch (failure) {
      setErr(apiError(failure))
    } finally {
      setBusy(false)
    }
  }

  async function handleSingleAiClick() {
    if (busy || aiBusy) return
    setMsg('')
    setErr('')
    setAiNote('')
    if (row.pages.length === 0) {
      setShowImageModal(true)
      return
    }
    setAiBusy(true)
    try {
      const res = await api.post<HomeworkSubmissionRow>(
        `/teacher/homework/${batchId}/enrollments/${row.enrollmentId}/ai-grade`,
        undefined,
        { timeout: 120000 },
      )
      const updated = res.data
      setScore(updated.score == null ? '' : String(updated.score))
      setRating(updated.rating ?? '')
      setComment(updated.teacherComment ?? '')
      setNeedsAttention(updated.needsAttention)
      setAiResult(updated.aiResult)
      setMsg('AI đã chấm xong bài này. Cô xem lại rồi chỉnh sửa nếu cần nhé!')
      onSaved()
    } catch (failure) {
      setErr(apiError(failure))
    } finally {
      setAiBusy(false)
    }
  }

  return (
    <article
      className={`panel hw-student-card ${graded ? 'is-graded' : ''} ${row.needsAttention ? 'is-attention' : ''}`}
    >
      <div className="hw-student-head">
        <div className="hw-student-identity">
          <div className="hw-student-title-row">
            <h3>{row.displayName}</h3>
            {row.score !== null && (
              <span className="hw-score-chip">{row.score} đ</span>
            )}
          </div>
          <p className="hw-parent-info">
            {row.linkedParent
              ? `Phụ huynh: ${row.parentName ?? 'Đã liên kết'}${row.parentEmail ? ` (${row.parentEmail})` : ''}`
              : `Chưa liên kết tài khoản PH${row.parentName ? ` · ${row.parentName}` : ''}`}
            {row.parentPhone ? ` · SĐT: ${row.parentPhone}` : ''}
          </p>
        </div>
        <div className="hw-status-badges">
          {row.pages.length > 0 ? (
            <span
              className={`plan-status-badge ${row.late ? 'upcoming' : 'active'}`}
            >
              {row.late ? 'Nộp muộn' : 'Đã nộp'} ({row.pages.length} trang)
            </span>
          ) : (
            <span className="plan-status-badge ended">Chưa nộp ảnh</span>
          )}
          {row.sentToParentAt ? (
            <span className="plan-status-badge active">
              Đã gửi PH: {formatDateTime(row.sentToParentAt)}
            </span>
          ) : row.scheduledSendAt ? (
            <span className="plan-status-badge upcoming">
              Hẹn gửi: {formatDateTime(row.scheduledSendAt)}
            </span>
          ) : graded ? (
            <span className="plan-status-badge upcoming">Đã chấm · Chờ gửi</span>
          ) : null}
        </div>
      </div>

      {row.pages.length > 0 && (
        <div className="hw-pages-strip">
          {row.pages.map((p) => (
            <button
              key={p.id}
              type="button"
              className="hw-page-thumb-btn"
              onClick={() => onZoom(p)}
              title="Bấm để phóng to ảnh bài làm"
            >
              <AuthImage
                url={p.imageUrl}
                alt={`Trang ${p.pageNumber}`}
                className="hw-page-thumb"
              />
              <span>Trang {p.pageNumber}</span>
            </button>
          ))}
        </div>
      )}

      <HomeworkAiSummary aiResult={aiResult} />

      <div className="hw-grade-grid two-cols">
        <label className="hw-field">
          <span>Điểm số (0 – 10)</span>
          <input
            type="number"
            min={0}
            max={10}
            step={0.25}
            value={score}
            disabled={busy}
            onChange={(e) => setScore(e.target.value)}
            placeholder="VD: 9.5"
          />
        </label>
        <label className="hw-field">
          <span>Xếp loại (TT27)</span>
          <select
            value={rating}
            disabled={busy}
            onChange={(e) => setRating(e.target.value as EvaluationRating | '')}
          >
            <option value="">— Chọn mức đánh giá —</option>
            <option value="HOAN_THANH_TOT">Hoàn thành tốt</option>
            <option value="HOAN_THANH">Hoàn thành</option>
            <option value="CAN_CO_GANG">Cần cố gắng</option>
          </select>
        </label>
      </div>

      <label className="hw-field">
        <span>Nhận xét của giáo viên</span>
        <textarea
          rows={2}
          maxLength={1000}
          value={comment}
          disabled={busy}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Nhập nhận xét chi tiết cho phụ huynh và bé..."
        />
      </label>

      <div className="hw-grade-actions">
        <label className="hw-checkbox-label">
          <input
            type="checkbox"
            checked={needsAttention}
            onChange={(e) => setNeedsAttention(e.target.checked)}
          />
          <span>Cần lưu ý phụ huynh</span>
        </label>
        <div className="hw-grade-btns">
          <button
            type="button"
            className="ai-button is-subtle"
            disabled={busy || aiBusy}
            onClick={() => void handleSingleAiClick()}
          >
            <Icon name="sparkles" size={16} />
            {aiBusy ? 'AI đang chấm...' : 'AI chấm nhanh'}
          </button>
          <button
            type="button"
            className="primary-button"
            disabled={busy || aiBusy}
            onClick={() => void saveDraft()}
          >
            {busy ? 'Đang lưu...' : 'Lưu điểm'}
          </button>
        </div>
      </div>

      {aiNote && <p className="hw-ai-inline-note">{aiNote}</p>}
      {msg && (
        <p role="status" className="form-success">
          {msg}
        </p>
      )}
      {err && (
        <p role="alert" className="form-error">
          {err}
        </p>
      )}

      {showImageModal && (
        <MissingImageAiModal
          batchId={batchId}
          enrollmentId={row.enrollmentId}
          studentName={row.displayName}
          onClose={(didUpload) => {
            setShowImageModal(false)
            if (didUpload) onSaved()
          }}
          onGraded={(updated) => {
            setShowImageModal(false)
            setScore(updated.score == null ? '' : String(updated.score))
            setRating(updated.rating ?? '')
            setComment(updated.teacherComment ?? '')
            setNeedsAttention(updated.needsAttention)
            setAiResult(updated.aiResult)
            setMsg('Đã lưu ảnh bài làm và AI đã chấm xong. Cô xem lại rồi chỉnh sửa nếu cần nhé!')
            onSaved()
          }}
        />
      )}
    </article>
  )
}

interface PendingImageItem {
  id: string
  file: File
  previewUrl: string
}

const MAX_UPLOAD_PAGES = 10
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024

function isSupportedImageFile(file: File) {
  const mime = file.type.toLowerCase()
  if (mime === 'image/jpeg' || mime === 'image/jpg' || mime === 'image/png') {
    return true
  }
  const lower = file.name.toLowerCase()
  return lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png')
}

function MissingImageAiModal({
  batchId,
  enrollmentId,
  studentName,
  onClose,
  onGraded,
}: {
  batchId: number
  enrollmentId: number
  studentName: string
  onClose: (didUpload: boolean) => void
  onGraded: (updated: HomeworkSubmissionRow) => void
}) {
  const [items, setItems] = useState<PendingImageItem[]>([])
  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraStarting, setCameraStarting] = useState(false)
  const [phase, setPhase] = useState<'IDLE' | 'UPLOADING' | 'GRADING'>('IDLE')
  const [uploadedOnce, setUploadedOnce] = useState(false)
  const [error, setError] = useState('')

  const fileInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const itemsRef = useRef<PendingImageItem[]>([])
  const cameraReqIdRef = useRef(0)

  const busy = phase !== 'IDLE'

  useEffect(() => {
    itemsRef.current = items
  }, [items])

  function stopCamera() {
    cameraReqIdRef.current += 1
    const stream = streamRef.current
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop()
      }
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraOpen(false)
    setCameraStarting(false)
  }

  useEffect(() => {
    return () => {
      cameraReqIdRef.current += 1
      const stream = streamRef.current
      if (stream) {
        for (const track of stream.getTracks()) {
          track.stop()
        }
        streamRef.current = null
      }
      for (const item of itemsRef.current) {
        URL.revokeObjectURL(item.previewUrl)
      }
    }
  }, [])

  useEffect(() => {
    if (!cameraOpen || !videoRef.current || !streamRef.current) return
    const video = videoRef.current
    video.srcObject = streamRef.current
    void video.play().catch(() => {
      /* Autoplay may wait for metadata on some browsers. */
    })
  }, [cameraOpen])

  function appendFiles(fileList: File[]) {
    if (fileList.length === 0) return
    setError('')
    const currentCount = itemsRef.current.length
    const nextItems: PendingImageItem[] = []
    for (const file of fileList) {
      if (currentCount + nextItems.length >= MAX_UPLOAD_PAGES) {
        setError(`Mỗi bài nộp tối đa ${MAX_UPLOAD_PAGES} trang ảnh.`)
        break
      }
      if (!isSupportedImageFile(file)) {
        setError('Chỉ hỗ trợ ảnh định dạng JPG hoặc PNG.')
        continue
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        setError('Mỗi ảnh dung lượng tối đa 10 MB.')
        continue
      }
      nextItems.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      })
    }
    if (nextItems.length > 0) {
      setItems((prev) => [...prev, ...nextItems])
    }
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? [])
    event.target.value = ''
    appendFiles(selected)
  }

  function removeItem(id: string) {
    if (busy || uploadedOnce) return
    setItems((prev) => {
      const target = prev.find((it) => it.id === id)
      if (target) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((it) => it.id !== id)
    })
  }

  async function startCamera() {
    if (busy || cameraStarting || uploadedOnce) return
    setError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        'Trình duyệt hoặc thiết bị này không hỗ trợ chụp hình trực tiếp. Cô vui lòng chọn “Tải hình ảnh lên”.',
      )
      return
    }
    const reqId = ++cameraReqIdRef.current
    setCameraStarting(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      if (reqId !== cameraReqIdRef.current) {
        for (const track of stream.getTracks()) track.stop()
        return
      }
      streamRef.current = stream
      setCameraOpen(true)
    } catch {
      if (reqId !== cameraReqIdRef.current) return
      setError(
        'Không thể mở camera (có thể trình duyệt chưa được cấp quyền hoặc thiết bị không có camera). Cô có thể chọn “Tải hình ảnh lên”.',
      )
    } finally {
      if (reqId === cameraReqIdRef.current) {
        setCameraStarting(false)
      }
    }
  }

  function capturePhoto() {
    const video = videoRef.current
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setError('Camera đang khởi tạo, cô chờ một chút rồi bấm chụp lại nhé.')
      return
    }
    if (itemsRef.current.length >= MAX_UPLOAD_PAGES) {
      setError(`Mỗi bài nộp tối đa ${MAX_UPLOAD_PAGES} trang ảnh.`)
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      setError('Không thể chụp ảnh từ camera. Cô thử lại nhé.')
      return
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError('Không thể tạo file ảnh từ camera. Cô thử lại nhé.')
          return
        }
        const pageNo = itemsRef.current.length + 1
        const file = new File([blob], `chup-vo-trang-${pageNo}.jpg`, {
          type: 'image/jpeg',
        })
        appendFiles([file])
      },
      'image/jpeg',
      0.92,
    )
  }

  async function uploadAndGrade() {
    if (busy) return
    if (!uploadedOnce && items.length === 0) {
      setError('Cô vui lòng tải lên hoặc chụp ít nhất 1 ảnh bài làm của bé.')
      return
    }
    stopCamera()
    setError('')
    let uploaded = uploadedOnce
    try {
      if (!uploaded) {
        setPhase('UPLOADING')
        const form = new FormData()
        for (const item of items) {
          form.append('files', item.file)
        }
        await api.post(
          `/teacher/homework/${batchId}/enrollments/${enrollmentId}/pages`,
          form,
          { headers: { 'Content-Type': 'multipart/form-data' } },
        )
        uploaded = true
        setUploadedOnce(true)
      }
      setPhase('GRADING')
      const res = await api.post<HomeworkSubmissionRow>(
        `/teacher/homework/${batchId}/enrollments/${enrollmentId}/ai-grade`,
        undefined,
        { timeout: 120000 },
      )
      onGraded(res.data)
    } catch (failure) {
      const detailMsg = apiError(failure)
      if (uploaded) {
        setError(
          `Đã lưu ảnh bài làm của bé, nhưng AI chưa chấm được: ${detailMsg}. Cô có thể bấm “Thử AI chấm lại” hoặc đóng cửa sổ.`,
        )
      } else {
        setError(detailMsg)
      }
    } finally {
      setPhase('IDLE')
    }
  }

  return (
    <Modal
      title={`Chưa có ảnh bài làm — ${studentName}`}
      busy={busy}
      onClose={() => {
        stopCamera()
        onClose(uploadedOnce)
      }}
    >
      <p className="hw-publish-note">
        Bé chưa nộp ảnh bài làm. Cô vui lòng tải hình ảnh bài viết lên hoặc chụp
        hình trực tiếp để AI chấm nhanh nhé.
      </p>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png"
        multiple
        hidden
        onChange={handleFileChange}
      />

      {!uploadedOnce && (
        <div className="hw-capture-choices">
          <button
            type="button"
            className="hw-capture-choice"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
          >
            <span className="hw-capture-choice-icon">
              <Icon name="upload" size={22} />
            </span>
            <div>
              <strong>Tải hình ảnh lên</strong>
              <small>Chọn ảnh JPG/PNG từ máy tính hoặc điện thoại</small>
            </div>
          </button>

          <button
            type="button"
            className={`hw-capture-choice ${cameraOpen ? 'is-active' : ''}`}
            disabled={busy || cameraStarting}
            onClick={() => {
              if (cameraOpen) stopCamera()
              else void startCamera()
            }}
          >
            <span className="hw-capture-choice-icon is-camera">
              <Icon name="camera" size={22} />
            </span>
            <div>
              <strong>
                {cameraStarting
                  ? 'Đang mở camera...'
                  : cameraOpen
                    ? 'Đóng camera'
                    : 'Chụp hình'}
              </strong>
              <small>Chụp trực tiếp trang vở của bé bằng camera</small>
            </div>
          </button>
        </div>
      )}

      {cameraOpen && !uploadedOnce && (
        <div className="hw-camera-box">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="hw-camera-video"
          />
          <div className="hw-camera-actions">
            <button
              type="button"
              className="primary-button"
              disabled={busy}
              onClick={capturePhoto}
            >
              <Icon name="camera" size={16} />
              Chụp ảnh
            </button>
            <button
              type="button"
              className="soft-button"
              disabled={busy}
              onClick={stopCamera}
            >
              Tắt camera
            </button>
          </div>
        </div>
      )}

      {items.length > 0 && (
        <div className="hw-pending-box">
          <div className="hw-pending-head">
            <strong>
              Ảnh đã chọn ({items.length}/{MAX_UPLOAD_PAGES} trang)
            </strong>
            {!uploadedOnce && (
              <span className="hw-pending-hint">
                Cô có thể thêm hoặc chụp thêm trang trước khi chấm.
              </span>
            )}
          </div>
          <div className="hw-pages-strip">
            {items.map((item, idx) => (
              <div key={item.id} className="hw-page-thumb-box">
                <img
                  src={item.previewUrl}
                  alt={`Trang ${idx + 1}`}
                  className="hw-page-thumb"
                />
                <div className="hw-pending-item-actions">
                  <span>Trang {idx + 1}</span>
                  {!uploadedOnce && !busy && (
                    <button
                      type="button"
                      className="hw-thumb-remove"
                      aria-label={`Xóa trang ${idx + 1}`}
                      onClick={() => removeItem(item.id)}
                    >
                      <Icon name="close" size={14} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}

      <div className="dialog-actions">
        <button
          type="button"
          className="soft-button"
          disabled={busy}
          onClick={() => {
            stopCamera()
            onClose(uploadedOnce)
          }}
        >
          {uploadedOnce ? 'Đóng' : 'Hủy'}
        </button>
        <button
          type="button"
          className="primary-button"
          disabled={busy || (!uploadedOnce && items.length === 0)}
          onClick={() => void uploadAndGrade()}
        >
          <Icon name="sparkles" size={16} />
          {phase === 'UPLOADING'
            ? 'Đang tải ảnh lên...'
            : phase === 'GRADING'
              ? 'AI đang chấm bài...'
              : uploadedOnce
                ? 'Thử AI chấm lại'
                : `Tải ảnh & AI chấm ngay (${items.length})`}
        </button>
      </div>
    </Modal>
  )
}
