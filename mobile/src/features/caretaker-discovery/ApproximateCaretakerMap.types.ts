import type {
  NearbyCaretaker,
} from '@/types/booking';

export type ApproximateCaretakerMapProps = {
  clientLatitude: number;
  clientLongitude: number;
  caretakers: NearbyCaretaker[];
  focusedCaretakerId?: string | null;
  onCaretakerPress(
    caretaker: NearbyCaretaker,
  ): void;
};
