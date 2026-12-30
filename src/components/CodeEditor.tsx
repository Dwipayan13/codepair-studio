import React, { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { java } from '@codemirror/lang-java';
import { python } from '@codemirror/lang-python';
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import type { Language } from '../../shared/types';

interface CodeEditorProps {
  value: string;
  language: Language;
  fontSize?: number;
  wordWrap?: boolean;
  onChange: (nextCode: string) => void;
  onRunShortcut?: () => void;
}

const customTheme = EditorView.theme({
  '&': {
    height: '100%',
    fontSize: '13.5px',
    backgroundColor: '#0b1019',
  },
  '.cm-scroller': {
    fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    lineHeight: '1.6',
    overflow: 'auto',
  },
  '.cm-gutters': {
    backgroundColor: '#090d14',
    color: '#475569',
    borderRight: '1px solid rgba(148,163,184,0.12)',
  },
  '.cm-activeLine': {
    backgroundColor: 'rgba(56, 189, 248, 0.06)',
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    color: '#93c5fd',
  },
  '.cm-cursor': {
    borderLeftColor: '#38bdf8',
    borderLeftWidth: '2px',
  },
});

function getLanguageExt(lang: Language) {
  if (lang === 'java') return java();
  if (lang === 'python') return python();
  return javascript({ typescript: false });
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  value,
  language,
  fontSize = 13.5,
  wordWrap = false,
  onChange,
  onRunShortcut,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRunShortcut);
  const suppressRef = useRef(false);

  onChangeRef.current = onChange;
  onRunRef.current = onRunShortcut;

  // Recreate EditorView when language changes for clean grammar switching
  useEffect(() => {
    if (!hostRef.current) return;

    const startState = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        getLanguageExt(language),
        oneDark,
        customTheme,
        EditorView.theme({
          '&': { fontSize: `${fontSize}px` },
        }),
        ...(wordWrap ? [EditorView.lineWrapping] : []),
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              onRunRef.current?.();
              return true;
            },
          },
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !suppressRef.current) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({
      state: startState,
      parent: hostRef.current,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, fontSize, wordWrap]);

  // Apply external/remote updates cleanly without resetting cursor position
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      suppressRef.current = true;
      const anchor = Math.min(view.state.selection.main.anchor, value.length);
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
        selection: { anchor },
      });
      suppressRef.current = false;
    }
  }, [value]);

  return <div ref={hostRef} className="cm-host" />;
};
