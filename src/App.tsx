import React, { useEffect, useState } from 'react';
import { Code2, Users } from 'lucide-react';
import type { Language } from '../shared/types';
import { HomeView } from './components/HomeView';
import { InterviewRoom } from './components/InterviewRoom';

function parseRoomIdFromHash(hash: string): string | null {
  const m = hash.match(/^#\/room\/([A-Za-z0-9_-]+)/);
  return m ? m[1].toUpperCase() : null;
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
  const [roomId, setRoomId] = useState<string | null>(() =>
    parseRoomIdFromHash(window.location.hash)
  );
  const [userName, setUserName] = useState<string>(() => getStoredName());
  const [pendingRoomId, setPendingRoomId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState<string>(() => getStoredName() || 'Candidate');

  useEffect(() => {
    const onHash = () => {
      const id = parseRoomIdFromHash(window.location.hash);
      setRoomId(id);
      if (id && !getStoredName()) {
        setPendingRoomId(id);
      }
    };
    window.addEventListener('hashchange', onHash);
    if (roomId && !getStoredName() && !getStoredKey(roomId)) {
      setPendingRoomId(roomId);
    }
    return () => window.removeEventListener('hashchange', onHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const navigateRoom = (id: string) => {
    window.location.hash = `#/room/${id}`;
    setRoomId(id);
  };

  const navigateHome = () => {
    window.location.hash = '';
    setRoomId(null);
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
    return (
      <InterviewRoom
        roomId={roomId}
        userName={userName || 'Guest'}
        interviewerKey={getStoredKey(roomId)}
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
