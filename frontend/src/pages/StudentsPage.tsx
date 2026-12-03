import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, apiError } from '../api/client'
import type { Student, StudentInput } from '../api/types'
import type { Grade } from '../types'
import { gradeLabels } from '../data'
import { useWorkspace } from '../context/workspace-context'
import { Mascot } from '../components/Artwork'
import { Icon } from '../components/Icons'
import { ErrorPanel, Loading } from '../components/Feedback'
import { Modal } from '../components/Modal'

const GRADE_AGE_OFFSET: Record<Grade, number> = {
  MAU_GIAO: 5,
  LOP_1: 6,
  LOP_2: 7,
  LOP_3: 8,
  LOP_4: 9,
  LOP_5: 10,
}

function birthYearForGrade(grade: Grade, currentYear: number): number {
  return currentYear - GRADE_AGE_OFFSET[grade]
}

function gradeForBirthYear(year: number, currentYear: number): Grade {
  const age = currentYear - year
  if (age <= 5) return 'MAU_GIAO'
  if (age === 6) return 'LOP_1'
  if (age === 7) return 'LOP_2'
  if (age === 8) return 'LOP_3'
  if (age === 9) return 'LOP_4'
  return 'LOP_5'
}

function StudentEditor({
  student,
  onClose,
  onSaved,
}: {
  student: Student | null
  onClose: () => void
  onSaved: (student: Student) => void
}) {
  const currentYear = new Date().getFullYear()
  const initialGrade: Grade = student?.gradeLevel ?? 'MAU_GIAO'
  const initialBirthYear =
    student?.birthYear ?? birthYearForGrade(initialGrade, currentYear)

  const [birthYear, setBirthYear] = useState(String(initialBirthYear))
  const [gradeLevel, setGradeLevel] = useState<Grade>(initialGrade)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')

  function handleBirthYearChange(raw: string) {
    setBirthYear(raw)
    if (raw.trim().length !== 4) return
    const parsed = Number(raw)
    if (Number.isInteger(parsed) && parsed >= 2008 && parsed <= currentYear) {
      setGradeLevel(gradeForBirthYear(parsed, currentYear))
    }
  }

  function handleGradeChange(nextGrade: Grade) {
    setGradeLevel(nextGrade)
    setBirthYear(String(birthYearForGrade(nextGrade, currentYear)))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const values = new FormData(event.currentTarget)
    const input: StudentInput = {
      nickname: String(values.get('nickname')).trim().normalize('NFC'),
      birthYear: Number(birthYear),
      gradeLevel,
    }
    if (!input.nickname) {
      setError('Ba mẹ nhập biệt danh của bé nhé.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const response = student
        ? await api.put<Student>(`/students/${student.id}`, input)
        : await api.post<Student>('/students', input)
      onSaved(response.data)
    } catch (failure) {
      setError(apiError(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title={student ? 'Chỉnh sửa hồ sơ bé' : 'Thêm một người bạn nhỏ'}
      onClose={onClose}
      busy={busy}
    >
      <p className="dialog-intro">
        Chỉ cần biệt danh, năm sinh và cấp học để chuẩn bị nội dung phù hợp với
        con.
      </p>
      <form className="account-form" onSubmit={submit}>
        <label>
          Biệt danh của bé
          <input
            name="nickname"
            required
            autoFocus
            minLength={1}
            maxLength={50}
            defaultValue={student?.nickname ?? ''}
            placeholder="Ví dụ: Bông, Sóc, Mít..."
            disabled={busy}
          />
        </label>
        <div className="form-grid">
          <label>
            Năm sinh
            <input
              name="birthYear"
              type="number"
              min={2008}
              max={currentYear}
              value={birthYear}
              onChange={(e) => handleBirthYearChange(e.target.value)}
              required
              disabled={busy}
            />
          </label>
          <label>
            Cấp học
            <select
              name="gradeLevel"
              aria-label="Cấp học"
              value={gradeLevel}
              onChange={(e) => handleGradeChange(e.target.value as Grade)}
              disabled={busy}
            >
              <option value="MAU_GIAO">Mẫu giáo</option>
              <option value="LOP_1">Lớp 1</option>
              <option value="LOP_2">Lớp 2</option>
              <option value="LOP_3">Lớp 3</option>
              <option value="LOP_4">Lớp 4</option>
              <option value="LOP_5">Lớp 5</option>
            </select>
          </label>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button
            type="button"
            className="soft-button"
            onClick={onClose}
            disabled={busy}
          >
            Để sau
          </button>
          <button className="primary-button" disabled={busy}>
            {busy ? 'Đang lưu...' : 'Lưu hồ sơ bé'}
            <Icon name="check" size={18} />
          </button>
        </div>
      </form>
    </Modal>
  )
}

function DeleteStudent({
  student,
  onClose,
  onDeleted,
}: {
  student: Student
  onClose: () => void
  onDeleted: () => void
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function remove() {
    setBusy(true)
    setError('')
    try {
      await api.delete(`/students/${student.id}`)
      onDeleted()
    } catch (failure) {
      setError(apiError(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title={`Xóa hồ sơ ${student.nickname}?`}
      onClose={onClose}
      busy={busy}
    >
      <p className="dialog-intro">
        Hồ sơ chưa có lịch sử học sẽ được xóa khỏi tài khoản. Nếu bé đã có bài
        viết, hệ thống sẽ giữ hồ sơ để bảo toàn hành trình của con.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <button className="soft-button" disabled={busy} onClick={onClose}>
          Giữ lại hồ sơ
        </button>
        <button
          className="primary-button"
          disabled={busy}
          onClick={() => void remove()}
        >
          {busy ? 'Đang xóa...' : 'Xóa hồ sơ'}
        </button>
      </div>
    </Modal>
  )
}

export function StudentsPage() {
  const { students, selected, choose } = useWorkspace(),
    navigate = useNavigate()
  const [editor, setEditor] = useState<Student | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Student | null>(null)
  const [joining, setJoining] = useState<Student | null>(null)
  const [notice, setNotice] = useState('')
  function saved(student: Student) {
    setEditor(null)
    choose(student.id)
    students.reload()
    setNotice(`Đã lưu hồ sơ ${student.nickname} và chọn bé để vào học.`)
  }
  return (
    <div className="page-enter">
      <div className="section-heading page-title">
        <div>
          <span className="eyebrow">MỖI BÉ MỘT HÀNH TRÌNH RIÊNG</span>
          <h1>Hôm nay ai học cùng Pip?</h1>
          <p>
            Thêm em bé, chỉnh biệt danh hoặc cấp học và chọn hồ sơ của con để
            vào học.
          </p>
        </div>
        <button className="primary-button" onClick={() => setEditor('new')}>
          <Icon name="user" size={19} /> Thêm hồ sơ bé
        </button>
      </div>
      {notice && (
        <p className="success-notice" role="status">
          <Icon name="check" size={18} />
          {notice}
        </p>
      )}
      {students.loading ? (
        <Loading message="Đang tải hồ sơ của gia đình..." />
      ) : students.error ? (
        <ErrorPanel message={students.error} onRetry={students.reload} />
      ) : (
        <>
          <div className="student-grid">
            {students.data?.map((student, index) => (
              <article
                key={student.id}
                className={`student-card panel tone-${index % 4} ${selected?.id === student.id ? 'selected-student' : ''}`}
              >
                <div className="student-card-top">
                  <span>
                    {selected?.id === student.id ? (
                      <>
                        <Icon name="check" size={14} /> Đang chọn
                      </>
                    ) : (
                      'Bạn nhỏ của Pip'
                    )}
                  </span>
                  <div>
                    <button
                      className="icon-button"
                      onClick={() => setEditor(student)}
                      aria-label={`Sửa hồ sơ ${student.nickname}`}
                    >
                      <Icon name="pen" size={18} />
                    </button>
                    <button
                      className="icon-button"
                      onClick={() => setDeleting(student)}
                      aria-label={`Xóa hồ sơ ${student.nickname}`}
                    >
                      <Icon name="trash" size={18} />
                    </button>
                  </div>
                </div>
                <div className="student-avatar">
                  <Mascot waving={index % 2 === 0} />
                </div>
                <h2>{student.nickname}</h2>
                <p>
                  {gradeLabels[student.gradeLevel]}
                  {student.birthYear ? ` · Sinh năm ${student.birthYear}` : ''}
                </p>
                <button
                  className={
                    selected?.id === student.id
                      ? 'primary-button'
                      : 'soft-button'
                  }
                  onClick={() => {
                    choose(student.id)
                    navigate('/')
                  }}
                >
                  Vào góc học tập
                  <Icon name="arrow" size={18} />
                </button>
                <button
                  type="button"
                  className="text-button join-class-link"
                  onClick={() => setJoining(student)}
                >
                  Nhập mã lớp cô giáo
                </button>
              </article>
            ))}
          </div>
          {!students.data?.length && (
            <section className="onboarding-empty panel">
              <Mascot waving />
              <div>
                <span className="eyebrow">GIA ĐÌNH MÌNH BẮT ĐẦU NHÉ</span>
                <h2>Một góc học tập dành riêng cho con</h2>
                <p>
                  Ba mẹ thêm hồ sơ đầu tiên để Pip chuẩn bị bài học theo cấp của
                  bé. Mỗi bé có hồ sơ và hành trình riêng.
                </p>
                <button
                  className="primary-button"
                  onClick={() => setEditor('new')}
                >
                  Tạo hồ sơ đầu tiên
                  <Icon name="arrow" size={18} />
                </button>
              </div>
            </section>
          )}
        </>
      )}
      <div className="family-note">
        <Icon name="shield" size={23} />
        <p>
          Ba mẹ chỉ xem và chỉnh sửa các hồ sơ thuộc tài khoản đang đăng nhập.
          Hồ sơ của tài khoản khác được bảo vệ. Thông tin các bé được lưu lại
          khi gia đình đăng nhập lần sau.
        </p>
      </div>
      {editor && (
        <StudentEditor
          key={editor === 'new' ? 'new' : editor.id}
          student={editor === 'new' ? null : editor}
          onClose={() => setEditor(null)}
          onSaved={saved}
        />
      )}{' '}
      {deleting && (
        <DeleteStudent
          student={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null)
            students.reload()
            setNotice('Đã xóa hồ sơ bé.')
          }}
        />
      )}
      {joining && (
        <JoinClassroomModal
          student={joining}
          onClose={() => setJoining(null)}
          onJoined={(classroomName) => {
            setJoining(null)
            setNotice(
              `Đã liên kết bé ${joining.nickname} vào ${classroomName}. Báo cáo của cô sẽ hiện ở Góc ba mẹ.`,
            )
          }}
        />
      )}
    </div>
  )
}

function JoinClassroomModal({
  student,
  onClose,
  onJoined,
}: {
  student: Student
  onClose: () => void
  onJoined: (classroomName: string) => void
}) {
  const [joinCode, setJoinCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !joinCode.trim()) return
    setBusy(true)
    setError('')
    try {
      const res = await api.post<{ classroomName: string }>(
        `/students/${student.id}/join-classroom`,
        { joinCode: joinCode.trim().toUpperCase() },
      )
      onJoined(res.data.classroomName)
    } catch (failure) {
      setError(apiError(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={`Liên kết bé ${student.nickname} với lớp của cô`}
      busy={busy}
      onClose={onClose}
    >
      <p className="dialog-intro">
        Nhập mã lớp <strong>{gradeLabels[student.gradeLevel]}</strong> do giáo
        viên chủ nhiệm cung cấp để liên kết hồ sơ bé và nhận báo cáo trực tiếp
        trên NétXinh.
      </p>
      <form className="account-form" onSubmit={(e) => void submit(e)}>
        <label>
          Mã mời lớp
          <input
            required
            maxLength={16}
            value={joinCode}
            disabled={busy}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="Ví dụ: AB12CD34"
          />
        </label>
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
            Hủy
          </button>
          <button type="submit" className="primary-button" disabled={busy}>
            {busy ? 'Đang liên kết...' : 'Tham gia lớp'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
