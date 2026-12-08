export interface ThrinetraNativeBridge {
  getProtectionActive(): boolean;
  getEngineState(): string;
  getEmergencyCommand(): string;
  setEmergencyCommand(command: string): boolean;
  openProtection(): void;
}

declare global {
  interface Window {
    ThrinetraNative?: ThrinetraNativeBridge;
  }
}

export function getNativeBridge(): ThrinetraNativeBridge | null {
  return typeof window !== 'undefined' ? window.ThrinetraNative ?? null : null;
}
