export type StoryProgress = { confirmedViews: number; completedActivities: number; latestAnswered: number | null; latestTotal: number | null; lastCompletedAt: string | null }
export type Story = {
  id: string; title: string; description: string; youtubeId: string; thumbnail: string; category: string
  summary: string; lesson: string; verificationStatus: string; publicationStatus: string; sourceUrl: string
  activityCount: number; activityStatus: string; progress: StoryProgress
}
export type StoryCatalog = { studentId: number; grade: string; audience: string; audienceLabel: string; stories: Story[] }
export type StoryDetail = Omit<StoryCatalog, 'stories'> & { story: Story }
export type StoryQuestion = { id: string; kind: string; prompt: string; options: { id: string; label: string; icon: string }[] }
export type StorySession = {
  id: string; studentId: number; storyId: string; title: string; summary: string; lesson: string; sourceUrl: string
  grade: string; audience: string; audienceLabel: string; viewingEvidence: string; clientReportedEnded: boolean
  confirmedAt: string; activityStatus: string; totalQuestions: number; answered: number; correct: number; completed: boolean
  completedAt: string | null; questions: StoryQuestion[]
  answers: { questionId: string; optionId: string; correct: boolean; explanation: string; understanding: string }[]
  understood: string[]; encouragement: string
}
export type StoryHistory = {
  content: { id: string; storyId: string; title: string; grade: string; audienceLabel: string; answered: number; totalQuestions: number
    correct: number; confirmedAt: string; completedAt: string | null; lesson: string; viewingEvidence: string }[]
  page: number; totalPages: number; totalElements: number; completedActivities: number
}
