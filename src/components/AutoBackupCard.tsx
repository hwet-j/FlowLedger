import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Text } from 'react-native';

import { folderName, KEEP, parseAuto, pickAutoFolder, stopAuto, type AutoResult, type AutoState, type AutoStore } from '../lib/autoBackup';
import { useTheme } from '../theme';
import { Button, Card } from './ui';

/** 백업 화면의 자동 백업 켜기·상태·끄기 */
export function AutoBackupCard({ store, save, note }: { store: AutoStore; save(): Promise<AutoResult>; note: string }) {
  const t = useTheme();
  const [s, setS] = useState<AutoState | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => store.get().then((v) => setS(parseAuto(v))).catch(() => {}), [store]);
  useEffect(() => { void load(); }, [load]);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { Alert.alert('실패했어요', e instanceof Error ? e.message : String(e)); } finally { await load(); setBusy(false); }
  };
  const saveNow = async () => {
    const r = await save();
    if (r === 'saved') Alert.alert('폴더에 저장했어요', '앞으로 앱을 여는 날 하루 한 번 저장해요.');
    else if (r === 'empty') Alert.alert('아직 저장할 내용이 없어요', '기록이 생기면 자동으로 시작해요.');
    else if (r === 'failed') Alert.alert('폴더에 저장하지 못했어요', '다른 폴더를 골라 주세요.');
  };
  const pick = () => run(async () => { if (await pickAutoFolder(store)) await saveNow(); });
  return (
    <Card style={{ gap: 10 }}>
      <Text style={{ fontWeight: '800', fontSize: 16, color: t.text }}>자동 백업 {s ? (s.err ? '· 실패' : '· 켜짐') : '· 꺼짐'}</Text>
      <Text style={{ color: t.sub, lineHeight: 19 }}>{`폴더를 한 번 골라 두면 앱을 여는 날 하루 한 번 저장해요. 바뀐 게 없으면 건너뛰고 최근 ${KEEP}개만 남겨요. ${note}`}</Text>
      {s ? (
        <>
          <Text style={{ color: s.err ? t.danger : t.text }}>{s.err ? '폴더에 저장하지 못했어요. 폴더를 지웠거나 옮겼다면 다시 골라 주세요.' : `${folderName(s.uri)} · ${s.at ? `마지막 ${new Date(s.at).toLocaleString('ko-KR')}` : '아직 저장 전'}`}</Text>
          <Button title="지금 저장" icon="save-outline" onPress={() => run(saveNow)} disabled={busy} />
          <Button title="폴더 바꾸기" kind="soft" icon="folder-outline" onPress={pick} disabled={busy} />
          <Button title="자동 백업 끄기" kind="soft" icon="close-outline" onPress={() => run(async () => { await stopAuto(store); })} disabled={busy} />
        </>
      ) : (
        <>
          <Text style={{ color: t.sub, fontSize: 12.5, lineHeight: 18 }}>안드로이드가 다운로드 폴더 자체는 못 고르게 막아요. 그 안이나 문서(Documents) 안에 새 폴더를 만들어 고르세요.</Text>
          <Button title="폴더 고르고 켜기" icon="folder-outline" onPress={pick} disabled={busy} />
        </>
      )}
    </Card>
  );
}
