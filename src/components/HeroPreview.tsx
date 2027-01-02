import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  ChevronRight,
  Code2,
  Pause,
  Play,
  RotateCcw,
  Users,
} from 'lucide-react';

type PreviewTab = 'code' | 'sort' | 'ai' | 'interview';

const SORT_EXAMPLES = [
  [42, 18, 68, 29, 55, 14, 61],
  [58, 12, 47, 65, 22, 36, 9],
  [70, 56, 44, 38, 25, 18, 10],
];

const SAMPLE_TESTS = [
  { input: 'twoSum([2,7,11,15], 9)', expected: '[0, 1]' },
  { input: 'twoSum([3,2,4], 6)', expected: '[1, 2]' },
  { input: 'twoSum([3,3], 6)', expected: '[0, 1]' },
];

export const HeroPreview: React.FC<{
  defaultTab?: PreviewTab;
  showInterviewTab?: boolean;
  onStartPractice: () => void;
  onOpenVisualizer: () => void;
  onOpenAi: () => void;
  onOpenCreateHub?: () => void;
}> = ({
  defaultTab = 'code',
  showInterviewTab = true,
  onStartPractice,
  onOpenVisualizer,
  onOpenAi,
  onOpenCreateHub,
}) => {
  const [tab, setTab] = useState<PreviewTab>(defaultTab);
  const [exampleIdx, setExampleIdx] = useState(0);
  const [bars, setBars] = useState<number[]>(SORT_EXAMPLES[0]);
  const [sorting, setSorting] = useState(false);
  const [sortDone, setSortDone] = useState(false);
  const [runStep, setRunStep] = useState<number>(0); // 0=idle, 1..3=animating, 4=done
  const [demoSec, setDemoSec] = useState(24 * 60 + 18);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  // One-step sorting helper
  const stepSort = () => {
    setBars((prev) => {
      const next = prev.slice();
      let swapped = false;
      for (let i = 0; i < next.length - 1; i++) {
        if (next[i] > next[i + 1]) {
          [next[i], next[i + 1]] = [next[i + 1], next[i]];
          swapped = true;
          break;
        }
      }
      if (!swapped) {
        setSortDone(true);
        setSorting(false);
      }
      return next;
    });
  };

  useEffect(() => {
    if (tab !== 'sort' || !sorting || sortDone) return;
    const t = window.setTimeout(stepSort, 300);
    return () => window.clearTimeout(t);
  }, [tab, sorting, bars, sortDone]);

  // Code test runner micro-animation (deterministic sample demonstration)
  useEffect(() => {
    if (runStep === 0 || runStep >= 4) return;
    const t = window.setTimeout(() => setRunStep((s) => s + 1), 240);
    return () => window.clearTimeout(t);
  }, [runStep]);

  // Demo interview timer countdown when viewing sample room preview
  useEffect(() => {
    if (tab !== 'interview') return;
    const id = window.setInterval(() => {
      setDemoSec((s) => (s > 0 ? s - 1 : 24 * 60 + 18));
    }, 1000);
    return () => window.clearInterval(id);
  }, [tab]);

  const cycleExample = () => {
    const nextIdx = (exampleIdx + 1) % SORT_EXAMPLES.length;
    setExampleIdx(nextIdx);
    setBars(SORT_EXAMPLES[nextIdx]);
    setSortDone(false);
    setSorting(false);
  };

  const mm = String(Math.floor(demoSec / 60)).padStart(2, '0');
  const ss = String(demoSec % 60).padStart(2, '0');

  return (
    <div className="v3-preview-card" aria-label="Interactive product preview">
      <div className="v3-preview-tabs">
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`v3-preview-tab-btn ${tab === 'code' ? 'active' : ''}`}
            onClick={() => setTab('code')}
          >
            <Code2 size={12} style={{ verticalAlign: -2, marginRight: 4 }} /> Code
          </button>
          <button
            type="button"
            className={`v3-preview-tab-btn ${tab === 'sort' ? 'active' : ''}`}
            onClick={() => {
              setTab('sort');
              if (!sortDone) setSorting(true);
            }}
          >
            <Activity size={12} style={{ verticalAlign: -2, marginRight: 4 }} /> Visualizer
          </button>
          <button
            type="button"
            className={`v3-preview-tab-btn ${tab === 'ai' ? 'active' : ''}`}
            onClick={() => setTab('ai')}
          >
            <Bot size={12} style={{ verticalAlign: -2, marginRight: 4 }} /> AI Interview
          </button>
          {showInterviewTab && (
            <button
              type="button"
              className={`v3-preview-tab-btn ${tab === 'interview' ? 'active' : ''}`}
              onClick={() => setTab('interview')}
            >
              <Users size={12} style={{ verticalAlign: -2, marginRight: 4 }} /> Interview
            </button>
          )}
        </div>
        <span style={{ fontSize: 10.5, color: 'var(--dim)', fontWeight: 600 }}>Sample Demo</span>
      </div>

      <div className="v3-preview-body">
        {tab === 'code' && (
          <>
            <pre className="v3-preview-code">{`function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) return [seen.get(need), i];
    seen.set(nums[i], i);
  }
}`}</pre>
            {runStep > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                {SAMPLE_TESTS.map((t, i) => {
                  const passed = runStep > i + 1 || runStep === 4;
                  return (
                    <div
                      key={t.input}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '4px 9px',
                        borderRadius: 7,
                        background: passed ? 'rgba(16,185,129,0.1)' : 'var(--surface-2)',
                        border: `1px solid ${passed ? 'rgba(16,185,129,0.35)' : 'var(--border)'}`,
                      }}
                    >
                      <code style={{ fontSize: 11.5 }}>{t.input} → {t.expected}</code>
                      <strong style={{ color: passed ? '#10b981' : 'var(--muted)', fontSize: 11 }}>
                        {passed ? 'PASS' : 'RUNNING…'}
                      </strong>
                    </div>
                  );
                })}
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="btn sm"
                onClick={() => setRunStep(1)}
              >
                <Play size={12} /> {runStep === 4 ? 'Run Again' : 'Run Example'}
              </button>
              <button type="button" className="btn primary sm" onClick={onStartPractice}>
                Open in Editor
              </button>
            </div>
          </>
        )}

        {tab === 'sort' && (
          <>
            <div className="v3-preview-bars">
              {bars.map((v, i) => (
                <div
                  key={i}
                  className={`v3-preview-bar ${sortDone ? 'sorted' : ''}`}
                  style={{ height: `${Math.round((v / 72) * 104)}px` }}
                  title={`Value: ${v}`}
                />
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => (sortDone ? (setBars(SORT_EXAMPLES[exampleIdx]), setSortDone(false), setSorting(true)) : setSorting((v) => !v))}
                >
                  {sorting ? <Pause size={12} /> : sortDone ? <RotateCcw size={12} /> : <Play size={12} />}
                  {sorting ? 'Pause' : sortDone ? 'Replay' : 'Play'}
                </button>
                <button type="button" className="btn sm" onClick={stepSort} disabled={sortDone}>
                  Next Step <ChevronRight size={12} />
                </button>
                <button type="button" className="btn sm" onClick={cycleExample}>
                  Change Example
                </button>
              </div>
              <button type="button" className="btn primary sm" onClick={onOpenVisualizer}>
                Open Visualizer
              </button>
            </div>
          </>
        )}

        {tab === 'ai' && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.05em', color: 'var(--dim)' }}>
                SAMPLE CONVERSATION · TECHNICAL DSA
              </div>
              <div style={{ padding: '9px 12px', borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                <strong style={{ color: 'var(--accent)', fontSize: 11 }}>AI INTERVIEWER</strong>
                <p style={{ margin: '3px 0 0', color: 'var(--text)' }}>
                  How would you reduce Two Sum from O(n²) to O(n) time?
                </p>
              </div>
              <div style={{ padding: '9px 12px', borderRadius: 10, background: 'rgba(129,140,248,0.1)', border: '1px solid rgba(129,140,248,0.28)' }}>
                <strong style={{ fontSize: 11, color: 'var(--muted)' }}>CANDIDATE</strong>
                <p style={{ margin: '3px 0 0', color: 'var(--text)' }}>
                  Store each visited number in a hash map so we look up the complement in O(1).
                </p>
              </div>
              <div style={{ padding: '7px 11px', borderRadius: 9, background: 'rgba(16,185,129,0.09)', border: '1px solid rgba(16,185,129,0.28)', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <CheckCircle2 size={13} color="#10b981" />
                <span><strong>Feedback:</strong> Clear O(n) tradeoff — mention duplicate edge cases next.</span>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--muted)' }}>8 interview modes + Voice &amp; STAR Coach.</span>
              <button type="button" className="btn primary sm" onClick={onOpenAi}>
                Start AI Interview
              </button>
            </div>
          </>
        )}

        {tab === 'interview' && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.05em', color: 'var(--dim)' }}>
                  SAMPLE ROOM PREVIEW
                </span>
                <span className="lang-pill mono" style={{ fontSize: 11 }}>{mm}:{ss} left</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div style={{ padding: 10, borderRadius: 9, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>Candidate A</div>
                  <strong style={{ display: 'block', margin: '3px 0' }}>Longest Substring</strong>
                  <span style={{ fontSize: 11.5, color: '#10b981', fontWeight: 600 }}>3/4 tests passing</span>
                </div>
                <div style={{ padding: 10, borderRadius: 9, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>Candidate B</div>
                  <strong style={{ display: 'block', margin: '3px 0' }}>LRU Cache</strong>
                  <span style={{ fontSize: 11.5, color: '#f59e0b', fontWeight: 600 }}>Draft saved</span>
                </div>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                Each candidate works in an isolated workspace with live host switching and auto-submit on timeout.
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--muted)' }}>Demo only — no room created.</span>
              <button type="button" className="btn primary sm" onClick={() => onOpenCreateHub?.()}>
                Open Creation Center
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
