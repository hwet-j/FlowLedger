import { useIsFocused } from 'expo-router';
import { useState } from 'react';

/** 보이지 않는 탭은 마지막으로 보이던 때의 값을 그대로 써서, 다른 탭에서 저장할 때마다 통계를 다시 계산하지 않게 한다. 다시 보이면 최신 값이 된다 */
export function useWhileFocused<T extends object>(value: T): T {
  const focused = useIsFocused();
  const [kept, setKept] = useState(value);
  if (focused && kept !== value) setKept(value);
  return focused ? value : kept;
}
