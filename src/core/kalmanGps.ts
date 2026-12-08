export interface GpsSample {
  lat: number;
  lng: number;
  rawSpeedKmh: number;
  timestampMs: number;
  accelMagnitudeMs2?: number;
}

export interface SmoothedGpsResult {
  kalmanSpeedKmh: number;
  displaySpeedKmh: number;
  displacement2sMeters: number;
  isDriftLocked: boolean;
  isInputLocked: boolean;
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * 1D Kalman Filter for GPS speed + Low-speed GPS Drift Lock (Section 3.3 & NFR-05):
 * - If acceleration is small and coordinate displacement < 3m over 2 seconds,
 *   forces displayed speed to 0 km/h (eliminates 3-7 km/h jitter at red lights).
 * - Locks touch keyboard input whenever displayed speed > 5 km/h (NFR-05).
 */
export class KalmanSpeedTracker {
  private estimateKmh = 0;
  private errorCov = 1.0;
  private readonly processNoiseQ: number;
  private readonly measurementNoiseR: number;
  private history: GpsSample[] = [];

  constructor(processNoiseQ = 0.65, measurementNoiseR = 2.4) {
    this.processNoiseQ = processNoiseQ;
    this.measurementNoiseR = measurementNoiseR;
  }

  reset(): void {
    this.estimateKmh = 0;
    this.errorCov = 1.0;
    this.history = [];
  }

  update(sample: GpsSample): SmoothedGpsResult {
    const cleanRaw = Math.max(0, sample.rawSpeedKmh);

    if (this.history.length === 0) {
      this.estimateKmh = cleanRaw;
    } else {
      const priorCov = this.errorCov + this.processNoiseQ;
      const kalmanGain = priorCov / (priorCov + this.measurementNoiseR);
      this.estimateKmh = this.estimateKmh + kalmanGain * (cleanRaw - this.estimateKmh);
      this.errorCov = (1 - kalmanGain) * priorCov;
    }

    this.history.push(sample);
    // Keep a rolling ~2.5s window
    const cutoff = sample.timestampMs - 2_500;
    while (this.history.length > 2 && this.history[0].timestampMs < cutoff) {
      this.history.shift();
    }

    // Check displacement across a >= 1.8s window (~2s at 1Hz)
    const anchor = this.history[0];
    const dtMs = sample.timestampMs - anchor.timestampMs;
    const displacement = haversineMeters(anchor.lat, anchor.lng, sample.lat, sample.lng);
    const smallAccel = (sample.accelMagnitudeMs2 ?? 0.15) < 0.85;

    const isDriftLocked = dtMs >= 1_800 && displacement < 3.0 && smallAccel;
    if (isDriftLocked) {
      this.estimateKmh = 0;
    }

    const displaySpeedKmh = isDriftLocked ? 0 : Math.round(this.estimateKmh * 10) / 10;

    return {
      kalmanSpeedKmh: this.estimateKmh,
      displaySpeedKmh,
      displacement2sMeters: Math.round(displacement * 100) / 100,
      isDriftLocked,
      isInputLocked: displaySpeedKmh > 5.0,
    };
  }
}
