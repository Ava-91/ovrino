import { useCallback, useEffect, useMemo, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { DeviceTtsProvider } from '../services/device-tts';
import type { VoiceProfile } from '../services/tts';
import { languageMatches, type VoiceOption } from '../services/native-voices';
import type { VoicePreset } from '../data/voice-presets';
import { detectTextLanguage, estimatedSpeechSeconds, normalizeSpeechText } from '../services/text-utils';
import { clearHistory, deleteHistoryItem, readHistory, saveHistoryItem, type SpeechHistoryItem } from '../services/history';
import { clearHistoryFavorites, readFavorites, setFavorite, type FavoriteState } from '../services/favorites';
import { readSpeechSettings, saveSpeechSettings } from '../services/settings';
import { validateSpeechText } from '../services/usage-limits';
import { useSpeechSession } from './useSpeechSession';
import { useReadingText } from './useReadingText';
import { useDeviceVoices } from './useDeviceVoices';

type GenerationState = 'idle' | 'speaking' | 'error';
const ttsProvider = new DeviceTtsProvider();

function toTtsVoice(voice: VoiceOption): VoiceProfile {
  return {
    id: voice.id,
    name: voice.name,
    accent: voice.accent,
    language: voice.nativeLanguage,
    nativeVoiceId: voice.nativeVoiceId,
  };
}

export function useOvrinoController() {
  const [text, setText] = useState('');
  const { voices, loading: voicesLoading, error: voiceLoadError, reload: reloadVoices } = useDeviceVoices();
  const [selectedVoiceId, setSelectedVoiceId] = useState('');
  const [pickerVisible, setPickerVisible] = useState(false);
  const [generationState, setGenerationState] = useState<GenerationState>('idle');
  const [hasGenerated, setHasGenerated] = useState(false);
  const [rate, setRate] = useState(1);
  const [pitch, setPitch] = useState(1);
  const [readingRate, setReadingRate] = useState(1);
  const [history, setHistory] = useState<SpeechHistoryItem[]>([]);
  const [favorites, setFavorites] = useState<FavoriteState>({ voices: [], history: [] });
  const [limitMessage, setLimitMessage] = useState('');
  const [readingIndex, setReadingIndex] = useState(0);
  const [readingActive, setReadingActive] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const speechSession = useSpeechSession();

  const selectedVoice = useMemo(
    () => voices.find((voice) => voice.id === selectedVoiceId) ?? voices[0],
    [selectedVoiceId, voices],
  );
  const suggestedVoice = useMemo(() => {
    const language = detectTextLanguage(text);
    if (language !== 'fa' && language !== 'ar' && language !== 'en') return undefined;
    return voices.find((voice) => languageMatches(voice.nativeLanguage, language));
  }, [text, voices]);
  const {
    sentences: readingSentences,
    paragraphs: readingParagraphs,
    paragraphStarts,
    getParagraphIndex,
  } = useReadingText(text);
  const currentParagraph = getParagraphIndex(readingIndex);
  const canGenerate = Boolean(text.trim() && selectedVoice);
  const isSpeaking = generationState === 'speaking';
  const wordCountLocal = (value: string) =>
    value.trim() ? normalizeSpeechText(value).split(/\s+/).filter(Boolean).length : 0;
  const estimatedMinutes = estimatedSpeechSeconds(text, rate);

  const loadPersistedState = useCallback(async () => {
    try {
      const [savedHistory, savedFavorites, savedSettings] = await Promise.all([
        readHistory(),
        readFavorites(),
        readSpeechSettings(),
      ]);
      setHistory(savedHistory);
      setFavorites(savedFavorites);
      if (savedSettings.voiceId) setSelectedVoiceId(savedSettings.voiceId);
      if (typeof savedSettings.rate === 'number') setRate(savedSettings.rate);
      if (typeof savedSettings.pitch === 'number') setPitch(savedSettings.pitch);
    } catch {
      setLimitMessage('Some saved settings could not be loaded. Your current session is still available.');
    } finally {
      setSettingsLoaded(true);
    }
  }, []);

  useEffect(() => {
    void loadPersistedState();
    return () => {
      speechSession.cancel();
      void ttsProvider.stop();
    };
  }, []);

  useEffect(() => {
    if (voices.length && !voices.some((voice) => voice.id === selectedVoiceId)) {
      setSelectedVoiceId(voices[0].id);
    }
  }, [voices, selectedVoiceId]);

  useEffect(() => {
    if (!settingsLoaded || !selectedVoice) return;
    void saveSpeechSettings({ voiceId: selectedVoice.id, rate, pitch }).catch(() => {
      setLimitMessage('Your speech settings could not be saved.');
    });
  }, [settingsLoaded, selectedVoice, rate, pitch]);

  const reserveUsage = (spokenText: string) => {
    const decision = validateSpeechText(spokenText);
    if (!decision.allowed) {
      setLimitMessage(
        decision.reason === 'text-too-long'
          ? 'That text is too long for one speech request.'
          : 'Enter some text before generating speech.',
      );
      return false;
    }
    setLimitMessage('');
    return true;
  };

  const speakReadingSentence = async (index: number, token: number) => {
    if (!selectedVoice || !speechSession.isCurrent(token) || !readingSentences[index]) return;
    try {
      await ttsProvider.speak({
        text: readingSentences[index],
        voice: toTtsVoice(selectedVoice),
        settings: { rate: readingRate, pitch },
      });
      if (!speechSession.isCurrent(token)) return;
      if (index < readingSentences.length - 1) {
        const next = index + 1;
        setReadingIndex(next);
        void speakReadingSentence(next, token);
      } else {
        setReadingActive(false);
      }
    } catch {
      if (speechSession.isCurrent(token)) setReadingActive(false);
    }
  };

  const startReading = (index = readingIndex) => {
    if (!selectedVoice || !readingSentences.length || index < 0 || index >= readingSentences.length) return;
    if (index === 0 && readingIndex === 0 && !readingActive && !reserveUsage(text.trim())) return;
    const token = speechSession.begin();
    setReadingIndex(index);
    setReadingActive(true);
    setGenerationState('idle');
    void ttsProvider.stop().then(() => speakReadingSentence(index, token));
  };

  const repeatReading = () => {
    if (!readingSentences.length || !selectedVoice) return;
    const token = speechSession.begin();
    setReadingActive(true);
    void ttsProvider.stop().then(() => speakReadingSentence(readingIndex, token));
  };

  const selectReadingSentence = (index: number) => {
    if (index < 0 || index >= readingSentences.length) return;
    speechSession.cancel();
    setReadingIndex(index);
    setReadingActive(false);
    setGenerationState('idle');
    void ttsProvider.stop();
  };

  const stopReading = async () => {
    speechSession.cancel();
    setReadingActive(false);
    await ttsProvider.stop();
  };

  const moveReading = (index: number) => {
    if (index < 0 || index >= readingSentences.length) return;
    const token = speechSession.begin();
    setReadingIndex(index);
    setReadingActive(true);
    setGenerationState('idle');
    void ttsProvider.stop().then(() => speakReadingSentence(index, token));
  };

  const moveParagraph = (offset: number) => {
    const target = currentParagraph + offset;
    if (target < 0 || target >= paragraphStarts.length) return;
    moveReading(paragraphStarts[target]);
  };

  const stopSpeech = async () => {
    speechSession.cancel();
    setReadingActive(false);
    await ttsProvider.stop();
    setGenerationState('idle');
  };

  const previewVoice = async (voice: VoiceOption) => {
    await stopSpeech();
    const session = speechSession.begin();
    setGenerationState('speaking');
    try {
      const result = await ttsProvider.speak({
        text: `This is the ${voice.name} voice preview.`,
        voice: toTtsVoice(voice),
        settings: { rate, pitch },
      });
      if (speechSession.isCurrent(session) && !result.stopped) setGenerationState('idle');
    } catch {
      if (speechSession.isCurrent(session)) setGenerationState('error');
    }
  };

  const speakAndRemember = async (spokenText: string, session: number) => {
    if (!selectedVoice) throw new Error('no-device-voice');
    if (!reserveUsage(spokenText)) throw new Error('usage-limit');
    const result = await ttsProvider.speak({
      text: spokenText,
      voice: toTtsVoice(selectedVoice),
      settings: { rate, pitch },
    });
    if (result.stopped || !speechSession.isCurrent(session)) return;
    const item: SpeechHistoryItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      text: spokenText,
      voiceId: selectedVoice.id,
      voiceName: selectedVoice.name,
      createdAt: new Date().toISOString(),
      rate,
      pitch,
    };
    setHistory(await saveHistoryItem(item));
  };

  const pasteFromClipboard = async () => {
    try {
      const value = await Clipboard.getStringAsync();
      if (!value) return;
      await stopSpeech();
      setText(value.slice(0, 5000));
      setLimitMessage('');
      setGenerationState('idle');
    } catch {
      setLimitMessage('Could not read the clipboard.');
    }
  };

  const handleGenerate = async () => {
    if (!canGenerate) return;
    if (isSpeaking) {
      await stopSpeech();
      return;
    }
    const session = speechSession.begin();
    setGenerationState('speaking');
    setHasGenerated(true);
    try {
      await speakAndRemember(text.trim(), session);
      if (speechSession.isCurrent(session)) setGenerationState('idle');
    } catch (error) {
      if (speechSession.isCurrent(session)) setGenerationState('error');
      if (error instanceof Error && (error.message === 'usage-limit' || error.message === 'no-device-voice')) {
        setGenerationState('idle');
      }
    }
  };

  const applyPreset = (preset: VoicePreset) => {
    setRate(preset.rate);
    setPitch(preset.pitch);
    setGenerationState('idle');
  };

  const restoreHistory = (item: SpeechHistoryItem) => {
    setText(item.text);
    setSelectedVoiceId(item.voiceId);
    setRate(item.rate);
    setPitch(item.pitch);
    setGenerationState('idle');
  };

  const removeHistory = async (id: string) => {
    setHistory(await deleteHistoryItem(id));
    if (favorites.history.includes(id)) setFavorites(await setFavorite('history', id, false));
  };

  const removeAllHistory = async () => {
    await clearHistory();
    setHistory([]);
    setFavorites(await clearHistoryFavorites());
  };

  const toggleVoiceFavorite = async (id: string) =>
    setFavorites(await setFavorite('voices', id, !favorites.voices.includes(id)));

  const toggleHistoryFavorite = async (id: string) =>
    setFavorites(await setFavorite('history', id, !favorites.history.includes(id)));

  return {
    text, setText, voices, voicesLoading, voiceLoadError, reloadVoices, loadPersistedState,
    selectedVoiceId, setSelectedVoiceId, pickerVisible, setPickerVisible,
    generationState, setGenerationState, hasGenerated, rate, pitch, setRate, setPitch, readingRate, setReadingRate,
    history, favorites, limitMessage, readingIndex, readingActive, speechSession, selectedVoice,
    suggestedVoice, readingSentences, readingParagraphs, currentParagraph, canGenerate,
    wordCountLocal, estimatedMinutes, isSpeaking, startReading, repeatReading, stopReading,
    moveReading, moveParagraph, stopSpeech, previewVoice, pasteFromClipboard, handleGenerate, selectReadingSentence,
    applyPreset, restoreHistory, removeHistory, removeAllHistory, toggleVoiceFavorite,
    toggleHistoryFavorite, setLimitMessage, reserveUsage,
  };
}
