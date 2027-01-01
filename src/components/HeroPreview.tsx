import React, { useEffect, useState } from 'react';
import { Activity, Bot, CheckCircle2, Code2, Play } from 'lucide-react';

type PreviewTab = 'code' | 'sort' | 'ai';

const INITIAL_BARS = [42, 18, 68, 29, 55, 14, 61];

export const HeroPreview: React.FC<{
  onStartPractice: () => void;
  onOpenVisualizer: () => void;
  onOpenAi: () => void;
}> = ({ onStartPractice, onOpenVisualizer, onOpenAi }) => {
  const [tab, setTab] = useState<PreviewTab>('code');
  const [bars, setBars] = useState<number[]>(INITIAL_BARS);
  const [sortDone, setSortDone] = useState(false);

  // Subtle live sorting step animation when user switches to Sort preview
  useEffect(() => {
    if (tab !== 'sort' || sortDone) return;
    const t = window.setTimeout(() => {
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
        if (!swapped) setSortDone(true);
        return next;
      });
    }, 340);
    return () => window.clearTimeout(t);
  }, [tab, bars, sortDone]);

  return (
    <div className="v3-preview-card" aria-label="Interactive product preview">
      <div className="v3-preview-tabs">
        <div style={{ display: 'flex', gap: 4 }}>
          <button type="button" className={`v3-preview-tab-btn ${tab === 'code' ? 'active' : ''}`} onClick={() => setTab('code')}>
            <Code2 size={12} style={{ verticalAlign: -2, marginRight: 4 }} /> Code
          </button>
          <button
            type="button"
            className={`v3-preview-tab-btn ${tab === 'sort' ? 'active' : ''}`}
            onClick={() => {
              setBars(INITIAL_BARS);
              setSortDone(false);
              setTab('sort');
            }}
          >
            <Activity size={12} style={{ verticalAlign: -2, marginRight: 4 }} /> Visualizer
          </button>
          <button type="button" className={`v3-preview-tab-btn ${tab === 'ai' ? 'active' : ''}`} onClick={() => setTab('ai')}>
            <Bot size={12} style={{ verticalAlign: -2, marginRight: 4 }} /> AI Interview
          </button>
        </div>
        <span style={{ fontSize: 11, color: 'var(--dim)', fontWeight: 600 }}>Interactive Preview</span>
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
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, color: '#10b981', fontWeight: 600 }}>
                <CheckCircle2 size={14} /> Sample test: twoSum([2,7,11,15], 9) → [0, 1]
              </span>
              <button type="button" className="btn primary sm" onClick={onStartPractice}>
                <Play size={12} /> Try in Editor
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
                  style={{ height: `${Math.round((v / 70) * 108)}px` }}
                  title={`Value: ${v}`}
                />
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                {sortDone ? 'Sorted! Explore 70+ DSA & CS visualizers.' : 'Sorting live step-by-step…'}
              </span>
              <button type="button" className="btn primary sm" onClick={onOpenVisualizer}>
                Open Visualizer
              </button>
            </div>
          </>
        )}

        {tab === 'ai' && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
              <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                <strong style={{ color: 'var(--accent)', fontSize: 11.5 }}>INTERVIEWER · TECHNICAL DSA</strong>
                <p style={{ margin: '4px 0 0', color: 'var(--text)' }}>
                  How would you reduce Two Sum from O(n²) to O(n) time?
                </p>
              </div>
              <div style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(129,140,248,0.1)', border: '1px solid rgba(129,140,248,0.28)' }}>
                <strong style={{ fontSize: 11.5, color: 'var(--muted)' }}>CANDIDATE</strong>
                <p style={{ margin: '4px 0 0', color: 'var(--text)' }}>
                  Store each visited number in a hash map so we look up the complement in O(1).
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>8 modes + Voice STT/TTS &amp; STAR Coach.</span>
              <button type="button" className="btn primary sm" onClick={onOpenAi}>
                Start AI Interview
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
