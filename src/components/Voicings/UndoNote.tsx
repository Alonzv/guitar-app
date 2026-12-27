import { useEffect, useLayoutEffect, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { T } from '../../theme';
import { useLang } from '../../contexts/LanguageContext';

const SHOWN_MS = 5000;

/** What was just done, with a way back. It floats at the bottom, under the
 *  middle of `over`, moves nothing, lets a touch through to what is under it, and leaves by itself. ⌘Z works on it too. */
export function UndoNote({ over, onUndo, onGone, children }: { over: RefObject<HTMLElement | null>; onUndo: () => void; onGone: () => void; children: ReactNode }) {
  const { lang, rtl } = useLang();
  const [x, setX] = useState<number | null>(null);
  useLayoutEffect(() => {
    const look = () => { const r = over.current?.getBoundingClientRect(); if (r) setX(r.left + r.width / 2); };
    look();
    window.addEventListener('resize', look);
    return () => window.removeEventListener('resize', look);
  }, [over]);
  useEffect(() => { const t = setTimeout(onGone, SHOWN_MS); return () => clearTimeout(t); }, [onGone]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      e.preventDefault(); e.stopImmediatePropagation(); onUndo();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onUndo]);

  return createPortal(
    <div role="status" dir={rtl ? 'rtl' : 'ltr'} style={{ position: 'fixed', left: x ?? '50%', bottom: 'calc(20px + env(safe-area-inset-bottom))', transform: 'translateX(-50%)', zIndex: 9500, pointerEvents: 'none', fontFamily: 'var(--gc-font)' }}>
      <div className="lg su-in" style={{ display: 'flex', alignItems: 'center', height: 48, borderRadius: 24, paddingInline: '20px 6px', background: 'rgba(44,44,48,0.92)', color: T.text, fontSize: 15, fontWeight: 500, whiteSpace: 'nowrap' }}>
        <span>{children}</span>
        <button onClick={onUndo} className="gc-no-bar" style={{ pointerEvents: 'auto', height: 44, padding: '0 14px', borderRadius: 22, fontSize: 15, fontWeight: 600, color: T.tintLabel }}>{lang === 'he' ? 'ביטול' : 'Undo'}</button>
      </div>
    </div>,
    document.body,
  );
}
