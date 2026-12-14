import { StatusBar } from 'expo-status-bar';
import * as Clipboard from 'expo-clipboard';
import { useFonts } from '@expo-google-fonts/vazirmatn';
import { Vazirmatn_400Regular, Vazirmatn_500Medium, Vazirmatn_700Bold } from '@expo-google-fonts/vazirmatn';
import { YoungSerif_400Regular } from '@expo-google-fonts/young-serif';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ClipboardPaste, AlertCircle, ChevronRight, Play, Square, X, Zap } from 'lucide-react-native';
import { DeviceTtsProvider } from './services/device-tts';
import type { VoiceProfile } from './services/tts';
import { languageMatches, type VoiceOption } from './services/native-voices';
import { VOICE_PRESETS, type VoicePreset } from './data/voice-presets';
import { VoicePicker } from './components/VoicePicker';
import { AudioPlayerCard } from './components/AudioPlayerCard';
import { VoiceControls } from './components/VoiceControls';
import { HistoryPanel } from './components/HistoryPanel';
import { ReadingMode } from './components/ReadingMode';
import { detectTextLanguage, estimatedSpeechSeconds, normalizeSpeechText } from './services/text-utils';
import { clearHistory, deleteHistoryItem, readHistory, saveHistoryItem, type SpeechHistoryItem } from './services/history';
import { readFavorites, setFavorite, type FavoriteState } from './services/favorites';
import { readSpeechSettings, saveSpeechSettings } from './services/settings';
import { FavoriteButton } from './components/FavoriteButton';
import { validateSpeechText } from './services/usage-limits';
import { useSpeechSession } from './hooks/useSpeechSession';
import { useReadingText } from './hooks/useReadingText';
import { useDeviceVoices } from './hooks/useDeviceVoices';

const ttsProvider = new DeviceTtsProvider();
type GenerationState = 'idle' | 'speaking' | 'error';

export default function App() {
  const [fontsLoaded] = useFonts({ Vazirmatn_400Regular, Vazirmatn_500Medium, Vazirmatn_700Bold, YoungSerif_400Regular });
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
  const speechSession = useSpeechSession();
  const selectedVoice = useMemo(() => voices.find((voice) => voice.id === selectedVoiceId) ?? voices[0], [selectedVoiceId, voices]);
  useEffect(() => { if (voices.length && !voices.some((voice) => voice.id === selectedVoiceId)) setSelectedVoiceId(voices[0].id); }, [voices, selectedVoiceId]);
  const suggestedVoice = useMemo(() => { const language = detectTextLanguage(text); if (language !== 'fa' && language !== 'ar' && language !== 'en') return undefined; return voices.find((voice) => languageMatches(voice.nativeLanguage, language)); }, [text, voices]);
  const { sentences: readingSentences, paragraphs: readingParagraphs, paragraphStarts, getParagraphIndex } = useReadingText(text);
  const currentParagraph = getParagraphIndex(readingIndex);

  useEffect(() => {
    if (selectedVoice) void saveSpeechSettings({ voiceId: selectedVoice.id, rate, pitch });
  }, [selectedVoice, rate, pitch]);

  const loadVoices = async () => {
    try {
      const [savedHistory, savedFavorites, savedSettings] = await Promise.all([readHistory(), readFavorites(), readSpeechSettings()]);
      setHistory(savedHistory);
      setFavorites(savedFavorites);
      if (savedSettings.voiceId) setSelectedVoiceId(savedSettings.voiceId);
      if (typeof savedSettings.rate === 'number') setRate(savedSettings.rate);
      if (typeof savedSettings.pitch === 'number') setPitch(savedSettings.pitch);
    } catch {
      // Persisted data failures should not prevent device voices from loading.
    }
  };

  useEffect(() => {
    void loadVoices();
    return () => { speechSession.cancel(); void ttsProvider.stop(); };
  }, []);

  if (!fontsLoaded) return null;
  if (voicesLoading) return <SafeAreaView style={styles.safeArea}><StatusBar style="light" /><View style={styles.loadingState}><ActivityIndicator size="small" /><Text style={styles.loadingText}>Loading device voices…</Text></View></SafeAreaView>;
  if (voiceLoadError || voices.length === 0) return <SafeAreaView style={styles.safeArea}><StatusBar style="light" /><View style={styles.loadingState}><Text style={styles.emptyTitle}>{voiceLoadError ? 'Could not load device voices.' : 'No device voices are installed.'}</Text><Text style={styles.loadingText}>{voiceLoadError ? 'Check the device TTS service and try again.' : 'Install or enable a system text-to-speech voice, then retry.'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Retry loading device voices" onPress={() => { void loadVoices(); void reloadVoices(); }} style={styles.retryButton}><Text style={styles.retryText}>Retry</Text></Pressable></View></SafeAreaView>;
  const canGenerate = Boolean(text.trim() && selectedVoice);
  const wordCountLocal = (value: string) => value.trim() ? normalizeSpeechText(value).split(/\s+/).filter(Boolean).length : 0;
  const estimatedMinutes = estimatedSpeechSeconds(text, rate);
  const isSpeaking = generationState === 'speaking';
  const toTtsVoice = (voice: VoiceOption): VoiceProfile => ({ id: voice.id, name: voice.name, accent: voice.accent, language: voice.nativeLanguage, nativeVoiceId: voice.nativeVoiceId });
  const speakReadingSentence = async (index: number, token: number) => {
    if (!selectedVoice || !speechSession.isCurrent(token)) return;
    try {
      await ttsProvider.speak({ text: readingSentences[index], voice: toTtsVoice(selectedVoice), settings: { rate: readingRate, pitch } });
      if (speechSession.isCurrent(token) && index < readingSentences.length - 1) {
        const next = index + 1;
        setReadingIndex(next);
        void speakReadingSentence(next, token);
      } else if (speechSession.isCurrent(token) && index >= readingSentences.length - 1) {
        setReadingActive(false);
      }
    } catch {
      if (speechSession.isCurrent(token)) setReadingActive(false);
    }
  };
  const startReading = (index = readingIndex) => {
    if (!selectedVoice || !readingSentences.length) return;
    if (index === 0 && readingIndex === 0 && !readingActive && !reserveUsage(text.trim())) return;
    const token = speechSession.begin();
    setReadingIndex(index);
    setReadingActive(true);
    void ttsProvider.stop().then(() => speakReadingSentence(index, token));
  };
  const repeatReading = () => { if (!readingSentences.length || !selectedVoice) return; const token = speechSession.begin(); setReadingActive(true); void ttsProvider.stop().then(() => speakReadingSentence(readingIndex, token)); };
  const stopReading = async () => {
    speechSession.cancel();
    setReadingActive(false);
    await ttsProvider.stop();
  };
  const moveParagraph = (offset: number) => {
    const target = currentParagraph + offset;
    if (target < 0 || target >= paragraphStarts.length) return;
    moveReading(paragraphStarts[target]);
  };
  const moveReading = (index: number) => {
    if (index < 0 || index >= readingSentences.length) return;
    const token = speechSession.begin();
    setReadingIndex(index);
    setReadingActive(true);
    void ttsProvider.stop().then(() => speakReadingSentence(index, token));
  };
  const stopSpeech = async () => { speechSession.cancel(); setReadingActive(false); setGenerationState('idle'); await ttsProvider.stop(); };
  const selectVoice = (voiceId: string) => { speechSession.cancel(); setReadingActive(false); setGenerationState('idle'); setSelectedVoiceId(voiceId); void ttsProvider.stop(); };
  const previewVoice = async (voice: VoiceOption) => { await stopSpeech(); const session = speechSession.begin(); setGenerationState('speaking'); try { const result = await ttsProvider.speak({ text: `This is the ${voice.name} voice preview.`, voice: toTtsVoice(voice), settings: { rate, pitch } }); if (speechSession.isCurrent(session) && !result.stopped) setGenerationState('idle'); } catch { if (speechSession.isCurrent(session)) setGenerationState('error'); } };
  const reserveUsage = (spokenText: string) => { const textDecision = validateSpeechText(spokenText); if (!textDecision.allowed) { setLimitMessage(textDecision.reason === 'text-too-long' ? 'That text is too long for one speech request.' : 'Enter some text before generating speech.'); return false; } setLimitMessage(''); return true; };
  const speakAndRemember = async (spokenText: string, session: number) => { if (!selectedVoice) throw new Error('no-device-voice'); if (!reserveUsage(spokenText)) throw new Error('usage-limit'); const result = await ttsProvider.speak({ text: spokenText, voice: toTtsVoice(selectedVoice), settings: { rate, pitch } }); if (result.stopped || !speechSession.isCurrent(session)) return; const item: SpeechHistoryItem = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, text: spokenText, voiceId: selectedVoice.id, voiceName: selectedVoice.name, createdAt: new Date().toISOString(), rate, pitch }; setHistory(await saveHistoryItem(item)); };
  const pasteFromClipboard = async () => {
    try {
      const value = await Clipboard.getStringAsync();
      if (!value) return;
      setText(value.slice(0, 5000));
      setLimitMessage('');
      setGenerationState('idle');
    } catch {
      setLimitMessage('Could not read the clipboard.');
    }
  };

  const handleGenerate = async () => { if (!canGenerate) return; if (isSpeaking) { await stopSpeech(); return; } const session = speechSession.begin(); setGenerationState('speaking'); setHasGenerated(true); try { await speakAndRemember(text.trim(), session); if (speechSession.isCurrent(session)) setGenerationState('idle'); } catch (error) { if (speechSession.isCurrent(session)) setGenerationState('error'); if (error instanceof Error && (error.message === 'usage-limit' || error.message === 'no-device-voice')) setGenerationState('idle'); } };
  const applyPreset = (preset: VoicePreset) => { setRate(preset.rate); setPitch(preset.pitch); setGenerationState('idle'); };
  const restoreHistory = (item: SpeechHistoryItem) => { selectVoice(item.voiceId); setText(item.text); setRate(item.rate); setPitch(item.pitch); };
  const removeHistory = async (id: string) => { setHistory(await deleteHistoryItem(id)); if (favorites.history.includes(id)) setFavorites(await setFavorite('history', id, false)); };
  const removeAllHistory = async () => { await clearHistory(); setHistory([]); setFavorites({ ...favorites, history: [] }); };
  const toggleVoiceFavorite = async (id: string) => setFavorites(await setFavorite('voices', id, !favorites.voices.includes(id)));
  const toggleHistoryFavorite = async (id: string) => setFavorites(await setFavorite('history', id, !favorites.history.includes(id)));

  return <SafeAreaView style={styles.safeArea}><StatusBar style="light" /><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardView}><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    <View style={styles.header}><Text style={styles.logo}>OVRINO</Text><View style={[styles.statusDot, isSpeaking && styles.statusDotActive]} /></View><View style={styles.hero}><Text style={styles.title}>Give your words a voice.</Text><Text style={styles.subtitle}>Paste anything. Choose a voice. Listen.</Text></View>
    {hasGenerated && canGenerate && <AudioPlayerCard text={text} voiceName={selectedVoice.name} playing={isSpeaking} onPlay={handleGenerate} onStop={stopSpeech} />}
    <View style={styles.section}><View style={styles.sectionHeader}><Text style={styles.label}>TEXT</Text><Text style={styles.characterCount}>{text.length}/5,000 · {wordCountLocal(text)} words</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Paste from clipboard" onPress={() => void pasteFromClipboard()} style={styles.pasteButton}><ClipboardPaste size={15} color="#A9B3FF" /><Text style={styles.pasteText}>Paste from Clipboard</Text></Pressable><Text style={styles.estimate}>{estimatedMinutes ? `Estimated reading time: ~${Math.floor(estimatedMinutes / 60)}:${String(estimatedMinutes % 60).padStart(2, '0')} at ${rate}×` : 'Estimated reading time: —'}</Text><TextInput accessibilityLabel="Text to read aloud" accessibilityHint="Enter or paste up to 5,000 characters for device text to speech." multiline maxLength={5000} onChangeText={(value) => { setText(value); setLimitMessage(''); if (generationState === 'error') setGenerationState('idle'); }} placeholder="Write or paste something..." placeholderTextColor="#626978" style={styles.textInput} textAlignVertical="top" value={text} /></View>
    <View style={styles.section}><View style={styles.sectionHeader}><Text style={styles.label}>VOICE</Text><Text style={styles.characterCount}>{selectedVoice.accent}</Text></View><View style={styles.voiceRow}><Pressable accessibilityRole="button" accessibilityLabel={`Selected voice: ${selectedVoice.name}. Tap to browse voices.`} onPress={() => setPickerVisible(true)} style={({ pressed }) => [styles.voiceCard, pressed && styles.voiceCardPressed]}><View style={styles.voiceIcon}><Text style={styles.voiceIconText}>{selectedVoice.name.charAt(0)}</Text></View><View style={styles.voiceInfo}><Text style={styles.voiceName}>{selectedVoice.name}</Text><Text style={styles.voiceMeta}>{selectedVoice.nativeLanguage} · {selectedVoice.requiresNetwork ? 'Network voice' : 'Offline voice'} · Tap to change</Text>{suggestedVoice && suggestedVoice.id !== selectedVoice.id && <Pressable onPress={() => selectVoice(suggestedVoice.id)}><Text style={styles.suggestion}>Suggested for {detectTextLanguage(text)}: {suggestedVoice.name} · Use</Text></Pressable>}</View><ChevronRight size={22} color="#727B8C" strokeWidth={1.7} /></Pressable><FavoriteButton active={favorites.voices.includes(selectedVoice.id)} label={`${selectedVoice.name} voice`} onPress={() => toggleVoiceFavorite(selectedVoice.id)} /></View></View>
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canGenerate, busy: readingActive }} accessibilityLabel="Quick Read" disabled={!canGenerate} onPress={() => startReading(0)} style={({ pressed }) => [styles.quickReadButton, !canGenerate && styles.generateButtonDisabled, pressed && canGenerate && styles.generateButtonPressed]}><Zap size={15} color="#0B0D12" fill="#0B0D12" /><Text style={styles.generateText}>Quick Read</Text></Pressable>
        <ReadingMode sentences={readingSentences} currentIndex={readingIndex} active={readingActive} paragraphIndex={currentParagraph} paragraphCount={readingParagraphs.length} readingRate={readingRate} onReadingRateChange={setReadingRate} onStart={() => startReading()} onStop={stopReading} onPrevious={() => moveReading(readingIndex - 1)} onNext={() => moveReading(readingIndex + 1)} onPreviousParagraph={() => moveParagraph(-1)} onNextParagraph={() => moveParagraph(1)} onRepeat={() => repeatReading()} onSelectSentence={(index) => { speechSession.cancel(); setReadingIndex(index); setReadingActive(false); void ttsProvider.stop(); }} />
    <VoiceControls rate={rate} pitch={pitch} presets={VOICE_PRESETS} onRateChange={setRate} onPitchChange={setPitch} onPreset={applyPreset} />
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canGenerate, busy: isSpeaking }} accessibilityLabel={isSpeaking ? 'Stop speaking' : 'Generate voice'} disabled={!canGenerate} onPress={handleGenerate} style={({ pressed }) => [styles.generateButton, !canGenerate && styles.generateButtonDisabled, pressed && canGenerate && styles.generateButtonPressed]}>{isSpeaking ? <><Square size={13} color="#0B0D12" fill="#0B0D12" strokeWidth={2} /><Text style={styles.generateText}>Stop Speaking</Text></> : <>{generationState === 'error' ? <AlertCircle size={16} color="#0B0D12" strokeWidth={2.2} /> : <Play size={15} color="#0B0D12" fill="#0B0D12" strokeWidth={1.8} />}<Text style={styles.generateText}>{generationState === 'error' ? 'Try Again' : 'Generate Voice'}</Text></>}</Pressable>
    {limitMessage && <Text accessibilityRole="alert" style={styles.limitMessage}>{limitMessage}</Text>}{isSpeaking && <View style={styles.statusMessage}><ActivityIndicator size="small" /><Text style={styles.statusText}>Speaking with {selectedVoice.name}</Text></View>}{generationState === 'error' && !limitMessage && <Text accessibilityRole="alert" style={styles.errorMessage}>Ovrino couldn't start speech. Check the selected device voice and try again.</Text>}
    <HistoryPanel items={history} favoriteIds={favorites.history} onToggleFavorite={toggleHistoryFavorite} onSelect={restoreHistory} onDelete={removeHistory} onClear={removeAllHistory} /><Text style={styles.footer}>Your words, your voice.</Text>
  </ScrollView></KeyboardAvoidingView><ModalShim visible={pickerVisible} onClose={() => setPickerVisible(false)}><VoicePicker voices={voices} selectedVoiceId={selectedVoiceId} favoriteVoiceIds={favorites.voices} onToggleFavorite={toggleVoiceFavorite} onPreview={previewVoice} onSelect={(voice) => { selectVoice(voice.id); setPickerVisible(false); }} /></ModalShim></SafeAreaView>;
}
function ModalShim({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) { return <View style={visible ? styles.modalOverlay : styles.hidden}><SafeAreaView style={styles.modalSafeArea}><View style={styles.modalHeader}><Text style={styles.modalTitle}>Choose a voice</Text><Pressable accessibilityRole="button" accessibilityLabel="Close voice picker" onPress={onClose} style={styles.closeButton}><X size={20} color="#F4F6FA" strokeWidth={2} /></Pressable></View>{children}</SafeAreaView></View>; }
const styles = StyleSheet.create({ loadingState: { alignItems: 'center', flex: 1, justifyContent: 'center', paddingHorizontal: 24 }, loadingText: { color: '#727B8C', fontFamily: 'Vazirmatn_400Regular', fontSize: 13, marginTop: 10, textAlign: 'center' }, emptyTitle: { color: '#F4F6FA', fontFamily: 'Vazirmatn_700Bold', fontSize: 17, textAlign: 'center' }, retryButton: { alignItems: 'center', backgroundColor: '#A9B3FF', borderRadius: 14, marginTop: 18, minWidth: 92, paddingHorizontal: 18, paddingVertical: 11 }, retryText: { color: '#0B0D12', fontFamily: 'Vazirmatn_700Bold', fontSize: 13 }, pasteButton: { alignItems: 'center', alignSelf: 'flex-start', flexDirection: 'row', gap: 7, marginBottom: 8, minHeight: 44 }, pasteText: { color: '#A9B3FF', fontFamily: 'Vazirmatn_500Medium', fontSize: 11 }, suggestion: { color: '#A9B3FF', fontFamily: 'Vazirmatn_500Medium', fontSize: 11, marginTop: 7 }, quickReadButton: { alignItems: 'center', backgroundColor: '#D8DCF9', borderRadius: 17, flexDirection: 'row', gap: 9, height: 50, justifyContent: 'center', marginBottom: 18 }, safeArea: { flex: 1, backgroundColor: '#0B0D12' }, keyboardView: { flex: 1 }, content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 22, paddingBottom: 32 }, header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 42 }, logo: { color: '#F4F6FA', fontFamily: 'YoungSerif_400Regular', fontSize: 22, letterSpacing: 2 }, statusDot: { backgroundColor: '#4A5260', borderRadius: 5, height: 10, width: 10 }, statusDotActive: { backgroundColor: '#A9B3FF' }, hero: { marginBottom: 32 }, title: { color: '#F4F6FA', fontFamily: 'YoungSerif_400Regular', fontSize: 32, lineHeight: 40, maxWidth: 330 }, subtitle: { color: '#858D9D', fontFamily: 'Vazirmatn_400Regular', fontSize: 14, lineHeight: 22, marginTop: 10 }, section: { marginBottom: 24 }, sectionHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }, label: { color: '#858D9D', fontFamily: 'Vazirmatn_700Bold', fontSize: 11, letterSpacing: 1.6 }, characterCount: { color: '#555D6B', fontFamily: 'Vazirmatn_400Regular', fontSize: 11 }, estimate: { color: '#626978', fontFamily: 'Vazirmatn_400Regular', fontSize: 10, marginBottom: 8 }, textInput: { backgroundColor: '#13161D', borderColor: '#252A35', borderRadius: 18, borderWidth: 1, color: '#F4F6FA', fontFamily: 'Vazirmatn_400Regular', fontSize: 16, lineHeight: 27, minHeight: 170, padding: 17 }, voiceRow: { alignItems: 'center', flexDirection: 'row' }, voiceCard: { alignItems: 'center', backgroundColor: '#13161D', borderColor: '#252A35', borderRadius: 18, borderWidth: 1, flex: 1, flexDirection: 'row', minHeight: 76, paddingHorizontal: 14 }, voiceCardPressed: { opacity: 0.8 }, voiceIcon: { alignItems: 'center', backgroundColor: '#202532', borderRadius: 14, height: 48, justifyContent: 'center', width: 48 }, voiceIconText: { color: '#A9B3FF', fontFamily: 'YoungSerif_400Regular', fontSize: 20 }, voiceInfo: { flex: 1, marginLeft: 14 }, voiceName: { color: '#F4F6FA', fontFamily: 'Vazirmatn_500Medium', fontSize: 16 }, voiceMeta: { color: '#727B8C', fontFamily: 'Vazirmatn_400Regular', fontSize: 12, marginTop: 4 }, generateButton: { alignItems: 'center', backgroundColor: '#A9B3FF', borderRadius: 17, flexDirection: 'row', gap: 9, height: 58, justifyContent: 'center', marginTop: 4 }, generateButtonDisabled: { backgroundColor: '#252A35' }, generateButtonPressed: { opacity: 0.82 }, generateText: { color: '#0B0D12', fontFamily: 'Vazirmatn_700Bold', fontSize: 15 }, statusMessage: { alignItems: 'center', flexDirection: 'row', justifyContent: 'center', marginTop: 14 }, statusText: { color: '#727B8C', fontFamily: 'Vazirmatn_400Regular', fontSize: 12, marginLeft: 8 }, limitMessage: { color: '#B9A0A8', fontFamily: 'Vazirmatn_400Regular', fontSize: 12, lineHeight: 19, marginTop: 12, textAlign: 'center' }, errorMessage: { color: '#B9A0A8', fontFamily: 'Vazirmatn_400Regular', fontSize: 12, lineHeight: 19, marginTop: 12, textAlign: 'center' }, footer: { color: '#454C59', fontFamily: 'Vazirmatn_400Regular', fontSize: 11, marginTop: 'auto', paddingTop: 30, textAlign: 'center' }, modalOverlay: { backgroundColor: '#0B0D12', bottom: 0, left: 0, position: 'absolute', right: 0, top: 0, zIndex: 10 }, hidden: { display: 'none' }, modalSafeArea: { backgroundColor: '#0B0D12', flex: 1, paddingHorizontal: 20, paddingTop: 16 }, modalHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 }, modalTitle: { color: '#F4F6FA', fontFamily: 'YoungSerif_400Regular', fontSize: 24 }, closeButton: { alignItems: 'center', backgroundColor: '#181C24', borderRadius: 20, height: 40, justifyContent: 'center', width: 40 } });
