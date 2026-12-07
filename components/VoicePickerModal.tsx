import { Modal, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import type { VoiceOption } from '../services/native-voices';
import { VoicePicker } from './VoicePicker';

type Props = {
  visible: boolean;
  onClose: () => void;
  voices: VoiceOption[];
  selectedVoiceId: string;
  favoriteVoiceIds: string[];
  onToggleFavorite: (id: string) => void | Promise<unknown>;
  onPreview: (voice: VoiceOption) => void | Promise<void>;
  onSelect: (voice: VoiceOption) => void;
};

export function VoicePickerModal({
  visible, onClose, voices, selectedVoiceId, favoriteVoiceIds,
  onToggleFavorite, onPreview, onSelect,
}: Props) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container} accessibilityViewIsModal>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>Choose a voice</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close voice picker"
            accessibilityHint="Returns to the text editor"
            hitSlop={8}
            onPress={onClose}
            style={styles.closeButton}
          >
            <X size={20} color="#F4F6FA" strokeWidth={2} />
          </Pressable>
        </View>
        <VoicePicker
          voices={voices}
          selectedVoiceId={selectedVoiceId}
          favoriteVoiceIds={favoriteVoiceIds}
          onToggleFavorite={onToggleFavorite}
          onPreview={onPreview}
          onSelect={onSelect}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: '#0B0D12', flex: 1, paddingHorizontal: 20, paddingTop: 16 },
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  title: { color: '#F4F6FA', fontFamily: 'YoungSerif_400Regular', fontSize: 24 },
  closeButton: { alignItems: 'center', backgroundColor: '#181C24', borderRadius: 22, height: 44, justifyContent: 'center', width: 44 },
});
