import type { ReactElement } from 'react';
import type { NearbyCaretaker } from '@/types/booking';

export interface NearbyCaretakersMapProps {
  userCoordinate: { latitude: number; longitude: number };
  caretakers: NearbyCaretaker[];
  selectedCaretakerId?: string;
  onSelectCaretaker?: (caretakerId: string) => void;
}

export declare function NearbyCaretakersMap(
  props: NearbyCaretakersMapProps,
): ReactElement;
