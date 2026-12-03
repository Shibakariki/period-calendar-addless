import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getAllCyclesInDb } from '../db/cycles';
import { getProfile, setProfileAvatar, setProfileName } from '../db/profile';
import type { Cycle } from '../db/types';
import { computeStats } from '../logic/stats';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fmtDate(iso: string) {
  const [y, m] = iso.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

function initials(name: string | null) {
  if (!name) return '?';
  return name.trim().split(/\s+/).slice(0, 2).map(w => w[0].toUpperCase()).join('');
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatCard({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[cardStyles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.backgroundSelected }]}>
      {children}
    </View>
  );
}
const cardStyles = StyleSheet.create({
  card: { borderRadius: 12, padding: 16, gap: 10, borderWidth: 0.5 },
});

function SectionTitle({ label }: { label: string }) {
  return (
    <ThemedText type="smallBold" themeColor="textSecondary" style={{ textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 6, marginBottom: -4 }}>
      {label}
    </ThemedText>
  );
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={rowStyles.row}>
      <ThemedText type="small" themeColor="textSecondary" style={rowStyles.label}>{label}</ThemedText>
      <ThemedText type="smallBold">{value}</ThemedText>
    </View>
  );
}
const rowStyles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { flex: 1 },
});

function BarRow({ label, count, pct, color }: { label: string; count: number; pct: number; color: string }) {
  const theme = useTheme();
  return (
    <View style={barStyles.wrap}>
      <View style={barStyles.labelRow}>
        <ThemedText type="small">{label}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{count}×  ({pct}%)</ThemedText>
      </View>
      <View style={[barStyles.track, { backgroundColor: theme.backgroundSelected }]}>
        <View style={[barStyles.fill, { width: `${Math.max(pct, 4)}%` as any, backgroundColor: color }]} />
      </View>
    </View>
  );
}
const barStyles = StyleSheet.create({
  wrap: { gap: 4 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
});

function FlowDots({ value, max = 5, activeColor }: { value: number; max?: number; activeColor: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {Array.from({ length: max }, (_, i) => (
        <SymbolView
          key={i}
          name={{ ios: i < Math.round(value) ? 'drop.fill' : 'drop', android: 'water_drop', web: 'water_drop' }}
          size={16}
          tintColor={i < Math.round(value) ? activeColor : '#c8c8d0'}
        />
      ))}
    </View>
  );
}

// ─── Main screen ─────────────────────────────────────────────────────────────

export default function AccountScreen() {
  const theme = useTheme();

  const [name, setName] = useState<string | null>(null);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const nameInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const load = useCallback(async () => {
    const [profile, rows] = await Promise.all([getProfile(), getAllCyclesInDb()]);
    setName(profile.name);
    // Reload avatar with cache-busting so expo-image picks up an updated file
    setAvatarUri(profile.avatarUri ? `${profile.avatarUri}?t=${Date.now()}` : null);
    setCycles(rows);
  }, []);

  useFocusEffect(useCallback(() => {
    load().catch(console.error);
  }, [load]));

  const stats = useMemo(() => computeStats(cycles), [cycles]);

  // ── Name editing ──────────────────────────────────────────────────────────

  const startEditName = () => {
    setNameInput(name ?? '');
    setEditingName(true);
    setTimeout(() => nameInputRef.current?.focus(), 50);
  };

  const commitName = async () => {
    const trimmed = nameInput.trim() || null;
    setName(trimmed);
    setEditingName(false);
    await setProfileName(trimmed).catch(console.error);
  };

  // ── Avatar picking ────────────────────────────────────────────────────────

  const pickAvatar = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Allow access to your photo library to set a profile picture.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (result.canceled) return;

    // Copy to document directory for persistence across app restarts
    const dest = new File(Paths.document, 'profile_avatar.jpg');
    await new File(result.assets[0].uri).copy(dest, { overwrite: true });
    setAvatarUri(`${dest.uri}?t=${Date.now()}`);
    await setProfileAvatar(dest.uri).catch(console.error);
  };

  // ─────────────────────────────────────────────────────────────────────────

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safe}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scroll}
        >

          {/* ── Profile card ─────────────────────────────────── */}
          <StatCard>
            <View style={styles.profileRow}>
              <Pressable onPress={pickAvatar} style={styles.avatarWrap}>
                {avatarUri ? (
                  <Image
                    source={{ uri: avatarUri }}
                    style={styles.avatar}
                    contentFit="cover"
                    cachePolicy="none"
                  />
                ) : (
                  <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: theme.dateRegistered }]}>
                    <ThemedText style={styles.avatarInitials}>{initials(name)}</ThemedText>
                  </View>
                )}
                <View style={[styles.avatarBadge, { backgroundColor: theme.backgroundElement, borderColor: theme.backgroundSelected }]}>
                  <SymbolView
                    name={{ ios: 'camera.fill', android: 'photo_camera', web: 'photo_camera' }}
                    size={11}
                    tintColor={theme.text}
                  />
                </View>
              </Pressable>

              <View style={styles.nameWrap}>
                {editingName ? (
                  <TextInput
                    ref={nameInputRef}
                    value={nameInput}
                    onChangeText={setNameInput}
                    onBlur={commitName}
                    onSubmitEditing={commitName}
                    placeholder="Your name"
                    placeholderTextColor={theme.textSecondary}
                    style={[styles.nameInput, { color: theme.text, borderColor: theme.backgroundSelected, backgroundColor: theme.backgroundElement }]}
                    returnKeyType="done"
                    maxLength={40}
                  />
                ) : (
                  <Pressable onPress={startEditName} style={styles.namePress}>
                    <ThemedText style={[styles.nameTxt, { color: name ? theme.text : theme.textSecondary }]}>
                      {name ?? 'Add your name'}
                    </ThemedText>
                    <SymbolView
                      name={{ ios: 'pencil', android: 'edit', web: 'edit' }}
                      size={14}
                      tintColor={theme.textSecondary}
                    />
                  </Pressable>
                )}
                <ThemedText type="small" themeColor="textSecondary">
                  Tap name to edit · tap photo to change
                </ThemedText>
              </View>
            </View>
          </StatCard>

          {stats.total === 0 ? (
            <StatCard>
              <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
                No cycles recorded yet.{'\n'}Add your first cycle to see statistics.
              </ThemedText>
            </StatCard>
          ) : (
            <>
              {/* ── Overview ─────────────────────────────────── */}
              <SectionTitle label="Overview" />
              <StatCard>
                <View style={styles.grid2}>
                  <View style={styles.gridCell}>
                    <ThemedText style={[styles.bigNum, { color: theme.dateRegistered }]}>{stats.total}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">Cycles tracked</ThemedText>
                  </View>
                  <View style={[styles.gridDivider, { backgroundColor: theme.backgroundSelected }]} />
                  <View style={styles.gridCell}>
                    <ThemedText style={[styles.bigNum, { color: theme.dateRegistered }]}>
                      {stats.trackingSince ? fmtDate(stats.trackingSince) : '—'}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">Tracking since</ThemedText>
                  </View>
                </View>
              </StatCard>

              {/* ── Cycle lengths ────────────────────────────── */}
              {stats.avgCycleLength !== null && (
                <>
                  <SectionTitle label="Cycle length" />
                  <StatCard>
                    <View style={styles.grid3}>
                      {([
                        { label: 'Shortest', value: stats.shortestCycle },
                        { label: 'Average',  value: stats.avgCycleLength },
                        { label: 'Longest',  value: stats.longestCycle },
                      ] as { label: string; value: number | null }[]).map(({ label, value }, i, arr) => (
                        <View key={label} style={[styles.gridCell, i < arr.length - 1 && { borderRightWidth: 0.5, borderRightColor: theme.backgroundSelected }]}>
                          <ThemedText style={[styles.bigNum, { color: theme.datePredicted }]}>
                            {value ?? '—'}
                          </ThemedText>
                          <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText>
                          {value !== null && <ThemedText type="small" themeColor="textSecondary">days</ThemedText>}
                        </View>
                      ))}
                    </View>
                    <View style={[styles.divider, { backgroundColor: theme.backgroundSelected }]} />
                    {stats.avgPeriodLength !== null && (
                      <StatRow label="Avg period duration" value={`${stats.avgPeriodLength} days`} />
                    )}
                    {stats.regularityPct !== null && (
                      <StatRow label="Regularity" value={`${stats.regularityPct}%`} />
                    )}
                  </StatCard>
                </>
              )}

              {/* ── Flow ─────────────────────────────────────── */}
              {stats.avgFlow !== null && (
                <>
                  <SectionTitle label="Flow" />
                  <StatCard>
                    <View style={rowStyles.row}>
                      <ThemedText type="small" themeColor="textSecondary">Average intensity</ThemedText>
                      <FlowDots value={stats.avgFlow} activeColor={theme.dateRegistered} />
                    </View>
                    <StatRow label="Score" value={`${stats.avgFlow.toFixed(1)} / 5`} />
                  </StatCard>
                </>
              )}

              {/* ── Pain types ───────────────────────────────── */}
              {stats.painFrequency.length > 0 && (
                <>
                  <SectionTitle label="Symptoms" />
                  <StatCard>
                    {stats.painFrequency.map(({ id, label, count, pct }) => (
                      <BarRow key={id} label={label} count={count} pct={pct} color={theme.datePredicted} />
                    ))}
                  </StatCard>
                </>
              )}
            </>
          )}

        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, flexDirection: 'row', justifyContent: 'center' },
  safe: { flex: 1, maxWidth: MaxContentWidth, width: '100%' },
  scroll: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.three,
    gap: 10,
  },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatarWrap: { position: 'relative' },
  avatar: { width: 72, height: 72, borderRadius: 36 },
  avatarFallback: { justifyContent: 'center', alignItems: 'center' },
  avatarInitials: { fontSize: 26, fontWeight: '700', color: '#fff' },
  avatarBadge: {
    position: 'absolute', bottom: 0, right: 0,
    width: 22, height: 22, borderRadius: 11,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1.5,
  },
  nameWrap: { flex: 1, gap: 4 },
  namePress: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nameTxt: { fontSize: 18, fontWeight: '600' },
  nameInput: {
    fontSize: 18, fontWeight: '600',
    borderWidth: 1, borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 6,
  },
  grid2: { flexDirection: 'row', alignItems: 'center' },
  grid3: { flexDirection: 'row' },
  gridCell: { flex: 1, alignItems: 'center', gap: 2 },
  gridDivider: { width: 1, height: '100%', marginHorizontal: 4 },
  bigNum: { fontSize: 22, fontWeight: '700' },
  divider: { height: 1 },
});
