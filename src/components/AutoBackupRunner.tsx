import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, Text } from 'react-native';

import { parseAuto, type AutoStore } from '../lib/autoBackup';
import { useTheme } from '../theme';

/** 앱을 켤 때와 다시 앞으로 올 때, 화면이 뜬 뒤 여유를 두고 자동 백업을 살핀다. 실패해도 앱을 막지 않는다 */
export function AutoBackupRunner({ ready, run }: { ready: boolean; run(): Promise<unknown> }) {
  useEffect(() => {
    if (!ready) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const soon = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => { run().catch(() => {}); }, 4000); };
    soon();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') soon(); });
    return () => { if (timer) clearTimeout(timer); sub.remove(); };
  }, [ready, run]);
  return null;
}

/** 자동 백업이 폴더에 저장하지 못했을 때만 홈에 보이는 안내 */
export function AutoBackupWarning({ store, onPress }: { store: AutoStore; onPress(): void }) {
  const t = useTheme();
  const [err, setErr] = useState(false);
  useFocusEffect(useCallback(() => { store.get().then((v) => setErr(!!parseAuto(v)?.err)).catch(() => {}); }, [store]));
  if (!err) return null;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ backgroundColor: t.card, borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1.5, borderColor: t.danger }}>
      <Text style={{ color: t.danger, fontWeight: '700' }}>자동 백업을 폴더에 저장하지 못했어요 · 눌러서 확인</Text>
    </Pressable>
  );
}
