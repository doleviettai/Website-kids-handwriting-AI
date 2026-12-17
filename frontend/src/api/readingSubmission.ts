import { isAxiosError } from 'axios'
import { api } from './client'
import type { ReadingAttempt } from '../components/reading-types'

type RequestState = { status: 'SAVED' | 'PENDING' | 'NOT_FOUND'; attempt: ReadingAttempt | null }
export type ReadingRequest = { id: string; hash: string }
class WaitingForReading extends Error {}
const abortError = () => new DOMException('Request cancelled', 'AbortError')
function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return }
    const cancel = () => { clearTimeout(timer); reject(abortError()) }
    const timer = setTimeout(() => { signal.removeEventListener('abort', cancel); resolve() }, ms)
    signal.addEventListener('abort', cancel, { once: true })
  })
}
async function lookup(studentId: number, id: string, signal: AbortSignal) {
  try {
    const { data } = await api.get<RequestState>('/reading/students/' + studentId + '/requests/' + id, { signal, timeout: 10000 })
    return data
  } catch (error) {
    // Older running backends can deny their /error dispatch for an unknown lookup route.
    // Verify both role and ownership; POST still enforces permissions and the same UUID.
    if (!isAxiosError(error) || ![403, 404, 405].includes(error.response?.status ?? 0)) throw error
    const { data: account } = await api.get<{ role: string }>('/auth/me', { signal })
    if (account.role !== 'PARENT') throw new Error('Tab này đang dùng tài khoản khác vai trò phụ huynh. Ba mẹ đăng nhập tài khoản phụ huynh để gửi bài đọc nhé.', { cause: error })
    const { data: students } = await api.get<{ id: number }[]>('/students', { signal })
    if (!students.some(student => student.id === studentId)) throw new Error('Hồ sơ bé không thuộc tài khoản phụ huynh ở tab này. Ba mẹ chọn lại hồ sơ của mình nhé.', { cause: error })
    return { status: 'NOT_FOUND', attempt: null } satisfies RequestState
  }
}
export async function prepareReadingRequest(blob: Blob, studentId: number, itemId: string, signal: AbortSignal, scope: string): Promise<ReadingRequest> {
  const bytes = await blob.arrayBuffer()
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const hash = blob.type + ':' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
  if (signal.aborted) throw abortError()
  const key = 'netxinh.reading.request.' + studentId + '.' + itemId + (scope === 'practice' ? '' : '.' + scope)
  let previous: ReadingRequest | null = null
  try { previous = JSON.parse(sessionStorage.getItem(key) ?? 'null') } catch { /* session storage optional */ }
  if (previous && typeof previous.id === 'string' && typeof previous.hash === 'string') {
    if (previous.hash === hash) return previous
    const state = await lookup(studentId, previous.id, signal)
    if (state.status === 'PENDING') throw new Error('Bài đọc trước vẫn đang được xử lý. Ba mẹ xem hành trình hoặc đợi rồi thử gửi lại nhé.')
  }
  const next = { id: crypto.randomUUID(), hash }
  try { sessionStorage.setItem(key, JSON.stringify(next)) } catch { /* component retains ID */ }
  return next
}

export async function sendReadingAttempt(blob: Blob, studentId: number, itemId: string, request: ReadingRequest,
  signal: AbortSignal, status: (message: string) => void): Promise<ReadingAttempt> {
  const extension = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : blob.type.includes('wav') ? 'wav' : blob.type.includes('mpeg') ? 'mp3' : blob.type.includes('flac') ? 'flac' : 'webm'
  for (let retry = 0; ; retry++) {
    try {
      status('Đang kiểm tra bài đọc đã được lưu chưa…')
      const state = await lookup(studentId, request.id, signal)
      if (state.status === 'SAVED' && state.attempt) return state.attempt
      if (state.status === 'PENDING') throw new WaitingForReading()
      const form = new FormData()
      form.append('file', blob, 'bai-doc.' + extension)
      form.append('studentId', String(studentId)); form.append('itemId', itemId); form.append('requestId', request.id)
      status('Pip đang nghe bài đọc của bé…')
      try {
        const { data } = await api.post<ReadingAttempt>('/reading/attempts', form, { timeout: 180000, signal })
        return data
      } catch (error) {
        if (signal.aborted) throw abortError()
        if (isAxiosError<{ code?: string }>(error) && error.response?.data?.code === 'SPEECH_BUSY') throw new WaitingForReading()
        if (isAxiosError(error) && (!error.response || error.code === 'ECONNABORTED' || [502, 504].includes(error.response.status))) {
          status('Chưa rõ bài đã lưu chưa. Đang kiểm tra lại, bé giữ bản ghi nhé…')
          const recovered = await lookup(studentId, request.id, signal)
          if (recovered.status === 'SAVED' && recovered.attempt) return recovered.attempt
          if (recovered.status === 'PENDING') throw new WaitingForReading()
          throw new Error('Chưa kết nối được máy chủ hoặc bài chưa được lưu. Bản ghi và mã lượt vẫn được giữ; ba mẹ bấm Thử gửi lại nhé.', { cause: error })
        }
        throw error
      }
    } catch (error) {
      if (signal.aborted) throw abortError()
      if (!(error instanceof WaitingForReading)) throw error
      if (retry >= 3) throw new Error('Pip vẫn đang bận. Bản ghi và mã lượt được giữ nguyên. Ba mẹ bấm Thử gửi lại sau một chút nhé.', { cause: error })
      const seconds = 2 ** (retry + 1)
      status('Pip đang bận. Sẽ thử lại sau ' + seconds + ' giây (' + (retry + 1) + '/3); bản ghi vẫn được giữ.')
      await wait(seconds * 1000, signal)
    }
  }
}
