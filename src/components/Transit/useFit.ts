import { useLayoutEffect, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { windowShell } from '../../hooks/useIsDesktop';

// ── Fit to the window ────────────────────────────────────────────────────────
// A tool is always whole in its window: it is laid out in as much room as it
// needs and drawn smaller (or, in a big window, larger) to match. Nothing is
// dropped and nothing scrolls. Only what has no end — a long tab, a full
// library — stops shrinking while it can still be read, and scrolls from there.

const ROOM = { w: 1000, h: 760 };   // where a tool is drawn at its own size
const MOST = 1.5;
/** Smallest drawing before the wheel takes over. */
const LEAST = 0.4, LEAST_ENDLESS = 0.55;

const grown = (w: number, h: number) => Math.max(1, Math.min(MOST, w / ROOM.w, h / ROOM.h));

/** Sizes a line-wrapping tool steps through, of the largest one. */
const STEPS = [1, 0.88, 0.77, 0.67, 0.58, 0.5, 0.43, 0.37];
/** Marks the element whose width breaks the lines, and tells it to look again. */
const LINES = 'data-fit-lines';

/** The width a tool breaks its lines by. Inside useFit it answers at once, so
 *  the tool can be tried at several sizes before anything is painted. */
export function useLineWidth(start: number): [width: number, box: (el: HTMLElement | null) => void] {
  const [width, setWidth] = useState(start);
  const [el, box] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!el) return;
    // An element on its way out has no width: keep the last one.
    const look = () => { const s = getComputedStyle(el), w = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); if (w > 0) setWidth(w); };
    const now = () => flushSync(look);
    const watch = new ResizeObserver(look);
    el.setAttribute(LINES, '');
    el.addEventListener(LINES, now);
    watch.observe(el);
    return () => { el.removeEventListener(LINES, now); watch.disconnect(); };
  }, [el]);
  return [width, box];
}

interface Options {
  /** What is shown; a change measures again before the first paint. */
  view: string;
  /** A document with no fixed length. */
  endless?: boolean;
  /** Lays its lines out by width in code, so it can't be tried at many sizes at
   *  once: it is told to break them again for each (see useLineWidth). */
  lines?: boolean;
}

/** Fits `page` (which holds `scroller`, which holds `content`) into `frame`. */
export function useFit(frame: RefObject<HTMLElement | null>, page: RefObject<HTMLElement | null>, scroller: RefObject<HTMLElement | null>, content: RefObject<HTMLElement | null>, { view, endless, lines }: Options) {
  useLayoutEffect(() => {
    const f = frame.current, p = page.current, s = scroller.current, c = content.current;
    if (!f || !p || !s || !c) return;
    const least = endless || lines ? LEAST_ENDLESS : LEAST;
    let seen = '', queued = 0, gone = false;

    const draw = (z: number) => {
      p.style.width = `${f.clientWidth / z}px`;
      p.style.height = `${f.clientHeight / z}px`;
      p.style.transform = z === 1 ? '' : `scale(${z})`;
    };
    const fits = (sideways: HTMLElement[]) =>
      c.offsetHeight <= s.clientHeight + 1 && s.scrollWidth <= s.clientWidth + 1 && p.scrollWidth <= p.clientWidth + 1
      && sideways.every(el => el.scrollWidth <= el.clientWidth + 2);

    const measure = () => {
      const W = f.clientWidth, H = f.clientHeight;
      if (!W || !H) return;
      const now = () => `${f.clientWidth}x${f.clientHeight}:${c.offsetWidth}x${c.offsetHeight}`;
      const top = grown(W, H);

      if (now() === seen) return;

      if (lines) {
        // Its lines break again at every size tried, there and then.
        const whole = (z: number) => {
          draw(z);
          c.querySelectorAll(`[${LINES}]`).forEach(el => el.dispatchEvent(new Event(LINES)));
          return c.offsetHeight <= s.clientHeight + 1 && s.scrollWidth <= s.clientWidth + 1;
        };
        let lo = -1, hi = STEPS.length;   // STEPS[lo] is too big, STEPS[hi] fits
        while (hi - lo > 1) {
          const mid = lo < 0 && hi === STEPS.length ? 0 : (lo + hi) >> 1;
          if (whole(STEPS[mid] * top)) hi = mid; else lo = mid;
        }
        whole(hi < STEPS.length ? STEPS[hi] * top : LEAST_ENDLESS);
        seen = now();
        return;
      }


      const sideways = [...c.querySelectorAll<HTMLElement>('div, nav, section')].filter(el => /auto|scroll/.test(getComputedStyle(el).overflowX));
      draw(top);
      if (!fits(sideways)) {
        let lo = least, hi = top;
        for (let i = 0; i < 8; i++) {
          const mid = (lo + hi) / 2;
          draw(mid);
          if (fits(sideways)) lo = mid; else hi = mid;
        }
        draw(Math.floor(lo * 500) / 500);
      }
      seen = now();
    };
    const queue = () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(measure); };

    s.scrollTo(0, 0);
    // Lines can't break again inside React's own update; right after it is still before the paint.
    if (lines) queueMicrotask(() => { if (!gone) measure(); }); else measure();
    const watch = new ResizeObserver(queue);
    watch.observe(f); watch.observe(c);
    document.fonts?.ready.then(() => { if (!gone) { seen = ''; queue(); } });
    return () => { gone = true; cancelAnimationFrame(queued); watch.disconnect(); };
  }, [frame, page, scroller, content, view, endless, lines]);
}

/** The same for a small window over the tool: always whole on the screen. */
export function useFitDialog(dialog: RefObject<HTMLElement | null>, width: number, open = true) {
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!open || !el || !windowShell()) return;
    const fit = () => {
      const W = window.innerWidth - 24, H = window.innerHeight - 24;
      Object.assign(el.style, { width: `${width}px`, flexShrink: '0', maxHeight: 'none' });
      const z = Math.min(grown(W, H), W / width, H / el.offsetHeight);
      const shown = Math.max(z, Math.min(LEAST_ENDLESS, W / width));
      Object.assign(el.style, { maxHeight: shown > z ? `${H / shown}px` : 'none', scale: String(shown) });
    };
    fit();
    const watch = new ResizeObserver(fit);
    [...el.children].forEach(c => watch.observe(c));
    window.addEventListener('resize', fit);
    return () => { watch.disconnect(); window.removeEventListener('resize', fit); };
  }, [dialog, width, open]);
}

/** How large an element is drawn compared with its own layout: pointer distances divide by it. */
export const drawnAt = (el: HTMLElement) => (el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1) || 1;
