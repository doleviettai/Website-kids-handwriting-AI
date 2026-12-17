import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import {
  audioSnapshot, playReadingAnimal, playRecordedAudio, preloadReadingSamples, readingEffect, setReadingMusic,
  setReadingMuted, setReadingVolume, speakReadingText, stopOwnedAudio, stopReadingAudio, subscribeAudio,
  pauseReadingAudio, resumeReadingAudio, replayReadingAudio, seekReadingAudio, setReadingRate, speakPhonics,
} from '../audio/readingAudio'

import type { PhonicsMode, PhonicsWord } from '../audio/phonics'

export function useReadingAudio() {
  const [owner] = useState(() => Symbol('reading-audio'))
  const state = useSyncExternalStore(subscribeAudio, audioSnapshot)
  useEffect(() => {
    void preloadReadingSamples()
    return () => stopOwnedAudio(owner)
  }, [owner])
  const speak = useCallback((text: string) => speakReadingText(owner, text), [owner])
  const pronounce = useCallback((word: PhonicsWord, mode: PhonicsMode) => speakPhonics(owner, word, mode), [owner])
  const playAnimal = useCallback((animal: string) => playReadingAnimal(owner, animal), [owner])
  const playRecording = useCallback((element: HTMLAudioElement) => playRecordedAudio(owner, element), [owner])
  const setMusicEnabled = useCallback((enabled: boolean) => setReadingMusic(owner, enabled), [owner])
  const stopAll = useCallback(() => stopReadingAudio(), [])
  return {
    muted: state.muted, volume: state.volume, musicEnabled: state.musicEnabled,
    sessionId: state.sessionId, segment: state.segment, isOwner: state.owner === owner,
    status: state.status, text: state.text, duration: state.duration, position: state.position,
    progress: state.progress, kind: state.kind, rate: state.rate,
    busy: state.owner === owner && state.busy,
    message: state.owner === owner ? state.message : '',
    speak, pronounce, playAnimal, playRecording, effect: readingEffect, setMuted: setReadingMuted,
    setVolume: setReadingVolume, stopAll, setMusicEnabled,
    pause: pauseReadingAudio, resume: resumeReadingAudio, replay: replayReadingAudio,
    seek: seekReadingAudio, setRate: setReadingRate,
  }
}
