import type { MoodTheme } from '../types/models';

export interface ThemeMeta {
  id: MoodTheme;
  label: string;
  description: string;
  primaryHex: string;
  softHex: string;
  darkPrimaryHex: string;
}

export const MOOD_THEMES: ThemeMeta[] = [
  {
    id: 'Matcha',
    label: 'Matcha',
    description: 'Calm sage green',
    primaryHex: '#5B8266',
    softHex: '#EBF2ED',
    darkPrimaryHex: '#7AA385',
  },
  {
    id: 'Blush',
    label: 'Blush',
    description: 'Soft dusty rose',
    primaryHex: '#B86B85',
    softHex: '#F9ECF1',
    darkPrimaryHex: '#D489A3',
  },
  {
    id: 'Cozy',
    label: 'Cozy',
    description: 'Warm oat & espresso',
    primaryHex: '#7C5A46',
    softHex: '#F4ECE6',
    darkPrimaryHex: '#B88B6D',
  },
];

export const AVATAR_OPTIONS = [
  { id: 'grad-sage', label: 'Sage Scholar', bg: '#EBF2ED', fg: '#3D5B46', glyph: 'LPT' },
  { id: 'grad-rose', label: 'Blush Mentor', bg: '#F9ECF1', fg: '#8C4B62', glyph: 'EDU' },
  { id: 'grad-oat', label: 'Warm Espresso', bg: '#F4ECE6', fg: '#5D4131', glyph: 'TOP' },
  { id: 'grad-sky', label: 'Sky Educator', bg: '#E8F1F8', fg: '#2C587C', glyph: 'PRC' },
  { id: 'grad-amber', label: 'Honey Laurel', bg: '#FAF1DC', fg: '#7B5A16', glyph: 'PH' },
  { id: 'grad-lavender', label: 'Iris Reader', bg: '#EFEBF8', fg: '#544282', glyph: 'TOS' },
];

export function getAvatarMeta(avatarId: string) {
  return AVATAR_OPTIONS.find((a) => a.id === avatarId) ?? AVATAR_OPTIONS[0];
}
