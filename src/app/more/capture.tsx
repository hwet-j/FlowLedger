import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, AppState, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, SectionTitle } from '../../components/ui';
import { capture, type AppInfo } from '../../lib/capture';
import { sortApps } from '../../lib/import/capture';
import { R, useTheme } from '../../theme';

/** 결제 알림 자동 입력: 알림 접근 켜기, 읽을 앱 고르기, 쌓인 알림 확인하러 가기 */
export default function CaptureScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [granted, setGranted] = useState(false);
  const [apps, setApps] = useState<AppInfo[]>([]);
  const [allowed, setAllowed] = useState<string[]>([]);
  const [count, setCount] = useState(0);
  const [query, setQuery] = useState('');

  const reload = useCallback(() => {
    if (!capture) return;
    setGranted(capture.isAccessGranted());
    setAllowed(capture.getAllowed());
    capture.getPending().then((l) => setCount(l.length)).catch(() => {});
  }, []);
  useFocusEffect(reload);
  useEffect(() => {
    // 시스템 설정에서 돌아오면 상태를 다시 읽는다
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') reload(); });
    capture?.listApps().then(setApps).catch(() => {});
    return () => sub.remove();
  }, [reload]);

  const selected = useMemo(() => new Set(allowed), [allowed]);
  const shown = useMemo(() => sortApps(apps, selected).filter((a) => a.label.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 40), [apps, selected, query]);

  const toggle = (pkg: string, on: boolean) => {
    const next = on ? [...allowed, pkg] : allowed.filter((p) => p !== pkg);
    capture?.setAllowed(next);
    setAllowed(next);
  };

  // 이미 기록한 내역이거나 읽지 못하는 알림은 저장할 게 없어서 계속 쌓여 있게 된다
  const clearAll = () => Alert.alert('쌓인 알림을 모두 비울까요?', '아직 저장하지 않은 내역도 사라져요. 이미 저장한 거래는 그대로예요.', [
    { text: '취소', style: 'cancel' },
    { text: '비우기', style: 'destructive', onPress: async () => {
      try { await capture?.remove((await capture.getPending()).map((c) => c.id)); }
      catch (e) { Alert.alert('비우지 못했어요', e instanceof Error ? e.message : String(e)); }
      reload();
    } },
  ]);

  if (!capture) return <View style={{ padding: 16 }}><Text style={{ color: t.sub }}>이 기기에서는 쓸 수 없어요 (안드로이드 전용).</Text></View>;

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled">
      <Card style={{ gap: 8 }}>
        <Text style={{ fontWeight: '800', color: t.text }}>{granted ? '알림 접근이 켜져 있어요' : '알림 접근이 꺼져 있어요'}</Text>
        <Text style={{ fontSize: 12.5, color: t.sub, lineHeight: 18 }}>
          고른 앱의 결제·입출금 알림만 이 기기에 잠깐 저장해요. 다른 알림은 바로 버리고, 어디로도 보내지 않아요. 저장은 직접 확인한 뒤에만 돼요.
          {!granted ? '\n스위치가 눌리지 않으면: 설정 > 애플리케이션 > FlowLedger > 오른쪽 위 ⋮ > 「제한된 설정 허용」을 먼저 눌러 주세요.' : ''}
        </Text>
        <Button title={granted ? '알림 접근 설정 열기' : '알림 접근 켜기'} kind={granted ? 'soft' : undefined} icon="notifications-outline"
          onPress={() => { try { capture?.openAccessSettings(); } catch { Alert.alert('설정을 열 수 없어요', '설정에서 「알림 접근」을 검색해 주세요.'); } }} />
      </Card>

      <SectionTitle title="확인할 알림" />
      <Card style={{ gap: 10 }}>
        <Text style={{ color: t.text }}>{count > 0 ? `${count}건이 쌓여 있어요` : '아직 없어요'}</Text>
        <Button title="확인하고 저장" icon="checkmark-done-outline" disabled={count === 0} onPress={() => router.push('/more/import?capture=1' as never)} />
        {count > 0 && <Button title="모두 비우기" kind="soft" icon="trash-outline" onPress={clearAll} />}
      </Card>

      <SectionTitle title="알림을 읽을 앱 (하나·국민·현대 앱을 켜 주세요)" />
      <Card style={{ gap: 12 }}>
        <TextInput value={query} onChangeText={setQuery} placeholder="앱 이름 검색" placeholderTextColor={t.faint} accessibilityLabel="앱 이름 검색"
          style={{ borderRadius: R.md, padding: 10, color: t.text, backgroundColor: t.input }} />
        {shown.map((a) => (
          <View key={a.pkg} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ flex: 1, color: t.text }}>{a.label}</Text>
            <Switch value={selected.has(a.pkg)} onValueChange={(v) => toggle(a.pkg, v)} accessibilityLabel={`${a.label} 알림 읽기`} />
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}
