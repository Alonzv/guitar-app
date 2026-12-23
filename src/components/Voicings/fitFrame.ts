import { T } from '../../theme';
import type { Fit } from '../../utils/chordSwaps';

// The frame around a chord colour: how it sits with the rest of the song.

const FIT: Record<Fit, { color: string; en: string; he: string }> = {
  good: { color: T.fitGood, en: 'fits well', he: 'משתלב מצוין' },
  part: { color: T.fitPart, en: 'fits partly', he: 'משתלב חלקית' },
  bad: { color: T.fitBad, en: 'does not fit', he: 'לא משתלב' },
};
export const fitFrame = (fit: Fit | null | undefined) => (fit ? `inset 0 0 0 2px ${FIT[fit].color}` : undefined);
export const fitText = (fit: Fit | null | undefined, he: boolean) => (fit ? `, ${FIT[fit][he ? 'he' : 'en']}` : '');
