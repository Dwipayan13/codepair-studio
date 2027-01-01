import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import {
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import type { Role } from '../../shared/types';

interface PeerMeta {
  socketId: string;
  name: string;
  role: Role;
  audio: boolean;
  video: boolean;
  screen: boolean;
}

interface RemoteStreamEntry {
  peer: PeerMeta;
  stream: MediaStream;
  connState: string;
}

interface VideoPanelProps {
  open: boolean;
  socket: Socket | null;
  userName: string;
  onClose: () => void;
  onCallStateChange?: (active: boolean) => void;
}

const DEFAULT_ICE: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

const RemoteVideoTile: React.FC<{ entry: RemoteStreamEntry }> = ({ entry }) => {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = entry.stream;
    }
  }, [entry.stream]);

  return (
    <div className="rtc-tile">
      <video ref={ref} autoPlay playsInline className="rtc-video" />
      <div className="rtc-tile-label">
        <span>
          {entry.peer.name} ({entry.peer.role === 'interviewer' ? 'Host' : 'Cand'})
        </span>
        <span className="rtc-tile-icons">
          {!entry.peer.audio && <MicOff size={11} />}
          {!entry.peer.video && !entry.peer.screen && <VideoOff size={11} />}
        </span>
      </div>
      {entry.connState && entry.connState !== 'connected' && (
        <div className="rtc-conn-overlay">{entry.connState}...</div>
      )}
    </div>
  );
};

export const VideoPanel: React.FC<VideoPanelProps> = ({
  open,
  socket,
  userName,
  onClose,
  onCallStateChange,
}) => {
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [audioOn, setAudioOn] = useState(true);
  const [videoOn, setVideoOn] = useState(true);
  const [screenOn, setScreenOn] = useState(false);
  const [turnConfigured, setTurnConfigured] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [remotes, setRemotes] = useState<RemoteStreamEntry[]>([]);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const peerMetaRef = useRef<Map<string, PeerMeta>>(new Map());
  const iceConfigRef = useRef<RTCConfiguration>({ iceServers: DEFAULT_ICE });
  const joinedRef = useRef(false);
  const audioRef = useRef(true);
  const videoRef = useRef(true);
  const screenRef = useRef(false);

  joinedRef.current = joined;
  audioRef.current = audioOn;
  videoRef.current = videoOn;
  screenRef.current = screenOn;

  const syncLocalPreview = useCallback(() => {
    const el = localVideoRef.current;
    if (!el) return;
    if (screenStreamRef.current) {
      el.srcObject = screenStreamRef.current;
    } else {
      el.srcObject = localStreamRef.current;
    }
  }, []);

  const updateRemoteEntry = useCallback(
    (socketId: string, patch?: { stream?: MediaStream; connState?: string; meta?: Partial<PeerMeta> }) => {
      setRemotes((prev) => {
        const idx = prev.findIndex((r) => r.peer.socketId === socketId);
        const existingMeta = peerMetaRef.current.get(socketId);
        if (!existingMeta && idx === -1) return prev;
        const mergedMeta: PeerMeta = {
          ...(idx >= 0 ? prev[idx].peer : existingMeta!),
          ...(patch?.meta ?? {}),
        };
        peerMetaRef.current.set(socketId, mergedMeta);
        if (idx === -1) {
          if (!patch?.stream) return prev;
          return [
            ...prev,
            {
              peer: mergedMeta,
              stream: patch.stream,
              connState: patch.connState ?? 'connecting',
            },
          ];
        }
        const next = [...prev];
        next[idx] = {
          peer: mergedMeta,
          stream: patch?.stream ?? prev[idx].stream,
          connState: patch?.connState ?? prev[idx].connState,
        };
        return next;
      });
    },
    []
  );

  const removePeer = useCallback((socketId: string) => {
    const pc = peersRef.current.get(socketId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
      peersRef.current.delete(socketId);
    }
    peerMetaRef.current.delete(socketId);
    setRemotes((prev) => prev.filter((r) => r.peer.socketId !== socketId));
  }, []);

  const cleanupCall = useCallback(
    (notifyServer = true) => {
      if (notifyServer && socket && joinedRef.current) {
        socket.emit('rtc:leave');
      }
      for (const id of Array.from(peersRef.current.keys())) {
        removePeer(id);
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      if (localVideoRef.current) localVideoRef.current.srcObject = null;
      setJoined(false);
      setScreenOn(false);
      onCallStateChange?.(false);
    },
    [socket, removePeer, onCallStateChange]
  );

  const createPeerConnection = useCallback(
    (remoteId: string, meta: PeerMeta): RTCPeerConnection => {
      const existing = peersRef.current.get(remoteId);
      if (existing) existing.close();

      peerMetaRef.current.set(remoteId, meta);
      const pc = new RTCPeerConnection(iceConfigRef.current);
      peersRef.current.set(remoteId, pc);

      const stream = localStreamRef.current;
      if (stream) {
        for (const track of stream.getTracks()) {
          // If currently screen sharing, send screen video track instead of camera
          if (track.kind === 'video' && screenStreamRef.current) {
            const st = screenStreamRef.current.getVideoTracks()[0];
            if (st) {
              pc.addTrack(st, stream);
              continue;
            }
          }
          pc.addTrack(track, stream);
        }
      }

      pc.onicecandidate = (e) => {
        if (e.candidate && socket) {
          socket.emit('rtc:ice', { to: remoteId, candidate: e.candidate.toJSON() });
        }
      };

      pc.ontrack = (e) => {
        const remoteStream = e.streams[0];
        if (remoteStream) {
          updateRemoteEntry(remoteId, {
            stream: remoteStream,
            connState: pc.connectionState || 'connected',
            meta,
          });
        }
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        if (st === 'failed' || st === 'closed') {
          updateRemoteEntry(remoteId, { connState: st });
        } else {
          updateRemoteEntry(remoteId, { connState: st });
        }
      };

      return pc;
    },
    [socket, updateRemoteEntry]
  );

  // Fetch STUN/TURN config once
  useEffect(() => {
    let active = true;
    fetch('/api/rtc/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { iceServers?: RTCIceServer[]; turnConfigured?: boolean } | null) => {
        if (!active || !cfg) return;
        if (Array.isArray(cfg.iceServers) && cfg.iceServers.length > 0) {
          iceConfigRef.current = { iceServers: cfg.iceServers };
        }
        setTurnConfigured(Boolean(cfg.turnConfigured));
      })
      .catch(() => {
        // Default Google STUN remains active
      });
    return () => {
      active = false;
    };
  }, []);

  // Wire Socket.IO WebRTC signaling listeners
  useEffect(() => {
    if (!socket) return;

    const onPeers = async (list: PeerMeta[]) => {
      if (!joinedRef.current) return;
      for (const peer of list) {
        try {
          const pc = createPeerConnection(peer.socketId, peer);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('rtc:offer', { to: peer.socketId, sdp: pc.localDescription });
        } catch {
          // ignore individual peer negotiation error
        }
      }
    };

    const onPeerJoined = (peer: PeerMeta) => {
      if (!joinedRef.current) return;
      peerMetaRef.current.set(peer.socketId, peer);
    };

    const onOffer = async (payload: {
      from: string;
      name: string;
      role: Role;
      sdp: RTCSessionDescriptionInit;
    }) => {
      if (!joinedRef.current) return;
      try {
        const meta: PeerMeta = peerMetaRef.current.get(payload.from) ?? {
          socketId: payload.from,
          name: payload.name,
          role: payload.role,
          audio: true,
          video: true,
          screen: false,
        };
        const pc = createPeerConnection(payload.from, meta);
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('rtc:answer', { to: payload.from, sdp: pc.localDescription });
      } catch {
        setError('WebRTC offer negotiation failed.');
      }
    };

    const onAnswer = async (payload: { from: string; sdp: RTCSessionDescriptionInit }) => {
      const pc = peersRef.current.get(payload.from);
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
      } catch {
        // ignore stale answer
      }
    };

    const onIce = async (payload: { from: string; candidate: RTCIceCandidateInit }) => {
      const pc = peersRef.current.get(payload.from);
      if (!pc) return;
      try {
        await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
      } catch {
        // ignore candidate mismatch
      }
    };

    const onMediaState = (payload: {
      socketId: string;
      audio: boolean;
      video: boolean;
      screen: boolean;
    }) => {
      updateRemoteEntry(payload.socketId, {
        meta: {
          audio: payload.audio,
          video: payload.video,
          screen: payload.screen,
        },
      });
    };

    const onPeerLeft = (payload: { socketId: string }) => {
      removePeer(payload.socketId);
    };

    socket.on('rtc:peers', onPeers);
    socket.on('rtc:peer-joined', onPeerJoined);
    socket.on('rtc:offer', onOffer);
    socket.on('rtc:answer', onAnswer);
    socket.on('rtc:ice', onIce);
    socket.on('rtc:media-state', onMediaState);
    socket.on('rtc:peer-left', onPeerLeft);

    return () => {
      socket.off('rtc:peers', onPeers);
      socket.off('rtc:peer-joined', onPeerJoined);
      socket.off('rtc:offer', onOffer);
      socket.off('rtc:answer', onAnswer);
      socket.off('rtc:ice', onIce);
      socket.off('rtc:media-state', onMediaState);
      socket.off('rtc:peer-left', onPeerLeft);
    };
  }, [socket, createPeerConnection, updateRemoteEntry, removePeer]);

  useEffect(() => {
    if (joined) syncLocalPreview();
  }, [joined, screenOn, open, syncLocalPreview]);

  useEffect(() => {
    return () => {
      cleanupCall(true);
    };
  }, [cleanupCall]);

  const joinCall = async (audioOnly = false) => {
    if (!socket || joining || joined) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Your browser does not support WebRTC camera/microphone access.');
      return;
    }
    setJoining(true);
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: audioOnly ? false : { width: { ideal: 640 }, height: { ideal: 360 } },
      });
      localStreamRef.current = stream;
      const hasVideo = stream.getVideoTracks().length > 0;
      const hasAudio = stream.getAudioTracks().length > 0;
      setAudioOn(hasAudio);
      setVideoOn(hasVideo);
      setScreenOn(false);
      setJoined(true);
      joinedRef.current = true;
      onCallStateChange?.(true);
      setTimeout(syncLocalPreview, 0);
      socket.emit('rtc:join', { audio: hasAudio, video: hasVideo, screen: false });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Camera/microphone permission denied.';
      setError(
        audioOnly
          ? `Microphone error: ${msg}`
          : `Could not access camera/mic (${msg}). You can retry with Audio Only.`
      );
    } finally {
      setJoining(false);
    }
  };

  const toggleAudio = () => {
    const tracks = localStreamRef.current?.getAudioTracks() ?? [];
    if (tracks.length === 0) return;
    const next = !audioOn;
    tracks.forEach((t) => {
      t.enabled = next;
    });
    setAudioOn(next);
    socket?.emit('rtc:media-state', { audio: next, video: videoRef.current, screen: screenRef.current });
  };

  const toggleVideo = () => {
    const tracks = localStreamRef.current?.getVideoTracks() ?? [];
    if (tracks.length === 0) return;
    const next = !videoOn;
    tracks.forEach((t) => {
      t.enabled = next;
    });
    setVideoOn(next);
    socket?.emit('rtc:media-state', { audio: audioRef.current, video: next, screen: screenRef.current });
  };

  const stopScreenShare = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    const camTrack = localStreamRef.current?.getVideoTracks()[0] ?? null;
    for (const pc of peersRef.current.values()) {
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) sender.replaceTrack(camTrack).catch(() => {});
    }
    setScreenOn(false);
    syncLocalPreview();
    socket?.emit('rtc:media-state', {
      audio: audioRef.current,
      video: videoRef.current,
      screen: false,
    });
  }, [socket, syncLocalPreview]);

  const toggleScreenShare = async () => {
    if (!joined) return;
    if (screenOn) {
      stopScreenShare();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError('Screen sharing is not supported in this browser.');
      return;
    }
    setError(null);
    try {
      const ds = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const screenTrack = ds.getVideoTracks()[0];
      if (!screenTrack) return;
      screenStreamRef.current = ds;
      screenTrack.onended = () => stopScreenShare();
      for (const pc of peersRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(screenTrack);
        } else if (localStreamRef.current) {
          pc.addTrack(screenTrack, localStreamRef.current);
        }
      }
      setScreenOn(true);
      syncLocalPreview();
      socket?.emit('rtc:media-state', {
        audio: audioRef.current,
        video: videoRef.current,
        screen: true,
      });
    } catch {
      // User cancelled picker — no loud error needed
    }
  };

  if (!open && !joined) return null;

  return (
    <div className={`rtc-dock ${open ? '' : 'minimized'}`} role="region" aria-label="Video Call">
      <div className="rtc-dock-head">
        <div className="rtc-title">
          <span className={`conn-dot ${joined ? 'on' : ''}`} />
          <strong>Video Call</strong>
          <span className="rtc-meta">
            {joined ? `${remotes.length + 1} in call` : 'Not joined'}
          </span>
        </div>
        <button type="button" className="icon-pill" onClick={onClose} title="Hide call panel">
          <X size={13} />
        </button>
      </div>

      {open && (
        <div className="rtc-body">
          {!joined ? (
            <div className="rtc-join-box">
              <div className="rtc-hint">
                Peer-to-peer WebRTC call using free Google STUN
                {turnConfigured ? ' + TURN relay.' : ' (add optional TURN_* env vars for strict corporate NATs).'}
              </div>
              {error && <div className="form-error">{error}</div>}
              <div className="rtc-join-actions">
                <button
                  type="button"
                  className="btn sm primary"
                  disabled={joining || !socket}
                  onClick={() => joinCall(false)}
                >
                  <Video size={13} /> {joining ? 'Starting...' : 'Join Video'}
                </button>
                <button
                  type="button"
                  className="btn sm"
                  disabled={joining || !socket}
                  onClick={() => joinCall(true)}
                >
                  <Mic size={13} /> Audio Only
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="rtc-grid">
                <div className="rtc-tile local">
                  <video ref={localVideoRef} autoPlay muted playsInline className="rtc-video" />
                  <div className="rtc-tile-label">
                    <span>{userName || 'You'} (You)</span>
                    <span className="rtc-tile-icons">
                      {!audioOn && <MicOff size={11} />}
                      {!videoOn && !screenOn && <VideoOff size={11} />}
                    </span>
                  </div>
                </div>
                {remotes.map((r) => (
                  <RemoteVideoTile key={r.peer.socketId} entry={r} />
                ))}
              </div>
              {remotes.length === 0 && (
                <div className="rtc-hint" style={{ textAlign: 'center' }}>
                  Waiting for another participant in this room to click <strong>Call → Join Video</strong>.
                </div>
              )}
              {error && <div className="form-error">{error}</div>}
              <div className="rtc-controls">
                <button
                  type="button"
                  className={`btn sm ${audioOn ? '' : 'danger'}`}
                  onClick={toggleAudio}
                  title={audioOn ? 'Mute microphone' : 'Unmute microphone'}
                >
                  {audioOn ? <Mic size={13} /> : <MicOff size={13} />}
                </button>
                <button
                  type="button"
                  className={`btn sm ${videoOn ? '' : 'danger'}`}
                  onClick={toggleVideo}
                  title={videoOn ? 'Turn off camera' : 'Turn on camera'}
                  disabled={!localStreamRef.current?.getVideoTracks().length}
                >
                  {videoOn ? <Video size={13} /> : <VideoOff size={13} />}
                </button>
                <button
                  type="button"
                  className={`btn sm ${screenOn ? 'primary' : ''}`}
                  onClick={toggleScreenShare}
                  title={screenOn ? 'Stop screen share' : 'Share screen'}
                >
                  <MonitorUp size={13} />
                </button>
                <button
                  type="button"
                  className="btn sm danger"
                  onClick={() => cleanupCall(true)}
                  title="Leave call"
                >
                  <PhoneOff size={13} /> Leave
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
