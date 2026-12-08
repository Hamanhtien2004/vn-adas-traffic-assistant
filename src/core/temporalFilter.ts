export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RawSignDetection {
  classCode: string;
  confidence: number;
  bbox: BoundingBox;
}

export interface ConfirmedSignDetection extends RawSignDetection {
  consecutiveFrames: number;
  areaPx: number;
}

export interface TemporalFilterOutput {
  candidatesInRoi: RawSignDetection[];
  confirmed: ConfirmedSignDetection[];
}

/**
 * Section 3.2 ROI Calibration:
 * Top 50% of frame across full width + Right 30% of frame across bottom 50% = 65% active area.
 * Excludes bottom-left 35% (hood / motorcycle handlebar / immediate asphalt).
 */
export function isInsideQcvn41Roi(
  bbox: BoundingBox,
  frameWidth: number,
  frameHeight: number
): boolean {
  const centerX = bbox.x + bbox.width / 2;
  const centerY = bbox.y + bbox.height / 2;
  const topCut = frameHeight * 0.5;
  const rightCut = frameWidth * 0.7;

  return centerY <= topCut || centerX >= rightCut;
}

/**
 * Section 3.2 Anti-Flicker & Temporal Debouncing:
 * A traffic sign/light is confirmed ONLY when ALL 3 hold simultaneously:
 *  (1) Confidence Score >= 0.72
 *  (2) Seen consecutively in >= 3 frames
 *  (3) Bounding Box area > 32 * 32 (1024 px²)
 *  (4) Located within the 65% QCVN 41:2019 ROI
 */
export class TemporalSignFilter {
  private readonly minConfidence: number;
  private readonly minConsecutiveFrames: number;
  private readonly minAreaPx: number;
  private streakByClass = new Map<string, number>();

  constructor(minConfidence = 0.72, minConsecutiveFrames = 3, minAreaPx = 32 * 32) {
    this.minConfidence = minConfidence;
    this.minConsecutiveFrames = minConsecutiveFrames;
    this.minAreaPx = minAreaPx;
  }

  reset(): void {
    this.streakByClass.clear();
  }

  processFrame(
    detections: RawSignDetection[],
    frameWidth: number,
    frameHeight: number
  ): TemporalFilterOutput {
    const validByClass = new Map<string, RawSignDetection>();
    const candidatesInRoi: RawSignDetection[] = [];

    for (const det of detections) {
      if (!isInsideQcvn41Roi(det.bbox, frameWidth, frameHeight)) {
        continue;
      }
      candidatesInRoi.push(det);
      const area = det.bbox.width * det.bbox.height;
      if (det.confidence < this.minConfidence || area <= this.minAreaPx) {
        continue;
      }
      const existing = validByClass.get(det.classCode);
      if (!existing || det.confidence > existing.confidence) {
        validByClass.set(det.classCode, det);
      }
    }

    // Decay/remove streaks for classes NOT validly seen in this frame
    for (const cls of Array.from(this.streakByClass.keys())) {
      if (!validByClass.has(cls)) {
        this.streakByClass.delete(cls);
      }
    }

    const confirmed: ConfirmedSignDetection[] = [];
    for (const [cls, det] of validByClass.entries()) {
      const nextStreak = (this.streakByClass.get(cls) ?? 0) + 1;
      this.streakByClass.set(cls, nextStreak);
      if (nextStreak >= this.minConsecutiveFrames) {
        confirmed.push({
          ...det,
          consecutiveFrames: nextStreak,
          areaPx: Math.round(det.bbox.width * det.bbox.height),
        });
      }
    }

    return { candidatesInRoi, confirmed };
  }
}
