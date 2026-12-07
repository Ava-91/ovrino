import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Copy, Trash2 } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import type { SpeechHistoryItem } from '../services/history';
import { FavoriteButton } from './FavoriteButton';

type Props = {
  items: SpeechHistoryItem[];
  favoriteIds?: string[];
  onToggleFavorite?: (id: string) => void;
  onSelect: (item: SpeechHistoryItem) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
};

export function HistoryPanel({ items, favoriteIds = [], onToggleFavorite, onSelect, onDelete, onClear }: Props) {
  const [filter, setFilter] = useState<'recent' | 'favorites'>('recent');
  const visibleItems = useMemo(
    () => filter === 'favorites' ? items.filter((item) => favoriteIds.includes(item.id)) : items,
    [filter, favoriteIds, items],
  );

  const copyText = async (text: string) => {
    try {
      await Clipboard.setStringAsync(text);
    } catch {
      Alert.alert('Copy unavailable', 'Ovrino could not copy this text to the clipboard.');
    }
  };

  const confirmClear = () => {
    Alert.alert('Clear speech history?', 'This permanently removes saved speech entries from this device.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear history', style: 'destructive', onPress: onClear },
    ]);
  };

  if (!items.length) {
    return <View style={styles.empty}><Text style={styles.emptyTitle}>Nothing here yet.</Text><Text style={styles.emptyText}>Generated speech will appear here automatically.</Text></View>;
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>Speech history</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Clear speech history" onPress={confirmClear} style={styles.clearButton}>
          <Text style={styles.clear}>Clear</Text>
        </Pressable>
      </View>
      <View style={styles.filters}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: filter === 'recent' }} onPress={() => setFilter('recent')} style={[styles.filter, filter === 'recent' && styles.filterActive]}>
          <Text style={[styles.filterText, filter === 'recent' && styles.filterTextActive]}>Recent</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: filter === 'favorites' }} onPress={() => setFilter('favorites')} style={[styles.filter, filter === 'favorites' && styles.filterActive]}>
          <Text style={[styles.filterText, filter === 'favorites' && styles.filterTextActive]}>★ Favorites</Text>
        </Pressable>
      </View>
      {visibleItems.length === 0 && <Text style={styles.noResults}>No favorite speech entries yet.</Text>}
      {visibleItems.map((item) => (
        <View key={item.id} style={styles.row}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Restore speech text: ${item.text.slice(0, 80)}`} onPress={() => onSelect(item)} style={styles.item}>
            <Text numberOfLines={2} style={styles.text}>{item.text}</Text>
            <Text style={styles.meta}>{item.voiceName} · {new Date(item.createdAt).toLocaleDateString()}</Text>
          </Pressable>
          <FavoriteButton active={favoriteIds.includes(item.id)} label={`${item.voiceName} history entry`} onPress={() => onToggleFavorite?.(item.id)} />
          <Pressable accessibilityRole="button" accessibilityLabel="Copy history text" hitSlop={10} onPress={() => void copyText(item.text)} style={styles.iconButton}>
            <Copy size={17} color="#727B8C" strokeWidth={1.8} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Delete history item" hitSlop={10} onPress={() => onDelete(item.id)} style={styles.iconButton}>
            <Trash2 size={18} color="#727B8C" strokeWidth={1.8} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: 24 },
  filters: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  filter: { alignItems: 'center', borderColor: '#252A35', borderRadius: 10, borderWidth: 1, justifyContent: 'center', minHeight: 40, paddingHorizontal: 12 },
  filterActive: { backgroundColor: '#A9B3FF', borderColor: '#A9B3FF' },
  filterText: { color: '#858D9D', fontFamily: 'Vazirmatn_500Medium', fontSize: 11 },
  filterTextActive: { color: '#0B0D12' },
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  title: { color: '#F4F6FA', fontFamily: 'Vazirmatn_700Bold', fontSize: 15 },
  clearButton: { justifyContent: 'center', minHeight: 44, minWidth: 44 },
  clear: { color: '#A9B3FF', fontFamily: 'Vazirmatn_500Medium', fontSize: 12, textAlign: 'right' },
  row: { alignItems: 'center', backgroundColor: '#13161D', borderColor: '#252A35', borderRadius: 16, borderWidth: 1, flexDirection: 'row', marginBottom: 8, padding: 12 },
  item: { flex: 1, minHeight: 44, justifyContent: 'center', paddingRight: 6 },
  text: { color: '#DCE0E8', fontFamily: 'Vazirmatn_400Regular', fontSize: 13, lineHeight: 20 },
  meta: { color: '#626978', fontFamily: 'Vazirmatn_400Regular', fontSize: 10, marginTop: 5 },
  iconButton: { alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 44 },
  noResults: { color: '#727B8C', fontFamily: 'Vazirmatn_400Regular', fontSize: 12, paddingVertical: 16, textAlign: 'center' },
  empty: { backgroundColor: '#13161D', borderColor: '#252A35', borderRadius: 16, borderWidth: 1, marginBottom: 24, padding: 18 },
  emptyTitle: { color: '#DCE0E8', fontFamily: 'Vazirmatn_500Medium', fontSize: 14 },
  emptyText: { color: '#727B8C', fontFamily: 'Vazirmatn_400Regular', fontSize: 12, lineHeight: 19, marginTop: 5 },
});
