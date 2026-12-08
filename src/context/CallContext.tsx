import { Phone, PhoneOff, ShieldCheck, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, StatusPill } from '../components/UI';
import { useApp } from './AppContext';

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

function statusCopy(call: ActiveCall) {
  if (call.status === 'ringing') return call.direction === 'incoming' ? 'Incoming audio call' : 'Ringing nearby member…';
  if (call.status === 'connecting') return 'Establishing encrypted audio…';
  if (call.status === 'connected') return 'Connected · encrypted audio';
  if (call.status === 'failed') return call.error ?? 'Call could not connect.';
  return 'Call ended';
}

export function CallProvider({ children }: { children: ReactNode }) {
  const { socket, liveMode, showToast } = useApp();
  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);
  const callRef = useRef<ActiveCall | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const socketRef = useRef(socket);
  socketRef.current = socket;

  const updateCall = useCallback((update: Partial<ActiveCall> | null) => {
    setActiveCall((current) => {
      const next = update === null ? null : current ? { ...current, ...update } : current;
      callRef.current = next;
      return next;
    });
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
    cleanupMedia();
    callRef.current = null;
    setActiveCall(null);
  }, [cleanupMedia]);

  const endCall = useCallback((reason: 'ended' | 'declined' | 'cancelled' | 'failed' = 'ended') => {
    const call = callRef.current;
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
  }, [cleanupMedia, closeCall, updateCall]);

  const createPeerConnection = useCallback((callId: string, peerId: string) => {
    cleanupMedia();
    const connection = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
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
        void audioRef.current.play().catch(() => undefined);
      }
    };
    connection.onconnectionstatechange = () => {
      if (connection.connectionState === 'connected') updateCall({ status: 'connected', error: undefined });
      if (connection.connectionState === 'failed') endCall('failed');
    };
    return connection;
  }, [cleanupMedia, endCall, updateCall]);

  const getMicrophone = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('This device or WebView does not support microphone calls.');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    streamRef.current = stream;
    return stream;
  }, []);

  const startCall = useCallback(async (peer: CallPeer) => {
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
      showToast(cause instanceof Error ? `Microphone permission is required: ${cause.message}` : 'Microphone permission is required.');
      return;
    }
    const callId = makeCallId();
    const call: ActiveCall = { callId, peer, direction: 'outgoing', status: 'ringing' };
    callRef.current = call;
    setActiveCall(call);
    try {
      const connection = createPeerConnection(callId, peer.id);
      stream.getTracks().forEach((track) => connection.addTrack(track, stream));
      const offer = await connection.createOffer();
      await connection.setLocalDescription(offer);
      socketRef.current.emit('call:invite', {
        callId,
        toUserId: peer.id,
        offer: { type: offer.type, sdp: offer.sdp },
      }, (response: { ok: boolean; error?: string }) => {
        if (!response.ok) {
          showToast(response.error ?? 'Could not start the call.');
          endCall('failed');
        }
      });
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Could not start the call.');
      endCall('failed');
    }
  }, [createPeerConnection, endCall, getMicrophone, liveMode, showToast]);

  const answerCall = useCallback(async () => {
    const call = callRef.current;
    if (!call || call.direction !== 'incoming' || !call.offer || !socketRef.current?.connected) return;
    let stream: MediaStream;
    try {
      stream = await getMicrophone();
    } catch (cause) {
      showToast(cause instanceof Error ? `Microphone permission is required: ${cause.message}` : 'Microphone permission is required.');
      endCall('declined');
      return;
    }
    try {
      const connection = createPeerConnection(call.callId, call.peer.id);
      stream.getTracks().forEach((track) => connection.addTrack(track, stream));
      await connection.setRemoteDescription(call.offer);
      const answer = await connection.createAnswer();
      await connection.setLocalDescription(answer);
      updateCall({ status: 'connecting', error: undefined });
      socketRef.current.emit('call:accept', { callId: call.callId }, (response: { ok: boolean; error?: string }) => {
        if (!response.ok) {
          showToast(response.error ?? 'Could not answer the call.');
          endCall('failed');
        }
      });
      socketRef.current.emit('call:signal', {
        callId: call.callId,
        toUserId: call.peer.id,
        signal: { description: { type: answer.type, sdp: answer.sdp } },
      });
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Could not answer the call.');
      endCall('failed');
    }
  }, [createPeerConnection, endCall, getMicrophone, showToast, updateCall]);

  const declineCall = useCallback(() => endCall('declined'), [endCall]);

  useEffect(() => {
    if (!socket) return;
    const incoming = (payload: { callId: string; caller: CallPeer; offer: RTCSessionDescriptionInit }) => {
      if (callRef.current) {
        socket.emit('call:end', { callId: payload.callId, reason: 'declined' });
        return;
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
    };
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
      if (payload.reason === 'failed') endCall('failed');
      else {
        updateCall({ status: 'ended' });
        cleanupMedia();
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
  }, [cleanupMedia, closeCall, endCall, showToast, socket, updateCall]);

  useEffect(() => () => cleanupMedia(), [cleanupMedia]);

  const call = activeCall;
  return (
    <CallContext.Provider value={{ activeCall, startCall, answerCall, declineCall, endCall: () => endCall(), closeCall }}>
      {children}
      <audio ref={audioRef} autoPlay playsInline hidden />
      <Modal open={Boolean(call)} onClose={() => call && call.status !== 'connected' && endCall()} title="Internet audio call">
        {call && (
          <div className="call-screen">
            <span className="avatar call-avatar">{call.peer.username.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')}</span>
            <h3>{call.peer.username}</h3>
            <p>Nearby verified colleague</p>
            <StatusPill tone={call.status === 'connected' ? 'green' : call.status === 'failed' ? 'red' : 'gold'}>{statusCopy(call)}</StatusPill>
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
