/** 마지막 백업이 30일을 넘었거나 한 번도 안 했으면 안내한다 (담을 것이 있을 때만) */
export function backupDue(last: string | null, count: number, today: string): boolean {
  if (count <= 0) return false;
  if (!last) return true;
  return (Date.parse(today) - Date.parse(last)) / 86_400_000 >= 30;
}
