import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { catStyle, TxRow } from '../../components/TxRow';
import { useWhileFocused } from '../../components/useWhileFocused';
import { TopSpend } from '../../components/TopSpend';
import { Bar, Card, Chip, Empty, SectionTitle } from '../../components/ui';
import { getDb } from '../../db';
import { kvGet } from '../../db/repo';
import { AutoBackupWarning } from '../../components/AutoBackupRunner';
import { autoStore } from '../../lib/autoBackupRun';
import { backupDue } from '../../lib/backupDue';
import { capture } from '../../lib/capture';
import { monthKey, todayStr } from '../../lib/dates';
import { fmtNum, fmtWon } from '../../lib/money';
import { goalProgress } from '../../lib/goals';
import { budgetStatus, dailyAllowance, monthStats, projectMonthEnd } from '../../lib/stats';
import { useLedger } from '../../store';
import { useTheme } from '../../theme';

export default function Home() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { ready, error, recovered, dismissRecovered, categories, txs, budgets, balances, catById, recurringCreated, dismissRecurring, rentCreated, dismissRent, templates, goals, quickRecord, itemsByTx } = useWhileFocused(useLedger());
  const [captured, setCaptured] = useState(0);
  useFocusEffect(useCallback(() => { capture?.getPending().then((l) => setCaptured(l.length)).catch(() => {}); }, []));
  const [lastBackup, setLastBackup] = useState<string | null | undefined>(undefined);
  useFocusEffect(useCallback(() => { getDb().then((db) => kvGet(db, 'last_backup')).then(setLastBackup).catch(() => {}); }, []));
  const month = monthKey(new Date());
  const today = todayStr();
  const stats = useMemo(() => monthStats(txs, categories, month, itemsByTx), [txs, categories, month, itemsByTx]);
  const bs = useMemo(() => budgetStatus(budgets, txs, categories, month, itemsByTx), [budgets, txs, categories, month, itemsByTx]);
  const proj = useMemo(() => projectMonthEnd(txs, month, new Date()), [txs, month]);
  const totalBudget = bs.find((b) => b.budget.category_id === null);
  const allowance = totalBudget ? dailyAllowance(totalBudget.remaining, today, month) : null;

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 140 }}>
      <Text style={{ fontSize: 28, fontWeight: '800', color: t.text, marginBottom: 14 }}>FlowLedger</Text>
      {error ? <Card style={{ marginBottom: 12 }}><Text style={{ color: t.danger }}>데이터를 불러오지 못했어요: {error}</Text></Card> : null}

      {recovered ? (
        <Pressable onPress={dismissRecovered} accessibilityRole="button" style={{ gap: 4, backgroundColor: t.card, borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1.5, borderColor: t.danger }}>
          <Text style={{ color: t.danger, fontWeight: '800' }}>데이터베이스가 손상돼 새로 시작했어요</Text>
          <Text style={{ color: t.sub, fontSize: 13, lineHeight: 19 }}>이전 파일은 지우지 않고 보존했어요. 더보기 → 백업에서 확인하거나, 가지고 있는 백업(JSON)으로 복원할 수 있어요. (눌러서 닫기)</Text>
        </Pressable>
      ) : null}

      <AutoBackupWarning store={autoStore} onPress={() => router.push('/more/backup' as never)} />
      {lastBackup !== undefined && backupDue(lastBackup, txs.length, today) && (
        <Pressable onPress={() => router.push('/more/backup' as never)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.primarySoft, borderRadius: 14, padding: 14, marginBottom: 12 }}>
          <Ionicons name="cloud-upload-outline" size={20} color={t.primary} />
          <Text style={{ flex: 1, color: t.primary, fontWeight: '700' }}>{lastBackup ? '백업한 지 30일이 넘었어요' : '아직 백업한 적이 없어요'} · 눌러서 백업</Text>
          <Ionicons name="chevron-forward" size={18} color={t.primary} />
        </Pressable>
      )}

      {captured > 0 && (
        <Pressable onPress={() => router.push('/more/import?capture=1' as never)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.primarySoft, borderRadius: 14, padding: 14, marginBottom: 12 }}>
          <Ionicons name="notifications" size={20} color={t.primary} />
          <Text style={{ flex: 1, color: t.primary, fontWeight: '700' }}>확인할 결제 알림 {captured}건 · 눌러서 저장</Text>
          <Ionicons name="chevron-forward" size={18} color={t.primary} />
        </Pressable>
      )}

      {rentCreated > 0 && (
        <Pressable onPress={dismissRent} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.primarySoft, borderRadius: 14, padding: 14, marginBottom: 12 }}>
          <Ionicons name="home" size={20} color={t.primary} />
          <Text style={{ flex: 1, color: t.primary, fontWeight: '700' }}>LeaseLog 월세 입금 {rentCreated}건이 수입으로 반영됐어요</Text>
          <Ionicons name="close" size={18} color={t.primary} />
        </Pressable>
      )}

      {recurringCreated > 0 && (
        <Pressable onPress={dismissRecurring} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.primarySoft, borderRadius: 14, padding: 14, marginBottom: 12 }}>
          <Ionicons name="repeat" size={20} color={t.primary} />
          <Text style={{ flex: 1, color: t.primary, fontWeight: '700' }}>정기 거래 {recurringCreated}건이 자동으로 기록됐어요</Text>
          <Ionicons name="close" size={18} color={t.primary} />
        </Pressable>
      )}

      <Card style={{ gap: 6 }}>
        <Text style={{ fontSize: 13, fontWeight: '700', color: t.sub }}>이번 달 지출</Text>
        <Text style={{ fontSize: 34, fontWeight: '800', color: t.expense }}>{fmtWon(stats.expense)}</Text>
        <Text style={{ fontSize: 13, color: t.sub }}>수입 {fmtWon(stats.income)} · 남은 돈 {fmtWon(stats.income - stats.expense)}</Text>
      </Card>

      {templates.length > 0 && (
        <>
          <SectionTitle title="자주 쓰는 거래 (탭하면 바로 기록)" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {templates.map((x) => <Chip key={x.id} label={`${x.name} ${fmtNum(x.amount)}`} icon="flash" onPress={() => quickRecord(x).catch(() => {})} />)}
          </ScrollView>
        </>
      )}

      <SectionTitle title={`${Number(month.slice(5))}월 요약`} />
      <Card>
        <View style={{ flexDirection: 'row' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, color: t.sub }}>수입</Text>
            <Text style={{ fontSize: 18, fontWeight: '800', color: t.income }}>{fmtWon(stats.income)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, color: t.sub }}>지출</Text>
            <Text style={{ fontSize: 18, fontWeight: '800', color: t.expense }}>{fmtWon(stats.expense)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, color: t.sub }}>수지</Text>
            <Text style={{ fontSize: 18, fontWeight: '800', color: stats.net < 0 ? t.expense : t.text }}>{fmtWon(stats.net)}</Text>
          </View>
        </View>
        {proj && stats.expense > 0 && (
          <Text style={{ fontSize: 12.5, color: t.sub, marginTop: 10 }}>이 속도면 월말 예상 지출 <Text style={{ fontWeight: '800', color: t.text }}>{fmtWon(proj.projected)}</Text> (하루 평균 {fmtWon(Math.round(proj.dailyAvg))})</Text>
        )}
        {stats.expenseDeltaPct !== null && (
          <Text style={{ fontSize: 12.5, color: t.sub, marginTop: 10 }}>
            지난달 같은 달 대비 지출 <Text style={{ fontWeight: '800', color: stats.expenseDelta > 0 ? t.expense : t.ok }}>{stats.expenseDelta > 0 ? '+' : ''}{fmtNum(stats.expenseDelta)}원 ({stats.expenseDeltaPct > 0 ? '+' : ''}{stats.expenseDeltaPct.toFixed(0)}%)</Text>
          </Text>
        )}
      </Card>

      <View style={{ marginTop: 14 }}><TopSpend /></View>

      {bs.length > 0 && (
        <>
          <SectionTitle title="예산" right={<Pressable onPress={() => router.push('/more/budgets')}><Text style={{ color: t.primary, fontWeight: '700' }}>관리</Text></Pressable>} />
          <Card style={{ gap: 14 }}>
            {bs.slice(0, 4).map((b) => (
              <View key={b.budget.id} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontWeight: '700', color: t.text }}>{b.label}</Text>
                  <Text style={{ color: b.level === 'over' ? t.expense : t.sub, fontWeight: '600' }}>{fmtNum(b.spent)} / {fmtNum(b.budget.amount)}원</Text>
                </View>
                <Bar pct={b.pct} color={b.level === 'over' ? t.expense : b.level === 'warn' ? t.warn : t.primary} />
              </View>
            ))}
            {allowance !== null && totalBudget && totalBudget.remaining > 0 && (
              <Text style={{ fontSize: 12.5, color: t.sub }}>남은 기간 하루 {fmtWon(allowance)}까지 쓸 수 있어요</Text>
            )}
          </Card>
        </>
      )}

      {goals.length > 0 && (
        <>
          <SectionTitle title="저축 목표" right={<Pressable onPress={() => router.push('/more/goals')}><Text style={{ color: t.primary, fontWeight: '700' }}>관리</Text></Pressable>} />
          <Card style={{ gap: 14 }}>
            {goals.slice(0, 3).map((g) => {
              const p = goalProgress(g, balances, today);
              return (
                <View key={g.id} style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontWeight: '700', color: t.text }}>{g.name}</Text>
                    <Text style={{ color: t.sub, fontWeight: '600' }}>{fmtNum(p.saved)} / {fmtNum(g.target)}원 · {Math.min(p.pct, 999).toFixed(0)}%</Text>
                  </View>
                  <Bar pct={p.pct} color={p.pct >= 100 ? t.ok : t.primary} />
                </View>
              );
            })}
          </Card>
        </>
      )}

      {stats.byCategory.length > 0 && (
        <>
          <SectionTitle title="이번 달 많이 쓴 곳" right={<Pressable onPress={() => router.push('/stats')}><Text style={{ color: t.primary, fontWeight: '700' }}>통계</Text></Pressable>} />
          <Card style={{ gap: 12 }}>
            {stats.byCategory.slice(0, 3).map((c) => {
              const st = catStyle(catById.get(c.id), catById);
              return (
                <Pressable key={c.id || 'none'} onPress={() => router.push({ pathname: '/list', params: { month, category: c.id } })} accessibilityRole="button" style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontWeight: '700', color: t.text }}>{c.name}</Text>
                    <Text style={{ color: t.sub, fontWeight: '600' }}>{fmtWon(c.total)} · {c.pct.toFixed(0)}%</Text>
                  </View>
                  <Bar pct={c.pct} color={st.color} />
                </Pressable>
              );
            })}
          </Card>
        </>
      )}

      <SectionTitle title="최근 내역" right={<Pressable onPress={() => router.push('/list')}><Text style={{ color: t.primary, fontWeight: '700' }}>전체 보기</Text></Pressable>} />
      <Card>
        {!ready ? null : txs.length === 0 ? (
          <Empty title="아직 기록이 없어요" hint="오른쪽 아래 + 버튼으로 첫 내역을 기록하거나, 비서에게 말해 보세요." />
        ) : txs.slice(0, 5).map((x) => <TxRow key={x.id} t={x} showDate onPress={() => router.push(`/tx/${x.id}`)} />)}
      </Card>
    </ScrollView>
  );
}
