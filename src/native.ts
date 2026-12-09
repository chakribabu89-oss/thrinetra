export interface ThrinetraNativeBridge {
  getProtectionActive(): boolean;
  getEngineState(): string;
  getWebMicrophoneStatus?(): string;
  pauseVoiceForCall?(): boolean;
  resumeVoiceAfterCall?(): boolean;
  ensureCallNotificationPermission?(): boolean;
  showIncomingCall?(callId: string, callerName: string, payloadJson: string): boolean;
  clearIncomingCall?(callId?: string): boolean;
  peekPendingIncomingCall?(): string | null;
  consumePendingIncomingCall?(): string | null;
  getEmergencyCommand(): string;
  setEmergencyCommand(command: string): boolean;
  openProtection(): void;
  onHomeScreenReady?(): void;
  syncMemberSession(token: string | null, userId: string | null, username: string | null): void;
  syncTrustedContacts(contactsJson: string): void;
  clearMemberSession(): void;
  triggerNativeSos(source: string): boolean;
}

declare global {
  interface Window {
    ThrinetraNative?: ThrinetraNativeBridge;
  }
}

export function getNativeBridge(): ThrinetraNativeBridge | null {
  return typeof window !== 'undefined' ? window.ThrinetraNative ?? null : null;
}
