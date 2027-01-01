import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../App';

interface ThemeToggleProps {
  theme: ThemeMode;
  onCycleTheme: () => void;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ theme, onCycleTheme }) => {
  const Icon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor;
  return (
    <button
      type="button"
      className="icon-pill"
      onClick={onCycleTheme}
      title={`Theme: ${theme} (click to switch)`}
      aria-label={`Switch theme (current: ${theme})`}
    >
      <Icon size={15} />
    </button>
  );
};
