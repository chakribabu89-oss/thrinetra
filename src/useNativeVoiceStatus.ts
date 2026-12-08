import { useEffect, useMemo, useState } from 'react';
import { getNativeBridge } from './native';

export function useNativeVoiceStatus() {
  const bridge = useMemo(() => getNativeBridge(), []);
  const [status, setStatus] = useState({ active: false, state: 'STOPPED', command: 'Help Help Help' });

  useEffect(() => {
    if (!bridge) return;
    const sync = () => setStatus({
      active: bridge.getProtectionActive(),
      state: bridge.getEngineState(),
      command: bridge.getEmergencyCommand(),
    });
    sync();
    const timer = window.setInterval(sync, 1_000);
    return () => window.clearInterval(timer);
  }, [bridge]);

  return {
    isNative: Boolean(bridge),
    active: status.active,
    state: status.state,
    command: status.command,
    listening: status.active && status.state === 'LISTENING',
    openProtection: () => bridge?.openProtection(),
  };
}
