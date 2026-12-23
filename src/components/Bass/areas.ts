import type { AreaId, Feel } from '../../utils/bassLine';

/** The part of the neck: the same choice in both views. */
export const areaItems = (he: boolean): { id: AreaId; label: string }[] =>
  [{ id: 'low', label: he ? 'נמוך' : 'Low' }, { id: 'mid', label: he ? 'אמצע' : 'Middle' }, { id: 'high', label: he ? 'גבוה' : 'High' }];

export const feelItems = (he: boolean): { id: Feel; label: string }[] =>
  [{ id: 'bounce', label: he ? 'קופץ' : 'Bouncy' }, { id: 'sing', label: he ? 'שר' : 'Singing' }, { id: 'walk', label: he ? 'הולך' : 'Walking' }];
