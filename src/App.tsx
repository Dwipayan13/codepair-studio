import React, { useEffect, useState } from 'react';
import { Code2, Users } from 'lucide-react';
import type { Language } from '../shared/types';
import { HomeView } from './components/HomeView';
import { InterviewRoom } from './components/InterviewRoom';

interface ParsedRoute {
  roomId: string;
  forceCandidate: boolean;
}

function parseRouteFromHash(hash: string): ParsedRoute | null {
  const m = hash.match(/^#\/room\/([A-Za-z0-9_-]+)(?:\?(.*))?/);
  if (!m) return null;
  const params = new URLSearchParams(m[2] ?? '');
  return {
    roomId: m[1].toUpperCase(),
    forceCandidate: params.get('as') === 'candidate',
  };
}

function getOrCreateCandidateId(roomId: string): string {
  const storageKey = `codepair:cid:${roomId.toUpperCase()}`;
  try {
    const existing = sessionStorage.getItem(storageKey);
    if (existing) return existing;
    const generated = `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    sessionStorage.setItem(storageKey, generated);
    return generated;
  } catch {
    return `c-${Math.random().toString(36).slice(2, 9)}`;
  }
}

function getStoredKey(roomId: string): string | null {
  try {
    return localStorage.getItem(`codepair:key:${roomId.toUpperCase()}`);
  } catch {
    return null;
  }
}

function setStoredKey(roomId: string, key: string): void {
  try {
    localStorage.setItem(`codepair:key:${roomId.toUpperCase()}`, key);
  } catch {
    // ignore storage quota errors
  }
}

function getStoredName(): string {
  try {
    return localStorage.getItem('codepair:name') || '';
  } catch {
    return '';
  }
}

function setStoredName(name: string): void {
  try {
    localStorage.setItem('codepair:name', name);
  } catch {
    // ignore
  }
}

export default function App() {
  const [route, setRoute] = useState<ParsedRoute | null>(() =>
    parseRouteFromHash(window.location.hash)
  );
  const roomId = route?.roomId ?? null;
  const forceCandidate = route?.forceCandidate ?? false;
  const [userName, setUserName] = useState<string>(() => getStoredName());
  const [pendingRoomId, setPendingRoomId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState<string>(() => getStoredName() || 'Candidate');

  useEffect(() => {
    const onHash = () => {
      const next = parseRouteFromHash(window.location.hash);
      setRoute(next);
      if (next && (next.forceCandidate || !getStoredName())) {
        setPendingRoomId(next.forceCandidate ? next.roomId : null);
        if (next.forceCandidate) setNameInput('Candidate');
      }
    };
    window.addEventListener('hashchange', onHash);
    if (route && (route.forceCandidate || (!getStoredName() && !getStoredKey(route.roomId)))) {
      setPendingRoomId(route.roomId);
      if (route.forceCandidate) setNameInput('Candidate');
    }
    return () => window.removeEventListener('hashchange', onHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const navigateRoom = (id: string) => {
    window.location.hash = `#/room/${id}`;
    setRoute({ roomId: id, forceCandidate: false });
  };

  const navigateHome = () => {
    window.location.hash = '';
    setRoute(null);
    setPendingRoomId(null);
  };

  const handleCreateRoom = async (payload: {
    title: string;
    candidateName: string;
    interviewerName: string;
    problemId: string;
    language: Language;
    durationMin: number;
  }) => {
    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return;
    const data = await res.json();
    const id = data.room.id as string;
    setStoredKey(id, data.interviewerKey);
    setStoredName(payload.interviewerName);
    setUserName(payload.interviewerName);
    setPendingRoomId(null);
    navigateRoom(id);
  };

  const handleJoinRoom = (code: string, name: string) => {
    setStoredName(name);
    setUserName(name);
    setPendingRoomId(null);
    navigateRoom(code);
  };

  const handleOpenRoom = (id: string) => {
    const fallbackName = getStoredName() || 'Dwipayan';
    setUserName(fallbackName);
    setPendingRoomId(null);
    navigateRoom(id);
  };

  const confirmJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingRoomId) return;
    const clean = nameInput.trim() || 'Candidate';
    setStoredName(clean);
    setUserName(clean);
    setPendingRoomId(null);
  };

  if (roomId && pendingRoomId === roomId) {
    return (
      <div className="join-gate">
        <form onSubmit={confirmJoin} className="join-gate-card">
          <div className="brand" style={{ justifyContent: 'center', marginBottom: 14 }}>
            <div className="brand-icon">
              <Code2 size={18} />
            </div>
            <span className="brand-name">CodePair</span>
            <span className="brand-tag">Studio</span>
          </div>
          <h2>Join Interview Room</h2>
          <p>
            You were invited to room <span className="room-code">{roomId}</span>.
          </p>
          <label className="field">
            <span>Display Name</span>
            <input
              type="text"
              className="input"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              autoFocus
              required
            />
          </label>
          <button type="submit" className="btn primary lg" style={{ width: '100%' }}>
            <Users size={15} />
            Enter Room as Candidate
          </button>
          <button
            type="button"
            className="btn sm"
            style={{ width: '100%', marginTop: 8 }}
            onClick={navigateHome}
          >
            Back to Home
          </button>
        </form>
      </div>
    );
  }

  if (roomId) {
    const effectiveKey = forceCandidate ? null : getStoredKey(roomId);
    const candidateId = effectiveKey ? null : getOrCreateCandidateId(roomId);
    return (
      <InterviewRoom
        roomId={roomId}
        userName={forceCandidate ? (nameInput.trim() || 'Candidate') : (userName || 'Guest')}
        interviewerKey={effectiveKey}
        candidateId={candidateId}
        onExit={navigateHome}
      />
    );
  }

  return (
    <HomeView
      onCreateRoom={handleCreateRoom}
      onJoinRoom={handleJoinRoom}
      onOpenRoom={handleOpenRoom}
    />
  );
}
