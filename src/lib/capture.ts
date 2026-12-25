import { requireOptionalNativeModule } from 'expo';

import type { Captured } from './import/capture';

export interface AppInfo { pkg: string; label: string }

interface Native {
  isAccessGranted(): boolean;
  openAccessSettings(): void;
  listApps(): Promise<AppInfo[]>;
  getAllowed(): string[];
  setAllowed(packages: string[]): void;
  getPending(): Promise<Captured[]>;
  remove(ids: string[]): Promise<void>;
}

/** 안드로이드가 아니거나 모듈이 없으면 null (화면은 "지원 안 함"을 보여 준다) */
export const capture = requireOptionalNativeModule<Native>('NotificationCapture');
