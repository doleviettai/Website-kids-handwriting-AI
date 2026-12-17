export type ReadingItem = {
  id: string
  lessonId: string
  kind: 'LETTER' | 'WORD' | 'SENTENCE'
  text: string
  uppercase: string | null
  sampleText: string
  illustration: string
  exampleText?: string | null
  acceptedTexts: string[]
  difficulty: number
}
export type ReadingLesson = { id: string; title: string; description: string; category: string; items: ReadingItem[] }
export type ReadingWord = { expected: string; recognized: string; status: 'MATCH' | 'SUBSTITUTION' | 'MISSING' | 'EXTRA' }
export type ReadingMatch = {
  version: string; correct: boolean; percentage: number; matchingParts: number; totalParts: number
  expectedText: string; decorativeStars: number; encouragement: string; practiceTips: string[]
  syllables: { expected: string; recognized: string; status: string; matchingParts: number; totalParts: number
    expectedParts: Record<string, string>; recognizedParts: Record<string, string>; practiceTips: string[] }[]
}
export type ReadingAttempt = {
  id: number
  studentId: number
  itemId: string
  expectedText: string
  transcript: string
  comparison: { readingMatch?: ReadingMatch | null; matched: boolean; accuracy: number; words: ReadingWord[]; matchedWords: string[]; unmatchedWords: string[] }
  durationSeconds: number
  processingTimeMs: number
  model: string
  createdAt: string
  feedback: string
}
export type ReadingHistory = { content: ReadingAttempt[]; page: number; totalPages: number; totalElements: number }
export type ReadingSummary = {
  studentId: number; attempts: number; matchedAttempts: number; unmatchedAttempts: number
  studySeconds: number; recordedSeconds: number; practicedLetters: number; practicedWords: number; streakDays: number
  practicedItems: number; completedLessons: number; gameRounds: number; correctGameRounds: number
  completedGames: number; stars: number; xp: number; level: number
  progress: { itemId: string; attempts: number; matchedAttempts: number; lastAttemptAt: string }[]
  days: { date: string; attempts: number; gameRounds: number }[]
  badges: { id: string; title: string; description: string; earned: boolean }[]
  collectionItemIds: string[]
}
export type GameType = 'LISTEN_CHOOSE' | 'PICTURE_READ' | 'FIND_LETTER' | 'SPELL_WORD' | 'LISTEN_REPEAT' | 'SECRET' | 'MATCH_PAIRS'
export type ReadingQuestion = { index: number; mode: string; promptText: string; item: ReadingItem; choices: ReadingItem[]; letters: string[]; leftItems: ReadingItem[]; rightItems: ReadingItem[] }
export type ReadingGame = { id: string; studentId: number; type: GameType; difficulty: number; totalQuestions: number; answered: number; correct: number; completed: boolean; stars: number; xp: number; question: ReadingQuestion | null; lastAnswerCorrect?: boolean; lastFeedback?: string }
export const READING_WORLDS = [
  { id: 'alphabet', title: 'Khu vườn chữ cái', label: 'Chữ cái', description: '29 người bạn nhỏ, thật nhiều điều mới!', art: 'book', tone: 'lavender' },
  { id: 'animals', title: 'Khu rừng vui nhộn', label: 'Động vật', description: 'Làm quen những người bạn đáng yêu.', art: 'cat', tone: 'peach' },
  { id: 'plants', title: 'Vườn xanh của bé', label: 'Cây cối', description: 'Ngắm cây lớn lên, gọi tên chiếc lá.', art: 'tree', tone: 'mint' },
  { id: 'fruits', title: 'Giỏ quả ngọt lành', label: 'Hoa quả', description: 'Đọc một từ, khám phá một vị ngon.', art: 'apple', tone: 'rose' },
  { id: 'objects', title: 'Đồ vật quanh em', label: 'Đồ vật', description: 'Những người bạn ở ngay bên mình.', art: 'bag', tone: 'blue' },
  { id: 'sentences', title: 'Câu chuyện tí hon', label: 'Từ & câu', description: 'Từ những từ nhỏ đến một câu trọn vẹn.', art: 'book', tone: 'yellow' },
] as const
