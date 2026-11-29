import { makeBackup, parseBackup } from '../src/lib/backup';
import { estimateBackupBytes, fmtMB, MAX_RECEIPT_B64, relinkReceipts, validateReceipts } from '../src/lib/receipts';
import { accs, cats, tx } from './helpers';

const base = () => ({
  accounts: accs(), categories: cats, transactions: [tx({ id: 't1', amount: 5000, date: '2026-11-10' }), tx({ id: 't2', amount: 7000, date: '2026-11-11' })], budgets: [], recurring: [], rules: [],
});
const JPG = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/';

test('영수증 사진이 백업에 담기고 복원 검증을 통과한다', () => {
  const p = parseBackup(makeBackup({ ...base(), receipts: { t1: JPG } }));
  expect(p.ok).toBe(true);
  if (p.ok) expect(p.data.receipts).toEqual({ t1: JPG });
});

test('사진이 없는 예전 백업도 통과', () => {
  expect(parseBackup(makeBackup(base())).ok).toBe(true);
  expect(validateReceipts(undefined, new Set())).toEqual({ ok: true, value: {} });
});

test('거래가 없는 사진·base64 아님·너무 큰 값·목록이 아닌 값은 거부', () => {
  expect(parseBackup(makeBackup({ ...base(), receipts: { nope: JPG } })).ok).toBe(false);
  expect(parseBackup(makeBackup({ ...base(), receipts: { t1: 'data:image/jpeg;base64,xxx' } })).ok).toBe(false);
  expect(parseBackup(makeBackup({ ...base(), receipts: { t1: '' } })).ok).toBe(false);
  expect(parseBackup(makeBackup({ ...base(), receipts: { t1: 'A'.repeat(MAX_RECEIPT_B64 + 1) } })).ok).toBe(false);
  expect(validateReceipts([JPG], new Set(['t1'])).ok).toBe(false);
  expect(validateReceipts({ t1: 5 }, new Set(['t1'])).ok).toBe(false);
});

test('복원 뒤 거래의 사진 주소를 새 파일로 바꾸고, 사진이 없는 거래는 그대로', () => {
  const txs = [{ id: 't1', receipt_uri: 'file:///old/a.jpg' }, { id: 't2', receipt_uri: 'file:///old/b.jpg' }, { id: 't3', receipt_uri: null }];
  const out = relinkReceipts(txs, { t1: 'file:///new/r-t1.jpg' });
  expect(out.map((t) => t.receipt_uri)).toEqual(['file:///new/r-t1.jpg', 'file:///old/b.jpg', null]);
  expect(txs[0].receipt_uri).toBe('file:///old/a.jpg'); // 입력은 바꾸지 않는다
});

test('백업 크기 추정: 큰 사진은 줄이므로 상한을 둔다', () => {
  expect(estimateBackupBytes([])).toBe(0);
  expect(estimateBackupBytes([300_000])).toBe(400_000);
  expect(estimateBackupBytes([5_000_000])).toBe(600_000);
  expect(fmtMB(2_621_440)).toBe('2.5MB');
  expect(fmtMB(20_971_520)).toBe('20MB');
});
