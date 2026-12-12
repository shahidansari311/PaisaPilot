import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

export type UpiPromptMode = 'popup' | 'notification';

export interface StagedUpiTransaction {
  id: string;
  amount: number;
  note: string;
  categoryId: string;
  timestampMs: number;
}

interface UpiAutoDetectNativeModule {
  hasNotificationAccess(): boolean;
  openNotificationAccessSettings(): void;
  hasOverlayPermission(): boolean;
  openOverlaySettings(): void;
  isBatteryOptimizationIgnored(): boolean;
  openBatteryOptimizationSettings(): void;
  setConfig(enabled: boolean, promptMode: UpiPromptMode): void;
  consumePendingTransactions(): string;
  simulatePayment(amount: number, merchant: string): void;
}

function getNativeModule(): UpiAutoDetectNativeModule | null {
  if (Platform.OS !== 'android') {
    return null;
  }
  try {
    return requireOptionalNativeModule<UpiAutoDetectNativeModule>('UpiAutoDetect');
  } catch {
    return null;
  }
}

export function isUpiAutoDetectAvailable(): boolean {
  return getNativeModule() !== null;
}

export function hasUpiNotificationAccess(): boolean {
  return getNativeModule()?.hasNotificationAccess() ?? false;
}

export function openUpiNotificationAccessSettings(): void {
  getNativeModule()?.openNotificationAccessSettings();
}

export function hasUpiOverlayPermission(): boolean {
  return getNativeModule()?.hasOverlayPermission() ?? false;
}

export function openUpiOverlaySettings(): void {
  getNativeModule()?.openOverlaySettings();
}

export function isUpiBatteryOptimizationIgnored(): boolean {
  return getNativeModule()?.isBatteryOptimizationIgnored() ?? false;
}

export function openUpiBatteryOptimizationSettings(): void {
  getNativeModule()?.openBatteryOptimizationSettings();
}

export function setUpiAutoDetectConfig(enabled: boolean, promptMode: UpiPromptMode): void {
  getNativeModule()?.setConfig(enabled, promptMode);
}

export function consumePendingUpiTransactions(): StagedUpiTransaction[] {
  const native = getNativeModule();
  if (!native) {
    return [];
  }
  try {
    const raw = native.consumePendingTransactions();
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is StagedUpiTransaction =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.amount === 'number' &&
        Number.isFinite(item.amount) &&
        item.amount > 0 &&
        typeof item.note === 'string' &&
        typeof item.categoryId === 'string' &&
        typeof item.timestampMs === 'number' &&
        Number.isFinite(item.timestampMs)
    );
  } catch {
    return [];
  }
}

export function simulateUpiPayment(amount: number, merchant: string): void {
  getNativeModule()?.simulatePayment(amount, merchant);
}
