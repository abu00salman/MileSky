export interface RadarJob {
  kind: "check_watch";
  watchId: string;
  enqueuedAt: string;
}
