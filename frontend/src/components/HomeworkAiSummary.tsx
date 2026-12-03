import type { HomeworkAiResult } from '../api/types'
import { Icon } from './Icons'

const RATING_LABELS: Record<string, string> = {
  HOAN_THANH_TOT: 'Hoàn thành tốt',
  HOAN_THANH: 'Hoàn thành',
  CAN_CO_GANG: 'Cần cố gắng',
}

const ERROR_CODE_LABELS: Record<string, string> = {
  MARGIN_OVERFLOW: 'Chữ tràn lề',
  WRONG_SPACING: 'Khoảng cách chưa đều',
  UNEVEN_SIZE: 'Cỡ chữ chưa đều',
  HEAVY_CORRECTION: 'Tẩy xóa nhiều',
  BASELINE_DRIFT: 'Lệch dòng kẻ đậm',
  WRONG_HEIGHT_GRID: 'Chưa đủ độ cao ô ly',
  ROUND_TOO_OPEN: 'Nét cong chưa kín',
  SHAKY_STROKE: 'Nét hơi run',
  WRONG_DIACRITIC_POS: 'Vị trí dấu chưa chuẩn',
  POOR_PROPORTION: 'Tỉ lệ chữ chưa cân đối',
  IRREGULAR_STROKES: 'Nét chữ chưa đều',
  UNEVEN_STROKE_SHAPE: 'Hình dáng nét chưa đều',
  NO_HANDWRITING_DETECTED: 'Không nhận thấy nét chữ rõ',
  IMAGE_TOO_SMALL: 'Ảnh độ phân giải thấp',
}

function pct(val: number | null | undefined): string {
  if (val == null || Number.isNaN(val)) return '—'
  const n = val <= 1 ? val * 100 : val
  return `${Math.round(n)}%`
}

function formatRubricItems(rubric: Record<string, number | null | undefined> | null | undefined) {
  if (!rubric) return []
  const items: Array<{ label: string; value: number }> = []
  const push = (label: string, ...keys: string[]) => {
    for (const k of keys) {
      const v = rubric[k]
      if (typeof v === 'number' && !Number.isNaN(v)) {
        items.push({ label, value: v })
        return
      }
    }
  }
  push('Đúng đề', 'dung_chu_de', 'on_topic', 'relevance', 'dung_de')
  push('Chính tả', 'chinh_ta_ngu_phap', 'spelling', 'chinh_ta')
  push('Diễn đạt', 'dien_dat_tu_ngu', 'expression', 'clarity', 'dien_dat')
  push('Cảm xúc', 'sang_tao_cam_xuc', 'emotion', 'creativity', 'cam_xuc')
  if (items.length === 0) {
    for (const [k, v] of Object.entries(rubric)) {
      if (typeof v === 'number' && !Number.isNaN(v)) {
        items.push({ label: k, value: v })
      }
    }
  }
  return items
}

export function HomeworkAiSummary({ aiResult }: { aiResult: HomeworkAiResult | null | undefined }) {
  if (!aiResult) return null
  const metrics = aiResult.metrics
  const content = aiResult.content_grading
  const rubricItems = formatRubricItems(content?.rubric)
  const spellingCount = content?.spelling_errors?.length ?? 0
  const errorCodes = metrics?.error_codes ?? []

  return (
    <div className="hw-ai-summary">
      <div className="hw-ai-summary-head">
        <div className="hw-ai-summary-title">
          <Icon name="sparkles" size={16} />
          <strong>Phân tích AI tham khảo</strong>
          {aiResult.suggested_score != null && (
            <span className="hw-ai-score-pill">
              Gợi ý: {aiResult.suggested_score}/10
              {aiResult.suggested_rating
                ? ` · ${RATING_LABELS[aiResult.suggested_rating] ?? aiResult.suggested_rating}`
                : ''}
            </span>
          )}
        </div>
      </div>

      {metrics && (
        <div className="hw-ai-metrics-grid">
          <div className="hw-ai-metric-box">
            <span>Trình bày</span>
            <strong>
              {metrics.presentation_score != null ? `${metrics.presentation_score}/100` : '—'}
            </strong>
          </div>
          <div className="hw-ai-metric-box">
            <span>Nét chữ</span>
            <strong>
              {metrics.stroke_quality_score != null ? `${metrics.stroke_quality_score}/100` : '—'}
            </strong>
          </div>
          <div className="hw-ai-metric-box">
            <span>Thẳng hàng</span>
            <strong>{pct(metrics.line_straightness)}</strong>
          </div>
          <div className="hw-ai-metric-box">
            <span>Đều cỡ chữ</span>
            <strong>{pct(metrics.size_consistency)}</strong>
          </div>
          <div className="hw-ai-metric-box">
            <span>Tẩy xóa</span>
            <strong>{pct(metrics.correction_ratio)}</strong>
          </div>
        </div>
      )}

      {content?.enabled && (
        <div className="hw-ai-content-box">
          <div className="hw-ai-content-head">
            <strong>
              {content.mode === 'DICTATION'
                ? 'Nội dung chính tả'
                : 'Nội dung viết văn'}
            </strong>
            {content.content_score != null && (
              <span className="hw-ai-score-pill is-content">
                Nội dung: {Math.round(content.content_score)}/100
              </span>
            )}
          </div>

          {rubricItems.length > 0 && (
            <div className="hw-ai-rubric-grid">
              {rubricItems.map((r) => (
                <div key={r.label} className="hw-ai-rubric-item">
                  <span>{r.label}</span>
                  <strong>{Math.round(r.value)}/100</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {(errorCodes.length > 0 || spellingCount > 0) && (
        <div className="hw-ai-error-chips">
          {errorCodes.map((code) => (
            <span key={code} className="hw-ai-error-chip">
              {ERROR_CODE_LABELS[code] ?? code}
            </span>
          ))}
          {spellingCount > 0 && (
            <span className="hw-ai-error-chip">
              {spellingCount} lỗi chính tả
            </span>
          )}
        </div>
      )}
    </div>
  )
}
