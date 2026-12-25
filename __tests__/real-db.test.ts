/** 진짜 SQLite(node:sqlite, 외래키 켬)로 확인하는 저장 로직. node:sqlite 가 없는 Node 에서는 건너뛴다 */
import { removeCategory, runRecurring, saveCategory, saveRecurring } from '../src/db/repo';
import * as schema from '../src/db/schema';
import * as v3 from '../src/db/schemaV3';
import { dueRuns, nextRun } from '../src/lib/recurring';

let Sqlite: any = null;
// eslint-disable-next-line @typescript-eslint/no-require-imports
try { Sqlite = require('node:sqlite').DatabaseSync; } catch { Sqlite = null; }

function open() {
  const raw = new Sqlite(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  for (const sql of [...Object.values(schema), ...Object.values(v3)]) {
    if (typeof sql === 'string' && /CREATE TABLE IF NOT EXISTS/.test(sql)) raw.exec(sql);
  }
  const db = {
    runAsync: async (s: string, ...p: unknown[]) => raw.prepare(s).run(...p),
    getAllAsync: async (s: string, ...p: unknown[]) => raw.prepare(s).all(...p),
    getFirstAsync: async (s: string, ...p: unknown[]) => raw.prepare(s).get(...p) ?? null,
    withExclusiveTransactionAsync: async (f: (tx: unknown) => Promise<void>) => { raw.exec('BEGIN'); try { await f(db); raw.exec('COMMIT'); } catch (e) { raw.exec('ROLLBACK'); throw e; } },
  };
  raw.exec("INSERT INTO accounts(id,name,kind,initial_balance,is_default,archived,sort,created_at) VALUES('a','통장','bank',0,1,0,0,'x')");
  return { db: db as never, raw };
}

(Sqlite ? describe : describe.skip)('카테고리 삭제', () => {
  test('가맹점 분류 학습에만 쓰인 카테고리는 지워진다 (전에는 외래키 오류로 실패)', async () => {
    const { db, raw } = open();
    const id = await saveCategory(db, { name: '간식', type: 'expense' });
    raw.prepare('INSERT INTO merchant_categories VALUES(?,?)').run('빵집', id);
    expect(await removeCategory(db, id)).toBe('deleted');
  });
  test('즐겨찾기나 하위 카테고리의 정기 거래에 쓰이면 숨긴다', async () => {
    const { db, raw } = open();
    const id = await saveCategory(db, { name: 'A', type: 'expense' });
    raw.prepare("INSERT INTO templates(id,name,type,amount,category_id,sort) VALUES('t','커피','expense',1000,?,0)").run(id);
    expect(await removeCategory(db, id)).toBe('archived');
    const top = await saveCategory(db, { name: 'B', type: 'expense' });
    const sub = await saveCategory(db, { name: 'B1', type: 'expense', parent_id: top });
    await saveRecurring(db, { type: 'expense', amount: 1000, account_id: 'a', to_account_id: null, category_id: sub, merchant: 'x', memo: null, day: 5, start_date: '2026-01-01', end_date: null, active: 1 });
    expect(await removeCategory(db, top)).toBe('archived');
  });
});

(Sqlite ? test : test.skip)('정기 거래: 이번 달 기록 뒤 날짜를 5일→20일로 바꿔도 같은 달에 또 기록하지 않는다', async () => {
  const { db, raw } = open();
  const cat = await saveCategory(db, { name: '구독', type: 'expense' });
  const base = { type: 'expense' as const, amount: 1000, account_id: 'a', to_account_id: null, category_id: cat, merchant: 'x', memo: null, start_date: '2026-11-01', end_date: null, active: 1 as const };
  await saveRecurring(db, { ...base, day: 5 });
  await runRecurring(db, '2026-11-10');
  const id = raw.prepare('SELECT id FROM recurring').get().id;
  await saveRecurring(db, { ...base, id, day: 20 });
  await runRecurring(db, '2026-12-21');
  expect(raw.prepare('SELECT date FROM transactions ORDER BY date').all().map((x: { date: string }) => x.date)).toEqual(['2026-11-05', '2026-12-20']);
  const r = { id: 'r', day: 20, start_date: '2026-11-01', end_date: null, last_run: '2026-11-05', active: 1 as const };
  expect(dueRuns(r, '2026-11-25')).toEqual([]);
  expect(nextRun(r, '2026-11-10')).toBe('2026-12-20');
});
