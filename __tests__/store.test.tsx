/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock 이후에 불러오려고 require 를 쓴다 */
/** 진짜 SQLite(node:sqlite)로 저장소를 띄워, 바뀐 것이 있을 때만 다시 읽는지 확인한다 */
import React from 'react';
import { AppState } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import * as schema from '../src/db/schema';
import * as v3 from '../src/db/schemaV3';
import { todayStr as ymd } from '../src/lib/dates';

let Sqlite: any = null;
try { Sqlite = require('node:sqlite').DatabaseSync; } catch { Sqlite = null; }

let mockDb: any;
const reads: string[] = [];
jest.mock('../src/db', () => ({ getDb: async () => mockDb }));
jest.mock('../src/lib/leaselog', () => ({ readLeaselogSnapshot: async () => null }));
let mockGranted = false;
const mockSend = jest.fn(async (_: unknown) => 'id');
jest.mock('expo-notifications', () => ({ getPermissionsAsync: async () => ({ granted: mockGranted }), scheduleNotificationAsync: (n: unknown) => mockSend(n) }));

(Sqlite ? test : test.skip)('앱으로 돌아올 때 바뀐 것이 없으면 다시 읽지 않고, 비서가 넣은 기록은 바로 보인다', async () => {
  const raw = new Sqlite(':memory:');
  for (const sql of [...Object.values(schema), ...Object.values(v3)]) if (typeof sql === 'string' && /CREATE TABLE IF NOT EXISTS/.test(sql)) raw.exec(sql);
  mockDb = {
    recovered: null,
    runAsync: async (s: string, ...p: unknown[]) => raw.prepare(s).run(...p),
    getAllAsync: async (s: string, ...p: unknown[]) => { reads.push(s); return raw.prepare(s).all(...p); },
    getFirstAsync: async (s: string, ...p: unknown[]) => raw.prepare(s).get(...p) ?? null,
  };
  raw.exec("INSERT INTO accounts(id,name,kind,initial_balance,is_default,archived,sort,created_at) VALUES('a','통장','bank',0,1,0,0,'x')");
  const add = (id: string, amount: number) => raw.exec(`INSERT INTO transactions(id,type,amount,date,account_id,source,created_at,updated_at) VALUES('${id}','income',${amount},'2026-11-0${id}','a','assistant','x','x')`);
  add('1', 1000);
  const wake: ((s: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, f: (s: string) => void) => { wake.push(f); return { remove() {} }; }) as never);
  const { LedgerProvider, useLedger, useNotice } = require('../src/store');
  let cur: any, renders = 0;
  const Probe = () => { cur = useLedger(); renders++; return null; };
  let notice: any;
  const Bar = () => { notice = useNotice(); return null; };
  const el = <LedgerProvider><Probe /><Bar /></LedgerProvider>;
  await act(async () => { renderer.create(el); });
  await act(async () => {});
  expect(cur.ready).toBe(true);
  expect(cur.txs).toHaveLength(1);
  const active = async () => { reads.length = 0; await act(async () => { wake.forEach((f) => f('active')); }); await act(async () => {}); return reads.filter((s) => s.includes('FROM transactions ORDER')).length; };

  const before = cur.txs, n = renders;
  expect(await active()).toBe(0);
  expect(renders).toBe(n); // 화면도 다시 그리지 않는다

  add('2', 500);
  expect(await active()).toBe(1);
  expect(cur.balances.get('a')).toBe(1500);
  expect(cur.txs).not.toBe(before);

  // 다른 표만 바뀌면 거래 목록은 그대로 둔다
  let txs = cur.txs;
  await act(async () => { await cur.mutate((db: any) => db.runAsync("INSERT INTO goals(id,name,target,account_id,saved,due_date,created_at) VALUES('g','여행',10,NULL,0,NULL,'x')")); });
  expect(cur.goals).toHaveLength(1);
  expect(cur.txs).toBe(txs);

  // 안내 바는 화면을 다시 그리지 않는다
  const m = renders;
  await act(async () => { cur.showNotice({ text: '저장했어요' }); });
  expect(notice.text).toBe('저장했어요');
  expect(renders).toBe(m);
  await act(async () => { cur.clearNotice(); });

  // 예산을 넘긴 뒤 알림 권한을 허용하고 돌아오면, 거래가 그대로여도 한 번 알린다
  const today = ymd(new Date());
  await act(async () => { await cur.mutate(async (db: any) => {
    await db.runAsync("INSERT INTO categories(id,type,name,sort,archived) VALUES('c','expense','식비',0,0)");
    await db.runAsync("INSERT INTO budgets(id,category_id,amount) VALUES('b','c',1000)");
    await db.runAsync(`INSERT INTO transactions(id,type,amount,date,account_id,category_id,source,created_at,updated_at) VALUES('9','expense',900,'${today}','a','c','app','x','x')`);
  }); });
  await active();
  expect(mockSend).toHaveBeenCalledTimes(0);
  mockGranted = true;
  await active();
  expect(mockSend).toHaveBeenCalledTimes(1);
  await active();
  expect(mockSend).toHaveBeenCalledTimes(1);

  // 날짜가 바뀌면 데이터가 그대로여도 새로 읽어 '오늘' 계산을 다시 한다
  txs = cur.txs;
  jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] }).setSystemTime(Date.now() + 86400000);
  expect(await active()).toBe(1);
  expect(cur.txs).not.toBe(txs);
  jest.useRealTimers();
});
