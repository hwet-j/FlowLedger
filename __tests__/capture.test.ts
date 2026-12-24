import { capturesToDrafts, sortApps, type Captured } from '../src/lib/import/capture';
import { buildPlan } from '../src/lib/import/plan';
import { cats } from './helpers';

const at = new Date(2026, 11, 24, 12, 34).getTime();
const c = (id: string, title: string, text: string): Captured => ({ id, pkg: 'bank', title, text, ts: at });

// 문구는 흔한 형식을 흉내 낸 것 (실제 하나·국민 알림으로 확인한 것이 아님)
test('알림마다 한 건씩, 시각·날짜가 없으면 알림 시각을 쓴다', () => {
  const r = capturesToDrafts([
    c('1', '하나은행', '출금 12,000원 스타벅스 잔액 1,000,000원'),
    c('2', 'KB국민은행', '12/23 09:10 입금 50,000원 홍길동 잔액 2,000,000원'),
    c('3', '하나은행', '새 소식이 있어요 1'),
  ]);
  expect(r.drafts.map((d) => [d.line, d.type, d.amount, d.date, d.time])).toEqual([
    [1, 'expense', 12000, '2026-12-24', '12:34'],
    [2, 'income', 50000, '2026-12-23', '09:10'],
  ]);
  expect(r.issues.map((x) => x.line)).toEqual([3]);
});

test('앱 목록: 고른 것, 은행·카드로 보이는 것, 나머지 순', () => {
  const apps = [{ pkg: 'a', label: '갤러리' }, { pkg: 'b', label: '하나원큐' }, { pkg: 'c', label: '시계' }, { pkg: 'd', label: 'KB스타뱅킹' }];
  expect(sortApps(apps, new Set(['c'])).map((a) => a.pkg)).toEqual(['c', 'b', 'd', 'a']);
});

test('현대카드: 가맹점·금액을 읽고, 법인카드는 기본으로 저장하지 않는다', () => {
  const r = capturesToDrafts([
    c('1', '현대카드 승인', '홍*동 12,000원 일시불 12/24 12:34 스타벅스 누적 100,000원'),
    c('2', '현대카드 법인 승인', '홍*동 30,000원 일시불 12/24 12:40 김밥천국'),
  ]);
  expect(r.drafts.map((d) => [d.amount, d.description, d.corporate])).toEqual([[12000, '스타벅스', false], [30000, '김밥천국', true]]);
  const plan = buildPlan(r.drafts, { accountId: 'acc_main', categories: cats, existing: [] });
  expect(plan.map((p) => p.action)).toEqual(['import', 'skip']);
  expect(plan[1].transferLabel).toContain('법인카드');
});
