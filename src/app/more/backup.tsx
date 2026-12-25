import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getDb } from '../../db';
import { loadExtras } from '../../db/insightsRepo';
import { kvSet, restoreAll, wipeAll } from '../../db/repo';
import { Button, Card, SectionTitle } from '../../components/ui';
import { makeBackup, parseBackup } from '../../lib/backup';
import { itemsToCsv, toCsv } from '../../lib/csv';
import { ymd } from '../../lib/dates';
import { collectReceipts, pruneReceiptFiles, receiptSizes, writeReceipts } from '../../lib/receiptFiles';
import { estimateBackupBytes, fmtMB, relinkReceipts } from '../../lib/receipts';
import { useLedger } from '../../store';
import { useTheme } from '../../theme';

async function shareText(name: string, text: string, mime: string) {
  const f = new File(Paths.cache, name);
  f.create({ overwrite: true });
  f.write(text);
  if (!(await Sharing.isAvailableAsync())) throw new Error('이 기기에서는 공유할 수 없어요');
  await Sharing.shareAsync(f.uri, { mimeType: mime, dialogTitle: name });
}

export default function BackupScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { accounts, categories, txs, budgets, recurring, rules, templates, goals, items, mutate } = useLedger();
  const [busy, setBusy] = useState(false);
  const [withPhotos, setWithPhotos] = useState(true);
  const [progress, setProgress] = useState('');
  const photo = useMemo(() => { const sizes = receiptSizes(txs); return { count: sizes.length, bytes: estimateBackupBytes(sizes) }; }, [txs]);
  const [corrupt, setCorrupt] = useState<{ name: string; bytes: number }[]>([]);
  useEffect(() => {
    getDb().then((db) => db.listCorrupt()).then(setCorrupt).catch(() => {});
  }, []);
  const today = ymd(new Date());
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { Alert.alert('실패했어요', e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };

  const exportJson = () => run(async () => {
    const extras = await loadExtras(await getDb());
    let receipts: Record<string, string> | undefined;
    let skipped = 0;
    if (withPhotos && photo.count > 0) {
      const r = await collectReceipts(txs, (done, total) => setProgress(`영수증 사진 정리 중… ${done}/${total}`));
      receipts = r.receipts;
      skipped = r.skipped;
      setProgress('');
    }
    await shareText(`flowledger-backup-${today}.json`, makeBackup({ accounts, categories, transactions: txs, budgets, recurring, rules, templates, goals, items, ...extras, ...(receipts ? { receipts } : {}) }), 'application/json');
    await kvSet(await getDb(), 'last_backup', today);
    if (skipped > 0) Alert.alert('일부 사진은 담지 못했어요', `${skipped}장은 파일이 없거나 너무 커서 백업에서 빠졌어요.`);
  });
  const exportItemsCsv = () => run(() => shareText(`flowledger-items-${today}.csv`, itemsToCsv(txs, items, categories), 'text/csv'));
  const exportCsv = () => run(() => shareText(`flowledger-${today}.csv`, toCsv(txs, categories), 'text/csv'));

  const restore = () => run(async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.[0]) return;
    const text = await new File(r.assets[0].uri).text();
    const parsed = parseBackup(text);
    if (!parsed.ok) { Alert.alert('복원할 수 없는 파일이에요', parsed.errors.join('\n')); return; }
    const d = parsed.data;
    Alert.alert('이 백업으로 복원할까요?',
      `내역 ${d.transactions.length} · 예산 ${d.budgets.length} · 정기거래 ${d.recurring.length}${d.receipts && Object.keys(d.receipts).length ? ` · 영수증 사진 ${Object.keys(d.receipts).length}장` : ''}\n\n지금 기기의 모든 데이터가 이 백업으로 교체돼요. (실패하면 전부 되돌려져요)`,
      [{ text: '취소', style: 'cancel' }, { text: '복원', style: 'destructive', onPress: () => run(async () => {
        // 사진이 들어 있는 백업이면 파일로 저장하고 거래의 사진 주소를 새 파일로 바꾼 뒤 복원한다
        let data = d;
        if (d.receipts && Object.keys(d.receipts).length) {
          const uris = await writeReceipts(d.receipts);
          data = { ...d, transactions: relinkReceipts(d.transactions, uris) };
        }
        await mutate((db) => restoreAll(db, data));
        if (d.receipts && Object.keys(d.receipts).length) pruneReceiptFiles(new Set(data.transactions.map((x) => x.receipt_uri).filter((u): u is string => !!u))); Alert.alert('복원했어요'); }) }]);
  });

  const wipe = () =>
    Alert.alert('모든 내역을 지울까요?', '내역·예산·정기 거래와 영수증 사진이 삭제돼요. 카테고리는 남아요. 되돌릴 수 없으니 먼저 백업해 두세요.', [
      { text: '취소', style: 'cancel' },
      { text: '지우기', style: 'destructive', onPress: () => run(async () => { await mutate((db) => wipeAll(db)); pruneReceiptFiles(new Set()); }) },
    ]);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 40 }}>
      <Card style={{ gap: 10 }}>
        <Text style={{ fontWeight: '800', fontSize: 16, color: t.text }}>백업 (JSON)</Text>
        <Text style={{ color: t.sub, lineHeight: 19 }}>모든 내역·품목·카테고리·예산·정기 거래를 파일 하나로 내보내요. 다른 폰으로 옮기거나 안전하게 보관할 때 쓰세요. (영수증 사진 파일은 포함되지 않아요)</Text>
        {photo.count > 0 && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontWeight: '700' }}>영수증 사진 {photo.count}장 포함</Text>
              <Text style={{ color: t.sub, fontSize: 12.5, lineHeight: 18 }}>{withPhotos ? `파일이 약 ${fmtMB(photo.bytes)} 커져요. 사진은 줄여서 담아요.` : '끄면 내역만 백업해요. 사진은 이 폰에만 남아요.'}</Text>
            </View>
            <Switch value={withPhotos} onValueChange={setWithPhotos} disabled={busy} />
          </View>
        )}
        {progress ? <Text style={{ color: t.sub }}>{progress}</Text> : null}
        <Button title="백업 파일 내보내기" icon="share-outline" onPress={exportJson} disabled={busy} />
        <Button title="백업에서 복원" kind="soft" icon="download-outline" onPress={restore} disabled={busy} />
      </Card>
      <Card style={{ gap: 10 }}>
        <Text style={{ fontWeight: '800', fontSize: 16, color: t.text }}>CSV (엑셀·구글시트)</Text>
        <Text style={{ color: t.sub, lineHeight: 19 }}>전체 내역을 날짜순 표로 내보내요. 한글이 깨지지 않도록 UTF-8(BOM)로 만들어요.</Text>
        <Button title="CSV 내보내기" kind="soft" icon="document-text-outline" onPress={exportCsv} disabled={busy} />
        <Button title="영수증 품목 CSV 내보내기" kind="soft" icon="receipt-outline" onPress={exportItemsCsv} disabled={busy} />
      </Card>
      {corrupt.length > 0 && (
        <Card style={{ gap: 10 }}>
          <Text style={{ fontWeight: '800', fontSize: 16, color: t.text }}>보존된 손상 파일</Text>
          <Text style={{ color: t.sub, lineHeight: 19 }}>DB 가 손상됐을 때 지우지 않고 남겨 둔 파일이에요. 복구 도구로 열어 볼 일이 없다면 지워도 돼요.</Text>
          {corrupt.map((c) => (
            <Button key={c.name} title={`${c.name.replace('flowledger.db.corrupt-', '')} · ${Math.round(c.bytes / 1024)}KB 삭제`} kind="danger"
              onPress={() => run(async () => { const db = await getDb(); await db.deleteCorrupt(c.name); setCorrupt(await db.listCorrupt()); })} disabled={busy} />
          ))}
        </Card>
      )}
      <SectionTitle title="위험" />
      <Card style={{ gap: 10 }}>
        <Text style={{ color: t.sub, lineHeight: 19 }}>내역 {txs.length}건이 저장돼 있어요.</Text>
        <Button title="모든 내역 지우기" kind="danger" onPress={wipe} disabled={busy} />
      </Card>
    </ScrollView>
  );
}
