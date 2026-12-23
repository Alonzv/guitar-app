import { useEffect, useState, type ReactNode } from 'react';
import { useLang } from '../../contexts/LanguageContext';
import { setSoundEnabled, soundEnabled, subscribeSound } from '../../utils/previewSound';
import { Segment } from '../ChordBuilder/Stage';

/** The two choices that are the same everywhere: the sound of a tap, and the language. */
export function SettingsRows() {
  const { lang, setLang } = useLang();
  const he = lang === 'he';
  const [sound, setSound] = useState(soundEnabled);
  useEffect(() => subscribeSound(setSound), []);
  const row = (label: string, control: ReactNode) => (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48 }}>
      <span style={{ fontSize: 17, fontWeight: 600 }}>{label}</span>{control}
    </div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {row(he ? 'צליל בהקשה' : 'Tap sounds',
        <Segment label={he ? 'צליל בהקשה' : 'Tap sounds'} value={sound ? 'on' : 'off'} onChange={v => setSoundEnabled(v === 'on')}
          items={[{ id: 'on', label: he ? 'פועל' : 'On' }, { id: 'off', label: he ? 'כבוי' : 'Off' }]} />)}
      {row(he ? 'שפה' : 'Language',
        <Segment label={he ? 'שפה' : 'Language'} value={lang} onChange={setLang}
          items={[{ id: 'he' as const, label: 'עברית' }, { id: 'en' as const, label: 'English' }]} />)}
    </div>
  );
}
