import { Phone, PhoneOff, ShieldCheck, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, StatusPill } from '../components/UI';
import { useApp } from './AppContext';
import { getNativeBridge } from '../native';
import { api, ApiError } from '../lib/api';
import { formatCallDuration } from '../lib/callFormat';
import { playDisconnectedSound, startCallSound, stopCallSound, unlockCallSound } from '../lib/callSounds';
import { getStoredAccessToken } from '../lib/session';

type CallDirection = 'incoming' | 'outgoing';
type CallStatus = 'ringing' | 'connecting' | 'connected' | 'ended' | 'failed';

interface CallPeer {
  id: string;
  username: string;
}

interface ActiveCall {
  callId: string;
  peer: CallPeer;
  direction: CallDirection;
  status: CallStatus;
  error?: string;
  offer?: RTCSessionDescriptionInit;
  connectedAt?: number;
  endedAt?: number;
}

interface CallContextValue {
  activeCall: ActiveCall | null;
  startCall: (peer: CallPeer) => Promise<void>;
  answerCall: () => Promise<void>;
  declineCall: () => void;
  endCall: () => void;
  closeCall: () => void;
}

const CallContext = createContext<CallContextValue | null>(null);

function makeCallId() {
  return globalThis.crypto?.randomUUID?.() ?? `call-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
const turnUrl = import.meta.env.VITE_TURN_URL as string | undefined;
if (turnUrl) {
  iceServers.push({
    urls: turnUrl,
    username: import.meta.env.VITE_TURN_USERNAME as string | undefined,
    credential: import.meta.env.VITE_TURN_CREDENTIAL as string | undefined,
  });
}

function statusCopy(call: ActiveCall) {
  if (call.status === 'ringing') return call.direction === 'incoming' ? 'Incoming audio call' : 'Ringing nearby member…';
  if (call.status === 'connecting') return 'Establishing encrypted audio…';
  if (call.status === 'connected') return 'Connected · encrypted audio';
  if (call.status === 'failed') return call.error ?? 'Call could not connect.';
  return 'Call ended';
}

function microphoneErrorMessage(cause: unknown) {
  const name = cause instanceof Error ? cause.name : '';
  let message = 'The microphone could not be started.';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    message = 'Microphone access is blocked. In the Android app, open SOS → Protection and switch it on; on web, enable microphone access in browser settings. Then retry.';
  } else if (name === 'NotReadableError' || name === 'TrackStartError') {
    message = 'The microphone is busy. Offline voice protection is paused during calls; close other microphone apps and retry.';
  } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    message = 'No microphone was found on this device.';
  } else if (name === 'OverconstrainedError') {
    message = 'This device cannot provide the microphone format required for the call.';
  } else if (cause instanceof Error) {
    message = cause.message;
  }
  try {
    const status = getNativeBridge()?.getWebMicrophoneStatus?.();
    if (status) message += ` WebView: ${status}.`;
  } catch { /* Diagnostics are optional. */ }
  return message;
}

export function CallProvider({ children }: { children: ReactNode }) {
  const { socket, liveMode, showToast } = useApp();
  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);
  const [callClock, setCallClock] = useState(Date.now());
  const previousCallStatus = useRef<CallStatus | null>(null);
  const callRef = useRef<ActiveCall | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const socketRef = useRef(socket);
  const voicePausedRef = useRef(false);
  const handledIncomingCallIds = useRef(new Set<string>());
  const fetchingPendingCallIds = useRef(new Set<string>());
  socketRef.current = socket;

  const playRemoteAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = false;
    audio.volume = 1;
    void audio.play().catch(() => undefined);
  }, []);

  const waitForSocketConnection = useCallback(() => {
    const socket = socketRef.current;
    if (socket?.connected) return Promise.resolve(true);
    if (!socket) return Promise.resolve(false);
    const targetSocket = socket;
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (connected: boolean) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        targetSocket.off('connect', onConnect);
        resolve(connected);
      };
      const onConnect = () => finish(true);
      const timer = window.setTimeout(() => finish(false), 10_000);
      targetSocket.once('connect', onConnect);
    });
  }, []);

  const updateCall = useCallback((update: Partial<ActiveCall> | null) => {
    setActiveCall((current) => {
      let next = update === null ? null : current ? { ...current, ...update } : current;
      if (current && next) {
        if (next.status === 'connected' && !next.connectedAt) next.connectedAt = Date.now();
        if (current.status === 'connected' && next.status !== 'connected' && !next.endedAt) next.endedAt = Date.now();
      }
      callRef.current = next;
      return next;
    });
  }, []);

  useEffect(() => {
    if (activeCall?.status !== 'connected') return;
    setCallClock(Date.now());
    const timer = window.setInterval(() => setCallClock(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [activeCall?.status, activeCall?.callId]);

  useEffect(() => {
    const status = activeCall?.status ?? null;
    if (status === 'ringing' && activeCall?.direction === 'outgoing') void startCallSound('ringing');
    else if (status === 'connecting') void startCallSound('connecting');
    else stopCallSound();

    const previous = previousCallStatus.current;
    if ((status === 'ended' || status === 'failed') && previous !== status) void playDisconnectedSound();
    previousCallStatus.current = status;
  }, [activeCall?.status, activeCall?.direction]);

  useEffect(() => () => stopCallSound(), []);

  const resumeNativeVoice = useCallback(() => {
    if (!voicePausedRef.current) return;
    voicePausedRef.current = false;
    try { getNativeBridge()?.resumeVoiceAfterCall?.(); } catch { /* Web or older APK: nothing to resume. */ }
  }, []);

  const pauseNativeVoice = useCallback(async () => {
    const bridge = getNativeBridge();
    if (!bridge?.pauseVoiceForCall) return;
    try {
      if (bridge.pauseVoiceForCall() === false) return;
      voicePausedRef.current = true;
      await new Promise((resolve) => window.setTimeout(resolve, 450));
    } catch {
      voicePausedRef.current = false;
    }
  }, []);

  const stopNativeIncomingCall = useCallback((callId?: string) => {
    try { getNativeBridge()?.clearIncomingCall?.(callId); } catch { /* Web or older APK: no native alert to clear. */ }
  }, []);

  const cleanupMedia = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (peerRef.current) {
      peerRef.current.ontrack = null;
      peerRef.current.onicecandidate = null;
      peerRef.current.onconnectionstatechange = null;
      peerRef.current.close();
      peerRef.current = null;
    }
    if (audioRef.current) audioRef.current.srcObject = null;
  }, []);

  const closeCall = useCallback(() => {
    stopNativeIncomingCall(callRef.current?.callId);
    cleanupMedia();
    resumeNativeVoice();
    callRef.current = null;
    setActiveCall(null);
  }, [cleanupMedia, resumeNativeVoice, stopNativeIncomingCall]);

  const endCall = useCallback((reason: 'ended' | 'declined' | 'cancelled' | 'failed' = 'ended') => {
    const call = callRef.current;
    stopNativeIncomingCall(call?.callId);
    if (call && socketRef.current?.connected) {
      socketRef.current.emit('call:end', { callId: call.callId, reason });
    }
    if (reason === 'failed') {
      updateCall({ status: 'failed', error: 'The audio connection failed. Please try again.' });
      window.setTimeout(closeCall, 2500);
    } else {
      updateCall({ status: 'ended' });
      window.setTimeout(closeCall, 1200);
    }
    cleanupMedia();
    resumeNativeVoice();
  }, [cleanupMedia, closeCall, resumeNativeVoice, stopNativeIncomingCall, updateCall]);

  const createPeerConnection = useCallback((callId: string, peerId: string) => {
    const connection = new RTCPeerConnection({ iceServers });
    peerRef.current = connection;
    connection.onicecandidate = (event) => {
      if (event.candidate && socketRef.current?.connected) {
        socketRef.current.emit('call:signal', {
          callId,
          toUserId: peerId,
          signal: { candidate: event.candidate.toJSON() },
        });
      }
    };
    connection.ontrack = (event) => {
      if (audioRef.current) {
        audioRef.current.srcObject = event.streams[0] ?? new MediaStream([event.track]);
        playRemoteAudio();
      }
    };
    connection.onconnectionstatechange = () => {
      if (connection.connectionState === 'connected') updateCall({ status: 'connected', error: undefined });
      if (connection.connectionState === 'failed') endCall('failed');
    };
    return connection;
  }, [endCall, playRemoteAudio, updateCall]);

  const getMicrophone = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('This device or WebView does not support microphone calls.');
    await pauseNativeVoice();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      return stream;
    } catch (cause) {
      resumeNativeVoice();
      throw cause;
    }
  }, [pauseNativeVoice, resumeNativeVoice]);

  const startCall = useCallback(async (peer: CallPeer) => {
    void unlockCallSound();
    if (!liveMode) {
      showToast('Sign in with a verified member account to call nearby colleagues.');
      return;
    }
    if (!socketRef.current?.connected) {
      showToast('Live connection is offline. Reconnect before calling.');
      return;
    }
    if (callRef.current) {
      showToast('Finish the current call before starting another.');
      return;
    }
    let stream: MediaStream;
    try {
      stream = await getMicrophone();
    } catch (cause) {
      showToast(microphoneErrorMessage(cause));
      return;
    }
    const callId = makeCallId();
    const call: ActiveCall = { callId, peer, direction: 'outgoing', status: 'ringing' };
    callRef.current = call;
    setActiveCall(call);
    try {
      const connection = createPeerConnection(callId, peer.id);
      stream.getTracks().forEach((track) => {
        track.enabled = true;
        connection.addTrack(track, stream);
      });
      const offer = await connection.createOffer();
      await connection.setLocalDescription(offer);
      socketRef.current.emit('call:invite', {
        callId,
        toUserId: peer.id,
        offer: { type: offer.type, sdp: offer.sdp },
      }, (response: { ok: boolean; error?: string; pushSent?: number }) => {
        if (!response.ok) {
          showToast(response.error ?? 'Could not start the call.');
          endCall('failed');
        } else if (response.pushSent === 0) {
          showToast('Call started, but no closed-app push was sent: the recipient needs the Android app logged in. They can still answer if their app is open.');
        }
      });
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Could not start the call.');
      endCall('failed');
    }
  }, [createPeerConnection, endCall, getMicrophone, liveMode, showToast]);

  const answerCall = useCallback(async () => {
    void unlockCallSound();
    const call = callRef.current;
    if (!call || call.direction !== 'incoming' || !call.offer) return;
    if (!socketRef.current?.connected && !(await waitForSocketConnection())) {
      showToast('The call connection is still starting. Please try again in a moment.');
      return;
    }
    const socket = socketRef.current;
    if (!socket) return;
    stopNativeIncomingCall(call.callId);
    let stream: MediaStream;
    try {
      stream = await getMicrophone();
    } catch (cause) {
      showToast(microphoneErrorMessage(cause));
      endCall('declined');
      return;
    }
    try {
      const connection = createPeerConnection(call.callId, call.peer.id);
      stream.getTracks().forEach((track) => {
        track.enabled = true;
        connection.addTrack(track, stream);
      });
      await connection.setRemoteDescription(call.offer);
      const answer = await connection.createAnswer();
      await connection.setLocalDescription(answer);
      updateCall({ status: 'connecting', error: undefined });
      socket.emit('call:accept', { callId: call.callId }, (response: { ok: boolean; error?: string }) => {
        if (!response.ok) {
          showToast(response.error ?? 'Could not answer the call.');
          endCall('failed');
        }
      });
      socket.emit('call:signal', {
        callId: call.callId,
        toUserId: call.peer.id,
        signal: { description: { type: answer.type, sdp: answer.sdp } },
      });
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Could not answer the call.');
      endCall('failed');
    }
  }, [createPeerConnection, endCall, getMicrophone, showToast, stopNativeIncomingCall, updateCall, waitForSocketConnection]);

  const declineCall = useCallback(() => endCall('declined'), [endCall]);

  const presentIncomingCall = useCallback((payload: { callId: string; caller: CallPeer; offer: RTCSessionDescriptionInit }) => {
    if (!payload.callId || !payload.caller?.id || !payload.offer) return false;
    if (callRef.current) {
      if (callRef.current.callId === payload.callId) return false;
      socketRef.current?.emit('call:end', { callId: payload.callId, reason: 'declined' });
      return false;
    }
    const call: ActiveCall = {
      callId: payload.callId,
      peer: payload.caller,
      direction: 'incoming',
      status: 'ringing',
      offer: payload.offer,
    };
    callRef.current = call;
    setActiveCall(call);
    try {
      getNativeBridge()?.showIncomingCall?.(payload.callId, payload.caller.username, JSON.stringify(payload));
    } catch { /* The in-app call screen remains available if native alerts fail. */ }
    return true;
  }, []);

  const receiveIncoming = useCallback((payload: { callId: string; caller: CallPeer; offer: RTCSessionDescriptionInit }) => {
    if (!payload.callId || !payload.caller?.id || !payload.offer) return false;
    if (handledIncomingCallIds.current.has(payload.callId)) return false;
    handledIncomingCallIds.current.add(payload.callId);
    if (handledIncomingCallIds.current.size > 50) {
      const oldest = handledIncomingCallIds.current.values().next().value;
      if (oldest) handledIncomingCallIds.current.delete(oldest);
    }
    return presentIncomingCall(payload);
  }, [presentIncomingCall]);

  useEffect(() => {
    if (!socket) return;
    const incoming = (payload: { callId: string; caller: CallPeer; offer: RTCSessionDescriptionInit }) => receiveIncoming(payload);
    const accepted = (payload: { callId: string }) => {
      if (callRef.current?.callId === payload.callId) updateCall({ status: 'connecting', error: undefined });
    };
    const signal = async (payload: { callId: string; signal: { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit } }) => {
      const call = callRef.current;
      const connection = peerRef.current;
      if (!call || call.callId !== payload.callId || !connection) return;
      try {
        if (payload.signal.description) await connection.setRemoteDescription(payload.signal.description);
        if (payload.signal.candidate) await connection.addIceCandidate(payload.signal.candidate);
      } catch (cause) {
        showToast(cause instanceof Error ? cause.message : 'Call signalling failed.');
        endCall('failed');
      }
    };
    const ended = (payload: { callId: string; reason: string }) => {
      if (callRef.current?.callId !== payload.callId) return;
      stopNativeIncomingCall(payload.callId);
      if (payload.reason === 'failed') endCall('failed');
      else {
        updateCall({ status: 'ended' });
        cleanupMedia();
        resumeNativeVoice();
        window.setTimeout(closeCall, 1200);
      }
    };
    socket.on('call:incoming', incoming);
    socket.on('call:accepted', accepted);
    socket.on('call:signal', signal);
    socket.on('call:ended', ended);
    return () => {
      socket.off('call:incoming', incoming);
      socket.off('call:accepted', accepted);
      socket.off('call:signal', signal);
      socket.off('call:ended', ended);
    };
  }, [cleanupMedia, closeCall, endCall, receiveIncoming, resumeNativeVoice, showToast, socket, stopNativeIncomingCall, updateCall]);

  useEffect(() => {
    const consumePending = async () => {
      const bridge = getNativeBridge();
      if (!bridge) return;
      let raw: string | null | undefined;
      try {
        raw = bridge.peekPendingIncomingCall
          ? bridge.peekPendingIncomingCall()
          : bridge.consumePendingIncomingCall?.();
      } catch { return; }
      if (!raw) return;
      let payload: { callId: string; caller: CallPeer; offer?: RTCSessionDescriptionInit };
      try {
        payload = JSON.parse(raw) as { callId: string; caller: CallPeer; offer?: RTCSessionDescriptionInit };
      } catch { return; }
      if (!payload.callId || !payload.caller?.id) return;

      if (payload.offer) {
        receiveIncoming({ callId: payload.callId, caller: payload.caller, offer: payload.offer });
        if (callRef.current?.callId === payload.callId) stopNativeIncomingCall(payload.callId);
        return;
      }

      if (handledIncomingCallIds.current.has(payload.callId) || fetchingPendingCallIds.current.has(payload.callId)) return;
      fetchingPendingCallIds.current.add(payload.callId);
      try {
        const token = getStoredAccessToken();
        if (!token) return;
        const incoming = await api.incomingCall(token, payload.callId);
        receiveIncoming({ callId: incoming.callId, caller: incoming.caller, offer: incoming.offer });
        if (callRef.current?.callId === incoming.callId) stopNativeIncomingCall(incoming.callId);
      } catch (cause) {
        if (cause instanceof ApiError && (cause.status === 404 || cause.status === 409)) {
          stopNativeIncomingCall(payload.callId);
        }
      } finally {
        fetchingPendingCallIds.current.delete(payload.callId);
      }
    };
    void consumePending();
    window.addEventListener('thrinetra:native-call', consumePending);
    window.addEventListener('focus', consumePending);
    document.addEventListener('visibilitychange', consumePending);
    return () => {
      window.removeEventListener('thrinetra:native-call', consumePending);
      window.removeEventListener('focus', consumePending);
      document.removeEventListener('visibilitychange', consumePending);
    };
  }, [receiveIncoming, stopNativeIncomingCall]);

  useEffect(() => () => {
    stopNativeIncomingCall(callRef.current?.callId);
    cleanupMedia();
    resumeNativeVoice();
  }, [cleanupMedia, resumeNativeVoice, stopNativeIncomingCall]);

  useEffect(() => {
    if (activeCall?.status === 'connected') {
      stopNativeIncomingCall(activeCall.callId);
      playRemoteAudio();
    }
  }, [activeCall?.status, activeCall?.callId, playRemoteAudio, stopNativeIncomingCall]);

  const call = activeCall;
  const callDurationSeconds = call?.connectedAt
    ? Math.max(0, Math.floor(((call.endedAt ?? callClock) - call.connectedAt) / 1_000))
    : 0;
  return (
    <CallContext.Provider value={{ activeCall, startCall, answerCall, declineCall, endCall: () => endCall(), closeCall }}>
      {children}
      <audio
        ref={audioRef}
        autoPlay
        playsInline
        aria-hidden="true"
        onCanPlay={playRemoteAudio}
        onLoadedMetadata={playRemoteAudio}
        style={{ position: 'fixed', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
      />
      <Modal open={Boolean(call)} onClose={() => call && call.status !== 'connected' && endCall()} title="Internet audio call">
        {call && (
          <div className="call-screen">
            <span className="avatar call-avatar">{call.peer.username.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')}</span>
            <h3>{call.peer.username}</h3>
            <p>Nearby verified colleague</p>
            <StatusPill tone={call.status === 'connected' ? 'green' : call.status === 'failed' ? 'red' : 'gold'}>{statusCopy(call)}</StatusPill>
            {(call.status === 'connected' || call.endedAt) && (
              <p className="call-duration" aria-label={`Call duration ${formatCallDuration(callDurationSeconds)}`}>
                {formatCallDuration(callDurationSeconds)}
              </p>
            )}
            <div className={`call-wave ${call.status === 'ringing' || call.status === 'connecting' ? 'active' : ''}`}>{Array.from({ length: 15 }).map((_, index) => <i key={index} style={{ animationDelay: `${index * 0.07}s` }} />)}</div>
            {call.status === 'ringing' && call.direction === 'incoming' && (
              <div className="call-controls">
                <button className="end-call" onClick={declineCall} aria-label="Decline call"><PhoneOff size={22} /></button>
                <button className="answer-call" onClick={() => void answerCall()} aria-label="Answer call"><Phone size={22} /></button>
              </div>
            )}
            {(call.status === 'ringing' || call.status === 'connecting') && call.direction === 'outgoing' && (
              <div className="call-controls"><button className="end-call" onClick={() => endCall('cancelled')} aria-label="Cancel call"><PhoneOff size={22} /></button></div>
            )}
            {call.status === 'connected' && (
              <div className="call-controls"><button className="end-call" onClick={() => endCall()} aria-label="End call"><PhoneOff size={22} /></button></div>
            )}
            {(call.status === 'ended' || call.status === 'failed') && (
              <div className="call-controls"><button onClick={closeCall} aria-label="Close call"><X size={20} /></button></div>
            )}
            <p className="micro-disclaimer"><ShieldCheck size={12} /> Peer-to-peer encrypted audio. The other member must answer; no phone number is shared.</p>
          </div>
        )}
      </Modal>
    </CallContext.Provider>
  );
}

export function useCall() {
  const context = useContext(CallContext);
  if (!context) throw new Error('useCall must be used inside CallProvider');
  return context;
}
