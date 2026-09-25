import { SymbolView } from 'expo-symbols';

export type AppSymbolName =
  | 'home'
  | 'recent'
  | 'contracts'
  | 'pulse'
  | 'care'
  | 'person'
  | 'clock'
  | 'location'
  | 'calendar'
  | 'chevron'
  | 'close'
  | 'trash'
  | 'info';

const names = {
  home: { ios: 'house.fill', android: 'home', web: 'home' },
  recent: { ios: 'clock.fill', android: 'history', web: 'history' },
  contracts: { ios: 'doc.text.fill', android: 'description', web: 'description' },
  pulse: { ios: 'waveform.path.ecg', android: 'ecg_heart', web: 'ecg_heart' },
  care: { ios: 'heart.fill', android: 'favorite', web: 'favorite' },
  person: { ios: 'person.fill', android: 'person', web: 'person' },
  clock: { ios: 'clock', android: 'schedule', web: 'schedule' },
  location: { ios: 'location.fill', android: 'location_on', web: 'location_on' },
  calendar: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
  chevron: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  info: { ios: 'info.circle', android: 'info', web: 'info' },
} as const;

export function AppSymbol({
  name,
  size = 22,
  color = '#151521',
}: {
  name: AppSymbolName;
  size?: number;
  color?: string;
}) {
  return <SymbolView name={names[name] as any} size={size} tintColor={color} />;
}
