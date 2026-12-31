import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from './db/native';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { getDb } from './db';
import { deleteTx, insertTx, kvGet, kvSet, dbVersion, loadAll, restoreTx, runRecurring, runRentSync, type Snapshot } from './db/repo';
import { balances, resolveAccount } from './lib/accounts';
import { readLeaselogSnapshot } from './lib/leaselog';
import { fmtNum } from './lib/money';
import { buildRentAdds, recentOnly, snapshotPayments } from './lib/rentSync';
import { monthKey, todayStr } from './lib/dates';
import { MISC_EXPENSE_ID, MISC_INCOME_ID } from './lib/seed';
import { alertsDue, budgetStatus } from './lib/stats';
import { groupItems } from './lib/items';
import { reuseTables } from './lib/reuse';
import type { Account, Category, Template, Tx, TxItem } from './lib/types';

export interface Settings { appLock: boolean; budgetAlerts: boolean; rentSync: boolean }
export interface Notice { text: string; action?: { label: string; run: () => Promise<void> } }

interface Ctx extends Snapshot {
  ready: boolean;
  error: string | null;
  settings: Settings;
  setSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void>;
  balances: Map<string, number>;
  accountById: Map<string, Account>;
  /** 거래 id → 영수증 품목 */
  itemsByTx: Map<string, TxItem[]>;
  catById: Map<string, Category>;
  /** 마지막으로 자동 생성된 고정 거래 수 (홈 배너용) */
  recurringCreated: number;
  rentCreated: number;
  dismissRent: () => void;
  dismissRecurring(): void;
  /** 시작할 때 DB 가 손상돼 있어 보존하고 새로 시작했다면 보존된 파일 이름 (홈 안내 배너용) */
  recovered: string | null;
  dismissRecovered(): void;
  /** DB 작업을 실행하고 화면 데이터를 다시 읽는다 */
  mutate<T>(fn: (db: SQLiteDatabase) => Promise<T>): Promise<T>;
  refresh(): Promise<void>;
  /** 거래 삭제 + 되돌리기 */
  removeTx(t: Tx): Promise<void>;
  /** 즐겨찾기 템플릿으로 오늘 날짜에 바로 기록 + 되돌리기 */
  quickRecord(tpl: Template): Promise<void>;
  showNotice(n: Notice): void;
  clearNotice(): void;
}

const EMPTY: Snapshot = { accounts: [], categories: [], txs: [], budgets: [], recurring: [], rules: [], templates: [], goals: [], items: [] };
const DEFAULT_SETTINGS: Settings = { appLock: false, budgetAlerts: true, rentSync: true };
const C = createContext<Ctx>(null as never);
export const useLedger = () => useContext(C);
/** 안내 바는 따로 둔다. 안내가 뜨고 사라질 때 모든 화면이 다시 그려지지 않게 한다 */
const N = createContext<Notice | null>(null);
export const useNotice = () => useContext(N);

export function LedgerProvider({ children }: { children: React.ReactNode }) {
  const [snap, setSnap] = useState<Snapshot>(EMPTY);
  const [ready, setReady] = useState(false);
  /** 앱으로 돌아온 횟수. 데이터가 그대로여도 그 사이 알림 권한을 허용했을 수 있으니 예산 알림은 다시 확인한다 */
  const [woke, setWoke] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [recurringCreated, setRecurringCreated] = useState(0);
  const [rentCreated, setRentCreated] = useState(0);
  const [recovered, setRecovered] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loaded = useRef({ day: '', version: -1 });
  /** 마지막으로 읽은 뒤 바뀐 것이 있을 때만 다시 읽는다. 날짜가 바뀌면 '오늘'에 맞춘 계산도 새로 하도록 모두 새 값으로 둔다 */
  const reload = useCallback(async (db: SQLiteDatabase) => {
    const day = todayStr();
    const version = await dbVersion(db);
    const last = loaded.current;
    if (last.day === day && last.version === version) return;
    const next = await loadAll(db);
    loaded.current = { day, version };
    setSnap((prev) => (last.day === day ? reuseTables(prev, next) : next));
  }, []);

  const refresh = useCallback(async () => reload(await getDb()), [reload]);

  /** LeaseLog 에 저장된 월세 입금을 수입으로 자동 반영 (설정에서 끌 수 있음, LeaseLog 가 없거나 응답이 없으면 조용히 건너뜀) */
  const syncRent = useCallback(async () => {
    try {
      const db = await getDb();
      if ((await kvGet(db, 'rent_sync')) === '0') return;
      const snapRent = await readLeaselogSnapshot();
      if (!snapRent) return;
      const r = await runRentSync(db, recentOnly(buildRentAdds(snapshotPayments(snapRent)), todayStr()));
      if (r > 0) {
        setRentCreated((c) => c + r);
        await reload(db);
      }
    } catch { /* 월세 반영 실패가 가계부를 막지 않게 */ }
  }, [reload]);

  const sync = useCallback(async () => {
    try {
      const db = await getDb();
      if (db.recovered) setRecovered((r) => r ?? db.recovered);
      const n = await runRecurring(db, todayStr());
      if (n > 0) setRecurringCreated((c) => c + n);
      const [lock, alerts, rent] = await Promise.all([kvGet(db, 'app_lock'), kvGet(db, 'budget_alerts'), kvGet(db, 'rent_sync'), reload(db)]);
      const next: Settings = { appLock: lock === '1', budgetAlerts: alerts !== '0', rentSync: rent !== '0' };
      setSettings((s) => (s.appLock === next.appLock && s.budgetAlerts === next.budgetAlerts && s.rentSync === next.rentSync ? s : next));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setReady(true);
      setWoke((n) => n + 1);
    }
    // 월세 반영은 화면을 띄운 뒤에 따로 한다: LeaseLog 가 느리거나 멈춰도 앱 시작(잠금 화면)을 막지 않게
    void syncRent();
  }, [syncRent, reload]);

  useEffect(() => {
    void sync();
    // 비서가 앱 밖에서 기록을 넣을 수 있으므로 포그라운드로 돌아올 때마다 다시 읽는다
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void sync(); });
    return () => sub.remove();
  }, [sync]);

  const mutate = useCallback(async <T,>(fn: (db: SQLiteDatabase) => Promise<T>): Promise<T> => {
    const db = await getDb();
    const r = await fn(db);
    await reload(db);
    return r;
  }, [reload]);

  const setSetting = useCallback(async <K extends keyof Settings>(key: K, value: Settings[K]) => {
    const db = await getDb();
    await kvSet(db, key === 'appLock' ? 'app_lock' : key === 'rentSync' ? 'rent_sync' : 'budget_alerts', value ? '1' : '0');
    setSettings((s) => ({ ...s, [key]: value }));
  }, []);

  const clearNotice = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setNotice(null);
  }, []);

  const showNotice = useCallback((n: Notice) => {
    if (timer.current) clearTimeout(timer.current);
    setNotice(n);
    timer.current = setTimeout(() => setNotice(null), 6000);
  }, []);

  const removeTx = useCallback(async (t: Tx) => {
    const items = snap.items.filter((i) => i.transaction_id === t.id);
    await mutate((db) => deleteTx(db, t.id));
    showNotice({ text: `삭제했어요 · ${t.merchant ?? ''} ${fmtNum(t.amount)}원`, action: { label: '되돌리기', run: async () => { await mutate((db) => restoreTx(db, t, items)); } } });
  }, [mutate, showNotice, snap.items]);

  const quickRecord = useCallback(async (tpl: Template) => {
    const acc = tpl.account_id
      ? snap.accounts.find((a) => a.id === tpl.account_id && !a.archived)
      : resolveAccount({ rules: snap.rules, accounts: snap.accounts, categories: snap.categories, merchant: tpl.merchant, memo: tpl.memo, categoryId: tpl.category_id }).account;
    const fallback = resolveAccount({ rules: snap.rules, accounts: snap.accounts, categories: snap.categories }).account;
    const account = acc ?? fallback;
    if (!account) throw new Error('기록할 통장이 없어요');
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const id = await mutate((db) => insertTx(db, {
      type: tpl.type, amount: tpl.amount, date: todayStr(now), time: hhmm, account_id: account.id,
      to_account_id: tpl.type === 'transfer' ? tpl.to_account_id : null,
      category_id: tpl.type === 'transfer' ? null : tpl.category_id ?? (tpl.type === 'income' ? MISC_INCOME_ID : MISC_EXPENSE_ID),
      merchant: tpl.merchant ?? tpl.name, memo: tpl.memo, tags: null,
    }));
    showNotice({ text: `기록했어요 · ${tpl.name} ${fmtNum(tpl.amount)}원 (${account.name})`, action: { label: '되돌리기', run: async () => { await mutate((db) => deleteTx(db, id)); } } });
  }, [snap.accounts, snap.rules, snap.categories, mutate, showNotice]);

  // 예산 80%/100% 도달 시 로컬 알림 (달·예산·단계별로 한 번만)
  useEffect(() => {
    if (!ready || !settings.budgetAlerts || Platform.OS === 'web' || snap.budgets.length === 0) return;
    let cancelled = false;
    (async () => {
      try {
        const month = monthKey(new Date());
        const due = alertsDue(budgetStatus(snap.budgets, snap.txs, snap.categories, month, groupItems(snap.items)), month, new Set());
        if (!due.length) return;
        const db = await getDb();
        const sent = new Set<string>(JSON.parse((await kvGet(db, 'budget_alerts_sent')) ?? '[]'));
        const fresh = alertsDue(budgetStatus(snap.budgets, snap.txs, snap.categories, month, groupItems(snap.items)), month, sent);
        if (!fresh.length || cancelled) return;
        const perm = await Notifications.getPermissionsAsync();
        // 알림 권한이 없어도 "보냈다"고 기록하지 않는다(권한을 켠 뒤에 다시 시도)
        if (!perm.granted || cancelled) return;
        for (const a of fresh) {
          await Notifications.scheduleNotificationAsync({ content: { title: a.title, body: a.body, data: { type: 'budget' } }, trigger: null });
          sent.add(a.key);
        }
        // 지난 달 키는 정리
        const keep = [...sent].filter((k) => k.startsWith(month));
        await kvSet(db, 'budget_alerts_sent', JSON.stringify(keep));
      } catch {
        /* 알림 실패가 앱 동작을 막지 않게 */
      }
    })();
    return () => { cancelled = true; };
  }, [ready, settings.budgetAlerts, snap.budgets, snap.txs, snap.categories, snap.items, woke]);

  const bal = useMemo(() => balances(snap.accounts, snap.txs), [snap.accounts, snap.txs]);
  const accountById = useMemo(() => new Map(snap.accounts.map((a) => [a.id, a])), [snap.accounts]);
  const itemsByTx = useMemo(() => groupItems(snap.items), [snap.items]);
  const catById = useMemo(() => new Map(snap.categories.map((c) => [c.id, c])), [snap.categories]);
  const value = useMemo<Ctx>(() => ({
    ...snap, ready, error, settings, setSetting,
    balances: bal, accountById, itemsByTx, catById,
    recurringCreated, dismissRecurring: () => setRecurringCreated(0),
    rentCreated, dismissRent: () => setRentCreated(0),
    recovered, dismissRecovered: () => setRecovered(null),
    mutate, refresh, removeTx, quickRecord, showNotice, clearNotice,
  }), [snap, bal, accountById, itemsByTx, catById, ready, error, settings, setSetting, recurringCreated, rentCreated, recovered, mutate, refresh, removeTx, quickRecord, showNotice, clearNotice]);

  return <C.Provider value={value}><N.Provider value={notice}>{children}</N.Provider></C.Provider>;
}
