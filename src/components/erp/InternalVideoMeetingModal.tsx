import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Hand,
  LayoutGrid,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  PhoneOff,
  Pin,
  Send,
  Smile,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import type { ErpDiscussMessage } from '../../types/erpTypes';
import { getMemberToken, memberAuthFetch } from '../../utils/memberAuth';

export interface MeetParticipant {
  peerId: string;
  userId: string;
  name: string;
  role: string;
  micOn: boolean;
  camOn: boolean;
  screenSharing: boolean;
  handRaised: boolean;
  joinedAt: string;
}

interface FloatingReaction {
  id: string;
  name: string;
  emoji: string;
}

interface InternalVideoMeetingModalProps {
  roomId: string;
  roomName: string;
  initialMode: 'video' | 'audio';
  currentUserName: string;
  channelMessages: ErpDiscussMessage[];
  onSendChannelMessage: (content: string, referenceTag?: string) => Promise<boolean>;
  onLeave: () => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const QUICK_EMOJIS = ['👍', '👏', '❤️', '🎉'];

const VideoStreamTile: React.FC<{
  stream: MediaStream | null;
  muted?: boolean;
  mirror?: boolean;
  name: string;
  role?: string;
  micOn: boolean;
  camOn: boolean;
  screenSharing: boolean;
  handRaised: boolean;
  isLocal?: boolean;
  isPinned?: boolean;
  onPin?: () => void;
}> = ({
  stream,
  muted = false,
  mirror = false,
  name,
  role,
  micOn,
  camOn,
  screenSharing,
  handRaised,
  isLocal = false,
  isPinned = false,
  onPin,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const hasLiveVideo = Boolean(
    stream &&
      (camOn || screenSharing) &&
      stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
  );

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = hasLiveVideo ? stream : null;
    }
    if (!muted && audioRef.current) {
      audioRef.current.srcObject = stream || null;
    }
  }, [stream, hasLiveVideo, muted]);

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className={`group relative flex h-full min-h-[190px] w-full flex-col items-center justify-center overflow-hidden rounded-xl border bg-slate-900 ${
        handRaised
          ? 'border-amber-400'
          : screenSharing
            ? 'border-sky-400'
            : 'border-slate-800'
      }`}
    >
      {/* Hidden audio element for remote audio-only participants */}
      {!muted && <audio ref={audioRef} autoPlay playsInline />}

      {hasLiveVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={muted}
          className={`h-full w-full ${
            screenSharing ? 'object-contain bg-black' : 'object-cover'
          } ${mirror && !screenSharing ? '-scale-x-100' : ''}`}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2.5 p-6 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-slate-700 bg-slate-800 text-lg font-bold text-slate-100">
            {initials || 'KV'}
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-100">
              {name} {isLocal ? '(Bạn)' : ''}
            </div>
            {role && <div className="text-[11px] text-slate-400">{role}</div>}
          </div>
        </div>
      )}

      {/* Top indicators */}
      <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
        {handRaised && (
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-slate-950">
            <Hand className="h-3 w-3" />
            Đang giơ tay
          </span>
        )}
        {screenSharing && (
          <span className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2 py-0.5 text-[11px] font-semibold text-white">
            <MonitorUp className="h-3 w-3" />
            Đang chia sẻ màn hình
          </span>
        )}
      </div>

      {/* Pin action */}
      {onPin && (
        <button
          type="button"
          onClick={onPin}
          className={`absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-md border border-slate-700 bg-slate-900/80 text-slate-200 transition-opacity hover:bg-slate-800 ${
            isPinned ? 'opacity-100 text-amber-400' : 'opacity-0 group-hover:opacity-100'
          }`}
          title={isPinned ? 'Bỏ ghim khung hình' : 'Ghim khung hình lớn'}
        >
          <Pin className="h-3.5 w-3.5" />
        </button>
      )}

      {/* Bottom nameplate */}
      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 rounded-md bg-slate-950/75 px-2.5 py-1 text-xs text-slate-100 backdrop-blur-xs">
          {micOn ? (
            <Mic className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <MicOff className="h-3.5 w-3.5 text-rose-400" />
          )}
          <span className="truncate max-w-[180px] font-medium">
            {name} {isLocal ? '(Bạn)' : ''}
          </span>
        </div>
      </div>
    </div>
  );
};

export const InternalVideoMeetingModal: React.FC<InternalVideoMeetingModalProps> = ({
  roomId,
  roomName,
  initialMode,
  currentUserName,
  channelMessages,
  onSendChannelMessage,
  onLeave,
}) => {
  const peerIdRef = useRef<string>(
    `peer_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
  );
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const wsRef = useRef<WebSocket | null>(null);
  const useHttpFallbackRef = useRef<boolean>(false);
  const pollTimerRef = useRef<number | null>(null);
  const cleanedUpRef = useRef<boolean>(false);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [participants, setParticipants] = useState<MeetParticipant[]>([]);
  const [micOn, setMicOn] = useState<boolean>(true);
  const [camOn, setCamOn] = useState<boolean>(initialMode === 'video');
  const [screenSharing, setScreenSharing] = useState<boolean>(false);
  const [handRaised, setHandRaised] = useState<boolean>(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [transportLabel, setTransportLabel] = useState<string>('Đang kết nối phòng họp...');
  const [minimized, setMinimized] = useState<boolean>(false);
  const [sideTab, setSideTab] = useState<'none' | 'chat' | 'people'>('none');
  const [pinnedPeerId, setPinnedPeerId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [chatInput, setChatInput] = useState<string>('');
  const [sendingChat, setSendingChat] = useState<boolean>(false);

  const pushReaction = useCallback((name: string, emoji: string) => {
    const id = `rx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setReactions((prev) => [...prev.slice(-5), { id, name, emoji }]);
    window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 3200);
  }, []);

  // Send WebRTC signal over WS or HTTP fallback
  const sendSignal = useCallback(
    async (
      targetPeerId: string,
      kind: 'offer' | 'answer' | 'ice',
      payload: unknown
    ) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'signal',
            targetPeerId,
            kind,
            payload,
          })
        );
        return;
      }
      await memberAuthFetch(`/api/erp/discuss/meetings/${encodeURIComponent(roomId)}/signal`, {
        method: 'POST',
        body: JSON.stringify({
          fromPeerId: peerIdRef.current,
          targetPeerId,
          kind,
          payload,
        }),
      }).catch(() => {});
    },
    [roomId]
  );

  // Sync local mic/cam/screen/hand state to server
  const syncMyState = useCallback(
    async (
      patch: Partial<{
        micOn: boolean;
        camOn: boolean;
        screenSharing: boolean;
        handRaised: boolean;
        reaction: string;
      }>
    ) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        if (patch.reaction) {
          ws.send(JSON.stringify({ type: 'reaction', emoji: patch.reaction }));
        } else {
          ws.send(JSON.stringify({ type: 'state', ...patch }));
        }
        return;
      }
      await memberAuthFetch(`/api/erp/discuss/meetings/${encodeURIComponent(roomId)}/state`, {
        method: 'POST',
        body: JSON.stringify({
          peerId: peerIdRef.current,
          ...patch,
        }),
      }).catch(() => {});
    },
    [roomId]
  );

  const closePeerConnection = useCallback((remotePeerId: string) => {
    const pc = pcsRef.current.get(remotePeerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      pcsRef.current.delete(remotePeerId);
    }
    setRemoteStreams((prev) => {
      if (!prev[remotePeerId]) return prev;
      const copy = { ...prev };
      delete copy[remotePeerId];
      return copy;
    });
  }, []);

  const getOrCreatePeerConnection = useCallback(
    (remotePeerId: string): RTCPeerConnection => {
      const existing = pcsRef.current.get(remotePeerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);

      // Attach current active stream tracks (screen share or camera/mic)
      const activeStream = screenStreamRef.current || localStreamRef.current;
      if (activeStream) {
        activeStream.getTracks().forEach((track) => {
          pc.addTrack(track, activeStream);
        });
      }

      pc.onicecandidate = (evt) => {
        if (evt.candidate) {
          sendSignal(remotePeerId, 'ice', evt.candidate.toJSON());
        }
      };

      pc.ontrack = (evt) => {
        const [stream] = evt.streams;
        if (stream) {
          setRemoteStreams((prev) => ({ ...prev, [remotePeerId]: stream }));
        } else {
          const fallbackStream = new MediaStream([evt.track]);
          setRemoteStreams((prev) => ({ ...prev, [remotePeerId]: fallbackStream }));
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          closePeerConnection(remotePeerId);
        }
      };

      pcsRef.current.set(remotePeerId, pc);
      return pc;
    },
    [closePeerConnection, sendSignal]
  );

  const reconcilePeerConnections = useCallback(
    async (list: MeetParticipant[]) => {
      const myId = peerIdRef.current;
      const activeIds = new Set(list.map((p) => p.peerId));

      // Remove stale peer connections
      Array.from(pcsRef.current.keys()).forEach((pid) => {
        if (!activeIds.has(pid)) {
          closePeerConnection(pid);
        }
      });

      // Deterministic initiator rule: lexicographically larger peerId initiates SDP offer
      for (const p of list) {
        if (p.peerId === myId) continue;
        if (!pcsRef.current.has(p.peerId) && myId > p.peerId) {
          try {
            const pc = getOrCreatePeerConnection(p.peerId);
            const offer = await pc.createOffer({
              offerToReceiveAudio: true,
              offerToReceiveVideo: true,
            });
            await pc.setLocalDescription(offer);
            await sendSignal(p.peerId, 'offer', pc.localDescription);
          } catch {
            // ignore transient negotiation errors
          }
        }
      }
    },
    [closePeerConnection, getOrCreatePeerConnection, sendSignal]
  );

  const handleIncomingSignal = useCallback(
    async (env: {
      kind: 'offer' | 'answer' | 'ice' | 'reaction';
      fromPeerId: string;
      fromName: string;
      payload: unknown;
    }) => {
      if (env.kind === 'reaction') {
        const emoji = String((env.payload as { emoji?: string })?.emoji || '👍');
        pushReaction(env.fromName, emoji);
        return;
      }

      const pc = getOrCreatePeerConnection(env.fromPeerId);
      try {
        if (env.kind === 'offer') {
          await pc.setRemoteDescription(
            new RTCSessionDescription(env.payload as RTCSessionDescriptionInit)
          );
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendSignal(env.fromPeerId, 'answer', pc.localDescription);
        } else if (env.kind === 'answer') {
          if (pc.signalingState !== 'stable') {
            await pc.setRemoteDescription(
              new RTCSessionDescription(env.payload as RTCSessionDescriptionInit)
            );
          }
        } else if (env.kind === 'ice' && env.payload) {
          await pc.addIceCandidate(new RTCIceCandidate(env.payload as RTCIceCandidateInit));
        }
      } catch {
        // Ignore stale ICE / duplicate SDP candidates
      }
    },
    [getOrCreatePeerConnection, pushReaction, sendSignal]
  );

  // Elapsed meeting timer
  useEffect(() => {
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Main lifecycle: acquire local media -> connect WebSocket signaling (or automatic HTTP fallback)
  useEffect(() => {
    let cancelled = false;

    const startHttpFallback = async (initialMic: boolean, initialCam: boolean) => {
      if (cancelled || useHttpFallbackRef.current) return;
      useHttpFallbackRef.current = true;
      setTransportLabel('Kết nối phòng họp trực tuyến');

      const joinRes = await memberAuthFetch(
        `/api/erp/discuss/meetings/${encodeURIComponent(roomId)}/join`,
        {
          method: 'POST',
          body: JSON.stringify({
            peerId: peerIdRef.current,
            channelName: roomName,
            name: currentUserName,
            micOn: initialMic,
            camOn: initialCam,
          }),
        }
      ).catch(() => null);

      if (joinRes && joinRes.ok) {
        const data = await joinRes.json();
        if (!cancelled && Array.isArray(data.participants)) {
          setParticipants(data.participants);
          reconcilePeerConnections(data.participants);
        }
      }

      if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = window.setInterval(async () => {
        if (cancelled) return;
        try {
          const res = await memberAuthFetch(
            `/api/erp/discuss/meetings/${encodeURIComponent(roomId)}/poll?peerId=${encodeURIComponent(
              peerIdRef.current
            )}`
          );
          if (!res.ok) return;
          const data = await res.json();
          if (Array.isArray(data.participants)) {
            setParticipants(data.participants);
            reconcilePeerConnections(data.participants);
          }
          if (Array.isArray(data.signals)) {
            for (const env of data.signals) {
              await handleIncomingSignal(env);
            }
          }
        } catch {
          // transient poll failure
        }
      }, 1500);
    };

    const boot = async () => {
      let acquiredMic = false;
      let acquiredCam = false;

      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: initialMode === 'video' ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false,
          });
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          localStreamRef.current = stream;
          setLocalStream(stream);
          acquiredMic = stream.getAudioTracks().length > 0;
          acquiredCam = stream.getVideoTracks().length > 0;
          setMicOn(acquiredMic);
          setCamOn(acquiredCam);
        } catch {
          // Retry audio-only if camera failed
          if (initialMode === 'video') {
            try {
              const audioOnly = await navigator.mediaDevices.getUserMedia({
                audio: true,
                video: false,
              });
              if (cancelled) {
                audioOnly.getTracks().forEach((t) => t.stop());
                return;
              }
              localStreamRef.current = audioOnly;
              setLocalStream(audioOnly);
              acquiredMic = true;
              acquiredCam = false;
              setMicOn(true);
              setCamOn(false);
              setMediaNotice('Không tìm thấy Camera — đã tự chuyển sang gọi thoại (Micro).');
            } catch {
              setMicOn(false);
              setCamOn(false);
              setMediaNotice('Đang tham gia ở chế độ nghe & xem (thiết bị chưa cấp quyền Micro/Camera).');
            }
          } else {
            setMicOn(false);
            setCamOn(false);
            setMediaNotice('Đang tham gia ở chế độ nghe & xem (thiết bị chưa cấp quyền Micro).');
          }
        }
      } else {
        setMicOn(false);
        setCamOn(false);
        setMediaNotice('Trình duyệt không hỗ trợ truy cập Camera/Micro — đang ở chế độ nghe & xem.');
      }

      if (cancelled) return;

      // Try real-time WebSocket signaling first
      const token = getMemberToken();
      if (!token) {
        await startHttpFallback(acquiredMic, acquiredCam);
        return;
      }

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/kova-meet?token=${encodeURIComponent(token)}`;
      let opened = false;

      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        const connectTimeout = window.setTimeout(() => {
          if (!opened && !cancelled) {
            try {
              ws.close();
            } catch {
              // ignore
            }
            startHttpFallback(acquiredMic, acquiredCam);
          }
        }, 3500);

        ws.onopen = () => {
          opened = true;
          window.clearTimeout(connectTimeout);
          setTransportLabel('Kết nối trực tiếp thời gian thực');
          ws.send(
            JSON.stringify({
              type: 'join',
              roomId,
              channelName: roomName,
              peerId: peerIdRef.current,
              name: currentUserName,
              micOn: acquiredMic,
              camOn: acquiredCam,
              screenSharing: false,
              handRaised: false,
            })
          );
        };

        ws.onmessage = (evt) => {
          let data: Record<string, unknown>;
          try {
            data = JSON.parse(String(evt.data));
          } catch {
            return;
          }
          const t = String(data.type || '');
          if (
            (t === 'room:state' ||
              t === 'peer:joined' ||
              t === 'peer:left' ||
              t === 'peer:state') &&
            Array.isArray(data.participants)
          ) {
            const list = data.participants as MeetParticipant[];
            setParticipants(list);
            reconcilePeerConnections(list);
          } else if (t === 'signal' && data.envelope) {
            handleIncomingSignal(
              data.envelope as {
                kind: 'offer' | 'answer' | 'ice' | 'reaction';
                fromPeerId: string;
                fromName: string;
                payload: unknown;
              }
            );
          }
        };

        ws.onerror = () => {
          if (!opened) {
            window.clearTimeout(connectTimeout);
            startHttpFallback(acquiredMic, acquiredCam);
          }
        };

        ws.onclose = () => {
          if (!cancelled && !cleanedUpRef.current) {
            startHttpFallback(acquiredMic, acquiredCam);
          }
        };
      } catch {
        await startHttpFallback(acquiredMic, acquiredCam);
      }
    };

    boot();

    return () => {
      cancelled = true;
      cleanedUpRef.current = true;
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      if (wsRef.current) {
        try {
          if (wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'leave' }));
          }
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
      memberAuthFetch(`/api/erp/discuss/meetings/${encodeURIComponent(roomId)}/leave`, {
        method: 'POST',
        body: JSON.stringify({ peerId: peerIdRef.current }),
      }).catch(() => {});

      pcsRef.current.forEach((pc) => {
        try {
          pc.close();
        } catch {
          // ignore
        }
      });
      pcsRef.current.clear();

      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      screenStreamRef.current = null;
    };
  }, [currentUserName, handleIncomingSignal, initialMode, reconcilePeerConnections, roomId, roomName]);

  // Toggle Microphone
  const handleToggleMic = async () => {
    const stream = localStreamRef.current;
    if (stream && stream.getAudioTracks().length > 0) {
      const next = !micOn;
      stream.getAudioTracks().forEach((t) => {
        t.enabled = next;
      });
      setMicOn(next);
      syncMyState({ micOn: next });
      return;
    }
    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const [audioTrack] = audioStream.getAudioTracks();
      if (!audioTrack) return;
      if (!localStreamRef.current) {
        localStreamRef.current = audioStream;
      } else {
        localStreamRef.current.addTrack(audioTrack);
      }
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      pcsRef.current.forEach((pc) => {
        pc.addTrack(audioTrack, localStreamRef.current!);
      });
      setMicOn(true);
      setMediaNotice(null);
      syncMyState({ micOn: true });
    } catch {
      setMediaNotice('Không thể bật Micro — vui lòng cấp quyền truy cập Micro trên trình duyệt.');
    }
  };

  // Toggle Camera
  const handleToggleCam = async () => {
    const stream = localStreamRef.current;
    if (stream && stream.getVideoTracks().length > 0) {
      const next = !camOn;
      stream.getVideoTracks().forEach((t) => {
        t.enabled = next;
      });
      setCamOn(next);
      syncMyState({ camOn: next });
      return;
    }
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      const [videoTrack] = camStream.getVideoTracks();
      if (!videoTrack) return;
      if (!localStreamRef.current) {
        localStreamRef.current = camStream;
      } else {
        localStreamRef.current.addTrack(videoTrack);
      }
      const combined = new MediaStream(localStreamRef.current.getTracks());
      localStreamRef.current = combined;
      setLocalStream(combined);

      pcsRef.current.forEach(async (pc, remoteId) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(videoTrack);
        } else {
          pc.addTrack(videoTrack, combined);
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await sendSignal(remoteId, 'offer', pc.localDescription);
          } catch {
            // ignore
          }
        }
      });

      setCamOn(true);
      setMediaNotice(null);
      syncMyState({ camOn: true });
    } catch {
      setMediaNotice('Không thể bật Camera — thiết bị không có camera hoặc chưa cấp quyền.');
    }
  };

  // Toggle Screen Share (getDisplayMedia)
  const stopScreenShare = useCallback(async () => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    setScreenSharing(false);

    const camTrack = localStreamRef.current?.getVideoTracks()[0] || null;
    pcsRef.current.forEach(async (pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) {
        await sender.replaceTrack(camTrack).catch(() => {});
      }
    });
    setLocalStream(localStreamRef.current ? new MediaStream(localStreamRef.current.getTracks()) : null);
    syncMyState({ screenSharing: false });
  }, [syncMyState]);

  const handleToggleScreenShare = async () => {
    if (screenSharing) {
      await stopScreenShare();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMediaNotice('Trình duyệt hiện tại chưa hỗ trợ chia sẻ màn hình.');
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const [screenTrack] = displayStream.getVideoTracks();
      if (!screenTrack) return;

      screenStreamRef.current = displayStream;
      screenTrack.onended = () => {
        stopScreenShare();
      };

      pcsRef.current.forEach(async (pc, remoteId) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(screenTrack).catch(() => {});
        } else {
          pc.addTrack(screenTrack, displayStream);
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await sendSignal(remoteId, 'offer', pc.localDescription);
          } catch {
            // ignore
          }
        }
      });

      setScreenSharing(true);
      setLocalStream(displayStream);
      setMediaNotice(null);
      syncMyState({ screenSharing: true });
    } catch {
      // User cancelled screen picker
    }
  };

  const handleToggleHand = () => {
    const next = !handRaised;
    setHandRaised(next);
    syncMyState({ handRaised: next });
  };

  const handleCopyInviteLink = async () => {
    const url = `${window.location.origin}/?meet=${encodeURIComponent(roomId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // fallback ignore
    }
  };

  const handleSendChat = async () => {
    if (!chatInput.trim()) return;
    setSendingChat(true);
    const ok = await onSendChannelMessage(chatInput.trim(), `HOP-${roomId.slice(-6).toUpperCase()}`);
    if (ok) setChatInput('');
    setSendingChat(false);
  };

  const formattedTime = useMemo(() => {
    const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
    const ss = String(elapsedSec % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }, [elapsedSec]);

  const remoteParticipants = useMemo(
    () => participants.filter((p) => p.peerId !== peerIdRef.current),
    [participants]
  );

  const allTiles = useMemo(
    () => [
      {
        peerId: peerIdRef.current,
        name: currentUserName,
        role: 'Đang phát từ thiết bị này',
        micOn,
        camOn,
        screenSharing,
        handRaised,
        stream: localStream,
        isLocal: true,
      },
      ...remoteParticipants.map((p) => ({
        peerId: p.peerId,
        name: p.name,
        role: p.role,
        micOn: p.micOn,
        camOn: p.camOn,
        screenSharing: p.screenSharing,
        handRaised: p.handRaised,
        stream: remoteStreams[p.peerId] || null,
        isLocal: false,
      })),
    ],
    [
      camOn,
      currentUserName,
      handRaised,
      localStream,
      micOn,
      remoteParticipants,
      remoteStreams,
      screenSharing,
    ]
  );

  const totalPeople = allTiles.length;
  const pinnedTile = pinnedPeerId ? allTiles.find((t) => t.peerId === pinnedPeerId) || null : null;

  // --- Minimized PiP Floating Bar ---
  if (minimized) {
    return (
      <div className="fixed bottom-4 right-4 z-50 flex w-80 items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-slate-100 shadow-lg">
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold">{roomName}</div>
          <div className="font-mono-num text-[11px] text-emerald-400">
            Đang họp · {totalPeople} người · {formattedTime}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleMic}
            className={`flex h-8 w-8 items-center justify-center rounded-lg ${
              micOn ? 'bg-slate-800 text-slate-100' : 'bg-rose-600 text-white'
            }`}
            title={micOn ? 'Tắt Micro' : 'Bật Micro'}
          >
            {micOn ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-slate-100 hover:bg-slate-700"
            title="Mở rộng phòng họp"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600 text-white hover:bg-rose-700"
            title="Rời cuộc họp"
          >
            <PhoneOff className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-slate-100"
      role="dialog"
      aria-modal="true"
      aria-label={`Phòng họp trực tuyến ${roomName}`}
    >
      {/* Top Meeting Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-emerald-400">
            <Video className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-semibold text-white">{roomName}</h2>
              <span className="font-mono-num text-xs text-emerald-400 tabular-nums">
                {formattedTime}
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              {transportLabel} · {totalPeople} thành viên trong phòng
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyInviteLink}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Đã sao chép link mời
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Sao chép link mời
              </>
            )}
          </button>

          {pinnedTile && (
            <button
              type="button"
              onClick={() => setPinnedPeerId(null)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs text-slate-200 hover:bg-slate-800"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Xem dạng Lưới
            </button>
          )}

          <button
            type="button"
            onClick={() => setMinimized(true)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
            title="Thu nhỏ để xem nghiệp vụ khác"
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {mediaNotice && (
        <div className="border-b border-amber-900/60 bg-amber-950/60 px-4 py-2 text-xs text-amber-200">
          {mediaNotice}
        </div>
      )}

      {/* Main Stage + Optional Side Drawer */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Floating Reactions */}
        {reactions.length > 0 && (
          <div className="pointer-events-none absolute bottom-4 left-4 z-20 flex flex-col gap-1.5">
            {reactions.map((rx) => (
              <div
                key={rx.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs text-white"
              >
                <span className="text-base">{rx.emoji}</span>
                <span>{rx.name}</span>
              </div>
            ))}
          </div>
        )}

        {/* Video Grid / Spotlight */}
        <div className="flex-1 overflow-y-auto p-4">
          {pinnedTile ? (
            <div className="grid h-full grid-cols-1 gap-3 lg:grid-cols-4">
              <div className="lg:col-span-3 min-h-[320px]">
                <VideoStreamTile
                  stream={pinnedTile.stream}
                  muted={pinnedTile.isLocal}
                  mirror={pinnedTile.isLocal}
                  name={pinnedTile.name}
                  role={pinnedTile.role}
                  micOn={pinnedTile.micOn}
                  camOn={pinnedTile.camOn}
                  screenSharing={pinnedTile.screenSharing}
                  handRaised={pinnedTile.handRaised}
                  isLocal={pinnedTile.isLocal}
                  isPinned
                  onPin={() => setPinnedPeerId(null)}
                />
              </div>
              <div className="flex flex-col gap-3 overflow-y-auto">
                {allTiles
                  .filter((t) => t.peerId !== pinnedTile.peerId)
                  .map((t) => (
                    <div key={t.peerId} className="h-44 shrink-0">
                      <VideoStreamTile
                        stream={t.stream}
                        muted={t.isLocal}
                        mirror={t.isLocal}
                        name={t.name}
                        role={t.role}
                        micOn={t.micOn}
                        camOn={t.camOn}
                        screenSharing={t.screenSharing}
                        handRaised={t.handRaised}
                        isLocal={t.isLocal}
                        onPin={() => setPinnedPeerId(t.peerId)}
                      />
                    </div>
                  ))}
              </div>
            </div>
          ) : (
            <div
              className={`grid h-full gap-3 ${
                totalPeople === 1
                  ? 'mx-auto max-w-3xl grid-cols-1'
                  : totalPeople === 2
                    ? 'grid-cols-1 md:grid-cols-2'
                    : totalPeople <= 4
                      ? 'grid-cols-1 sm:grid-cols-2'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {allTiles.map((t) => (
                <VideoStreamTile
                  key={t.peerId}
                  stream={t.stream}
                  muted={t.isLocal}
                  mirror={t.isLocal}
                  name={t.name}
                  role={t.role}
                  micOn={t.micOn}
                  camOn={t.camOn}
                  screenSharing={t.screenSharing}
                  handRaised={t.handRaised}
                  isLocal={t.isLocal}
                  onPin={() => setPinnedPeerId(t.peerId)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Right Side Panel (In-Call Chat / Participants) */}
        {sideTab !== 'none' && (
          <aside className="flex w-80 shrink-0 flex-col border-l border-slate-800 bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
              <div className="text-xs font-semibold text-white">
                {sideTab === 'chat'
                  ? `Trò chuyện kênh (${channelMessages.length})`
                  : `Thành viên tham dự (${totalPeople})`}
              </div>
              <button
                type="button"
                onClick={() => setSideTab('none')}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {sideTab === 'chat' ? (
              <>
                <div className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
                  {channelMessages.length === 0 ? (
                    <div className="py-8 text-center text-slate-400">
                      Tin nhắn gửi tại đây được lưu thẳng vào kênh Thảo luận nội bộ.
                    </div>
                  ) : (
                    channelMessages.slice(-40).map((m) => (
                      <div key={m.id} className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-semibold text-slate-100">{m.senderName}</span>
                          <span className="font-mono-num text-[10px] text-slate-500">
                            {new Date(m.createdAt).toLocaleTimeString('vi-VN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-slate-300">{m.content}</p>
                      </div>
                    ))
                  )}
                </div>
                <div className="border-t border-slate-800 p-2.5">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && chatInput.trim()) {
                          e.preventDefault();
                          handleSendChat();
                        }
                      }}
                      placeholder="Nhắn tin trong cuộc họp..."
                      className="h-8.5 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white placeholder:text-slate-500 focus:border-slate-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={sendingChat || !chatInput.trim()}
                      onClick={handleSendChat}
                      className="flex h-8.5 w-8.5 items-center justify-center rounded-lg bg-slate-100 text-slate-900 disabled:opacity-40"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 divide-y divide-slate-800 overflow-y-auto p-3 text-xs">
                {allTiles.map((t) => (
                  <div key={t.peerId} className="flex items-center justify-between py-2.5">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-100">
                        {t.name} {t.isLocal ? '(Bạn)' : ''}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {t.handRaised ? 'Đang giơ tay · ' : ''}
                        {t.screenSharing ? 'Đang chia sẻ màn hình' : t.role}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-400">
                      {t.micOn ? (
                        <Mic className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <MicOff className="h-3.5 w-3.5 text-rose-400" />
                      )}
                      {t.camOn ? (
                        <Video className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <VideoOff className="h-3.5 w-3.5 text-slate-500" />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Meeting Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-950 px-4 py-3">
        {/* Quick reactions */}
        <div className="hidden sm:flex items-center gap-1">
          <Smile className="mr-1 h-4 w-4 text-slate-500" />
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                pushReaction(`${currentUserName} (Bạn)`, emoji);
                syncMyState({ reaction: emoji });
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-sm hover:bg-slate-800"
              title={`Gửi biểu cảm ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>

        {/* Center primary call controls */}
        <div className="mx-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMic}
            className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              micOn
                ? 'border border-slate-700 bg-slate-900 text-white hover:bg-slate-800'
                : 'bg-rose-600 text-white hover:bg-rose-700'
            }`}
          >
            {micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            <span>{micOn ? 'Micro' : 'Đang tắt Mic'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleCam}
            className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              camOn
                ? 'border border-slate-700 bg-slate-900 text-white hover:bg-slate-800'
                : 'bg-rose-600 text-white hover:bg-rose-700'
            }`}
          >
            {camOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
            <span>{camOn ? 'Camera' : 'Đang tắt Cam'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleScreenShare}
            className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              screenSharing
                ? 'bg-sky-600 text-white hover:bg-sky-700'
                : 'border border-slate-700 bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            <MonitorUp className="h-4 w-4" />
            <span>{screenSharing ? 'Dừng chia sẻ' : 'Chia sẻ màn hình'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleHand}
            className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              handRaised
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'border border-slate-700 bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            <Hand className="h-4 w-4" />
            <span className="hidden md:inline">{handRaised ? 'Hạ tay' : 'Giơ tay'}</span>
          </button>

          <button
            type="button"
            onClick={onLeave}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700"
          >
            <PhoneOff className="h-4 w-4" />
            <span>Rời cuộc họp</span>
          </button>
        </div>

        {/* Right drawer toggles */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSideTab((t) => (t === 'people' ? 'none' : 'people'))}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium ${
              sideTab === 'people'
                ? 'border-slate-500 bg-slate-800 text-white'
                : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span className="font-mono-num">{totalPeople}</span>
          </button>
          <button
            type="button"
            onClick={() => setSideTab((t) => (t === 'chat' ? 'none' : 'chat'))}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium ${
              sideTab === 'chat'
                ? 'border-slate-500 bg-slate-800 text-white'
                : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Chat</span>
          </button>
        </div>
      </div>
    </div>
  );
};
