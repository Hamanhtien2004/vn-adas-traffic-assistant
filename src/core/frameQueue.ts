export interface FrameGateStats {
  busy: boolean;
  activeFrameId: number | null;
  processedFrames: number;
  droppedFrames: number;
}

/**
 * Section 3.1 Constraint: Single-buffer Drop-oldest Frame Policy.
 * If the Background AI Worker / Isolate is busy processing frame N,
 * arriving frames N+1, N+2 are discarded immediately to prevent OOM and latency buildup.
 */
export class SingleBufferFrameGate {
  private busy = false;
  private activeFrameId: number | null = null;
  private processedFrames = 0;
  private droppedFrames = 0;

  tryAcquire(frameId: number): boolean {
    if (this.busy) {
      this.droppedFrames += 1;
      return false;
    }
    this.busy = true;
    this.activeFrameId = frameId;
    this.processedFrames += 1;
    return true;
  }

  release(): void {
    this.busy = false;
    this.activeFrameId = null;
  }

  getStats(): FrameGateStats {
    return {
      busy: this.busy,
      activeFrameId: this.activeFrameId,
      processedFrames: this.processedFrames,
      droppedFrames: this.droppedFrames,
    };
  }
}

export interface ThermalPolicyResult {
  batteryTempC: number;
  isThrottled: boolean;
  targetFps: 15 | 30;
  width: 640 | 1280;
  height: 480 | 720;
  recommendHud: boolean;
}

/**
 * NFR-04 & Section 7 Risk 1:
 * When battery temperature exceeds 43°C, automatically throttle camera input
 * from 30 FPS (1280x720) down to 15 FPS (640x480) and recommend HUD Mode.
 */
export function evaluateThermalPolicy(batteryTempC: number): ThermalPolicyResult {
  const isThrottled = batteryTempC > 43.0;
  return {
    batteryTempC,
    isThrottled,
    targetFps: isThrottled ? 15 : 30,
    width: isThrottled ? 640 : 1280,
    height: isThrottled ? 480 : 720,
    recommendHud: isThrottled,
  };
}
