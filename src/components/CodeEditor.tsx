import React, { useEffect, useRef } from 'react';
import { EditorState, StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, WidgetType, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { java } from '@codemirror/lang-java';
import { python } from '@codemirror/lang-python';
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import type { Language } from '../../shared/types';

export interface RemoteCursorInfo {
  socketId: string;
  author: string;
  color: string;
  line: number;
  col: number;
  offset: number;
}

interface CodeEditorProps {
  value: string;
  language: Language;
  fontSize?: number;
  wordWrap?: boolean;
  readOnly?: boolean;
  remoteCursors?: RemoteCursorInfo[];
  onChange: (nextCode: string) => void;
  onCursorMove?: (pos: { line: number; col: number; offset: number }) => void;
  onRunShortcut?: () => void;
}

class RemoteCursorWidget extends WidgetType {
  constructor(
    readonly author: string,
    readonly color: string
  ) {
    super();
  }
  eq(other: RemoteCursorWidget) {
    return other.author === this.author && other.color === this.color;
  }
  toDOM() {
    const wrap = document.createElement('span');
    wrap.className = 'cm-remote-cursor';
    wrap.style.borderLeftColor = this.color;
    const tag = document.createElement('span');
    tag.className = 'cm-remote-cursor-tag';
    tag.style.backgroundColor = this.color;
    tag.textContent = this.author;
    wrap.appendChild(tag);
    return wrap;
  }
  ignoreEvent() {
    return true;
  }
}

const setRemoteCursorsEffect = StateEffect.define<RemoteCursorInfo[]>();

const remoteCursorsField = StateField.define<ReturnType<typeof Decoration.set>>({
  create() {
    return Decoration.none;
  },
  update(decos, tr) {
    let next = decos.map(tr.changes);
    for (const e of tr.effects) {
      if (e.is(setRemoteCursorsEffect)) {
        const docLen = tr.state.doc.length;
        const widgets = e.value
          .filter((c) => c.offset >= 0)
          .sort((a, b) => a.offset - b.offset)
          .map((c) =>
            Decoration.widget({
              widget: new RemoteCursorWidget(c.author, c.color),
              side: 1,
            }).range(Math.min(c.offset, docLen))
          );
        next = Decoration.set(widgets, true);
      }
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});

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
  readOnly = false,
  remoteCursors = [],
  onChange,
  onCursorMove,
  onRunShortcut,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onCursorRef = useRef(onCursorMove);
  const onRunRef = useRef(onRunShortcut);
  const suppressRef = useRef(false);

  onChangeRef.current = onChange;
  onCursorRef.current = onCursorMove;
  onRunRef.current = onRunShortcut;

  useEffect(() => {
    if (!hostRef.current) return;

    const startState = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        getLanguageExt(language),
        oneDark,
        customTheme,
        remoteCursorsField,
        EditorView.theme({
          '&': { fontSize: `${fontSize}px` },
        }),
        ...(readOnly ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : []),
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
          if (update.selectionSet && onCursorRef.current) {
            const head = update.state.selection.main.head;
            const lineObj = update.state.doc.lineAt(head);
            onCursorRef.current({
              line: lineObj.number,
              col: head - lineObj.from + 1,
              offset: head,
            });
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
  }, [language, fontSize, wordWrap, readOnly]);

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

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: setRemoteCursorsEffect.of(remoteCursors),
    });
  }, [remoteCursors]);

  return <div ref={hostRef} className="cm-host" />;
};
