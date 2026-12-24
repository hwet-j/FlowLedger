import { backupDue } from '../src/lib/backupDue';

test('백업 안내: 처음이거나 30일이 지나면, 데이터가 없으면 안 함', () => {
  expect(backupDue(null, 1, '2026-12-24')).toBe(true);
  expect(backupDue(null, 0, '2026-12-24')).toBe(false);
  expect(backupDue('2026-11-25', 1, '2026-12-24')).toBe(false);
  expect(backupDue('2026-11-24', 1, '2026-12-24')).toBe(true);
});
