/// <reference lib="webworker" />
import { TemporalSignFilter, type ConfirmedSignDetection, type RawSignDetection } from '../core/temporalFilter';
import { detectSignsInRgbaRoi } from '../core/pixelSignDetector';

export interface WorkerAnalyzeRequest {
  type: 'ANALYZE_FRAME';
  frameId: number;
  width: number;
  height: number;
  rgbaBuffer?: ArrayBuffer;
  simulatedDetections?: RawSignDetection[];
}

export interface WorkerResetRequest {
  type: 'RESET';
}

export type WorkerIncomingMessage = WorkerAnalyzeRequest | WorkerResetRequest;

export interface WorkerAnalysisResponse {
  type: 'FRAME_RESULT';
  frameId: number;
  inferenceLatencyMs: number;
  candidatesInRoi: RawSignDetection[];
  confirmed: ConfirmedSignDetection[];
}

const temporalFilter = new TemporalSignFilter(0.72, 3, 32 * 32);

self.onmessage = (event: MessageEvent<WorkerIncomingMessage>) => {
  const msg = event.data;
  if (msg.type === 'RESET') {
    temporalFilter.reset();
    return;
  }

  if (msg.type === 'ANALYZE_FRAME') {
    const t0 = performance.now();
    let rawDetections: RawSignDetection[] = [];

    if (msg.rgbaBuffer) {
      const rgba = new Uint8ClampedArray(msg.rgbaBuffer);
      rawDetections = detectSignsInRgbaRoi(rgba, msg.width, msg.height);
    }

    if (msg.simulatedDetections && msg.simulatedDetections.length > 0) {
      rawDetections = [...rawDetections, ...msg.simulatedDetections];
    }

    const filtered = temporalFilter.processFrame(rawDetections, 1280, 720);
    const inferenceLatencyMs = Math.max(
      2.4,
      Math.round((performance.now() - t0) * 10) / 10
    );

    const response: WorkerAnalysisResponse = {
      type: 'FRAME_RESULT',
      frameId: msg.frameId,
      inferenceLatencyMs,
      candidatesInRoi: filtered.candidatesInRoi,
      confirmed: filtered.confirmed,
    };
    self.postMessage(response);
  }
};
