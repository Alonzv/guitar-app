import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { drawnAt } from '../components/Transit/useFit';
import { pickUp } from './pickUp';

// ── Drag onto a tab ──────────────────────────────────────────────────────────
// A card carried to another tab of the same tool and let go there. While one is up
// the tabs stay on the screen however far the page is scrolled, and the tab
// that takes it lights up. Let go anywhere else, the card goes back.

/** How near the tab still counts, in px: a finger covers what it points at. */
const NEAR = 26;

interface Carry { i: number; dx: number; dy: number; at: string; over: boolean }

export function useDragToTab(tab: string, onDrop: (i: number) => void) {
  const [carry, setCarry] = useState<Carry | null>(null);
  /** The card just dropped: it is back in its place at once, it does not fly there. */
  const [landed, setLanded] = useState<number | null>(null);
  const finish = useRef<(() => void) | null>(null);
  const swallowClick = useRef(false);
  useEffect(() => () => finish.current?.(), []);

  const start = (e: PointerEvent<HTMLElement>, i: number) => {
    if (e.button !== 0 || !e.isPrimary || finish.current) return;
    const el = e.currentTarget, button = document.querySelector<HTMLElement>(`.su-seg > [data-sub="${tab}"]`), bar = button?.parentElement;
    if (!button || !bar) return;
    swallowClick.current = false;
    const drawn = drawnAt(el), x0 = e.clientX, y0 = e.clientY, box = el.getBoundingClientRect();
    const at = `${(x0 - box.left) / drawn}px ${(y0 - box.top) / drawn}px`;
    let over = false;
    setLanded(null);
    finish.current = pickUp(e, {
      lift: () => { swallowClick.current = true; bar.dataset.drag = ''; button.dataset.drop = 'ready'; },
      move: (x, y) => {
        const t = button.getBoundingClientRect();
        const was = over;
        over = x > t.left - NEAR && x < t.right + NEAR && y > t.top - NEAR && y < t.bottom + NEAR;
        if (over !== was) { button.dataset.drop = over ? 'over' : 'ready'; if (over) navigator.vibrate?.(8); }
        setCarry({ i, dx: (x - x0) / drawn, dy: (y - y0) / drawn, at, over });
      },
      end: dropped => {
        finish.current = null;
        delete bar.dataset.drag; delete button.dataset.drop;
        window.setTimeout(() => { swallowClick.current = false; }, 60);   // the drop's own click has passed
        setCarry(null);
        if (dropped && over) { setLanded(i); onDrop(i); }
      },
    });
  };

  const card = (i: number) => {
    const up = carry?.i === i ? carry : null;
    const style: CSSProperties = {
      touchAction: 'manipulation', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', position: 'relative',
      transition: landed === i ? 'none' : 'translate 220ms ease, scale 160ms ease',
      ...(up && {
        translate: `${up.dx}px ${up.dy}px`, scale: up.over ? '0.45' : '0.9', transformOrigin: up.at, transition: 'scale 160ms ease',
        zIndex: 2, cursor: 'grabbing', opacity: up.over ? 0.8 : 1,
      }),
    };
    return {
      style,
      onPointerDown: (e: PointerEvent<HTMLElement>) => start(e, i),
      onClickCapture: (e: MouseEvent) => { if (swallowClick.current) { swallowClick.current = false; e.stopPropagation(); e.preventDefault(); } },
      onContextMenu: (e: MouseEvent) => { if (finish.current) e.preventDefault(); },
    };
  };
  return { card, carrying: carry?.i ?? null };
}
