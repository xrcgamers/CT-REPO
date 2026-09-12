export type JobCoordinate = {
  latitude: number;
  longitude: number;
};

export type JobLocationMapProps = {
  coordinate: JobCoordinate;
  onCoordinateChange(coordinate: JobCoordinate): void;
};
