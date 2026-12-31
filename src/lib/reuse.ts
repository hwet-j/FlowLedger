type Row = Record<string, unknown>;

const same = (a: Row[], b: Row[]): boolean => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i];
    for (const k in y) if (x[k] !== y[k]) return false;
  }
  return true;
};

/** 새로 읽은 표 가운데 내용이 그대로인 표는 이전 배열을 그대로 쓴다. 그 표만 보는 계산과 화면이 다시 돌지 않게 한다 */
export function reuseTables<T extends object>(prev: T, next: T): T {
  const out = { ...next };
  for (const k of Object.keys(next) as (keyof T)[]) if (same(prev[k] as Row[], next[k] as Row[])) out[k] = prev[k];
  return out;
}
