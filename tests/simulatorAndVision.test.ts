import { describe, expect, it } from 'vitest';
import { computeHanoiRoute } from '../src/core/routingEngine';
import { sampleRouteAtProgress } from '../src/core/journeySimulator';
import { detectSignsInRgbaRoi } from '../src/core/pixelSignDetector';

describe('Journey Simulator & Off-Thread Pixel Vision Detector', () => {
  it('interpolates GPS pose, heading, and roadside signs along Cầu Giấy -> Bến xe Mỹ Đình', () => {
    const route = computeHanoiRoute({
      originId: 'cau_giay',
      destinationId: 'ben_xe_my_dinh',
      vehicle: 'motorcycle',
    });

    const startPose = sampleRouteAtProgress(route, 0.05);
    expect(startPose.lat).toBeGreaterThan(21.03);
    expect(startPose.currentEdge.roadNameVi).toContain('Cầu Giấy');

    const phamHungPose = sampleRouteAtProgress(route, 0.82);
    expect(phamHungPose.currentEdge.roadNameVi).toContain('Phạm Hùng');
    expect(phamHungPose.headingDeg).toBeGreaterThan(150);
    expect(phamHungPose.headingDeg).toBeLessThan(210);
  });

  it('detects red sign blobs inside top-right 65% ROI and ignores bottom-left hood blobs', () => {
    const width = 320;
    const height = 180;
    const rgba = new Uint8ClampedArray(width * height * 4);
    // Fill dark neutral background
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = 30;
      rgba[i + 1] = 35;
      rgba[i + 2] = 40;
      rgba[i + 3] = 255;
    }

    // Paint a 44x44 vivid red traffic sign in top-right ROI (x: 240..284, y: 30..74)
    for (let y = 30; y < 74; y++) {
      for (let x = 240; x < 284; x++) {
        const idx = (y * width + x) * 4;
        rgba[idx] = 235;
        rgba[idx + 1] = 25;
        rgba[idx + 2] = 30;
      }
    }

    // Paint a red blob in bottom-left hood zone (x: 20..70, y: 120..170) -> must be ignored!
    for (let y = 120; y < 170; y++) {
      for (let x = 20; x < 70; x++) {
        const idx = (y * width + x) * 4;
        rgba[idx] = 240;
        rgba[idx + 1] = 20;
        rgba[idx + 2] = 25;
      }
    }

    const detections = detectSignsInRgbaRoi(rgba, width, height);
    expect(detections.length).toBe(1);
    expect(detections[0].bbox.x).toBeGreaterThanOrEqual(235);
    expect(detections[0].confidence).toBeGreaterThanOrEqual(0.75);
  });
});
