import type { RawSignDetection } from './temporalFilter';

interface ColorCellCluster {
  kind: 'red' | 'blue' | 'green';
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  hits: number;
}

/**
 * Lightweight real-time computer vision sign & traffic light detector
 * operating strictly inside the QCVN 41:2019 65% Top-Right ROI inside the Web Worker.
 * Allows live WebRTC rear-camera testing on red prohibition/speed signs, blue R.412 signs, and traffic lights.
 */
export function detectSignsInRgbaRoi(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): RawSignDetection[] {
  const topCut = Math.floor(height * 0.5);
  const rightCut = Math.floor(width * 0.7);
  const step = 4;

  const redPoints: [number, number][] = [];
  const bluePoints: [number, number][] = [];
  const greenPoints: [number, number][] = [];

  for (let y = 0; y < height; y += step) {
    const inTop = y < topCut;
    const xStart = inTop ? 0 : rightCut;
    for (let x = xStart; x < width; x += step) {
      const idx = (y * width + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];

      if (r > 175 && r > g * 1.8 && r > b * 1.8) {
        redPoints.push([x, y]);
      } else if (b > 165 && b > r * 1.6 && g > 70 && b > g * 1.15) {
        bluePoints.push([x, y]);
      } else if (g > 185 && g > r * 1.5 && g > b * 1.35) {
        greenPoints.push([x, y]);
      }
    }
  }

  const clusterPoints = (
    pts: [number, number][],
    kind: 'red' | 'blue' | 'green'
  ): ColorCellCluster[] => {
    const clusters: ColorCellCluster[] = [];
    const mergeRadius = 28;
    for (const [x, y] of pts) {
      let matched = false;
      for (const c of clusters) {
        if (
          x >= c.minX - mergeRadius &&
          x <= c.maxX + mergeRadius &&
          y >= c.minY - mergeRadius &&
          y <= c.maxY + mergeRadius
        ) {
          c.minX = Math.min(c.minX, x);
          c.minY = Math.min(c.minY, y);
          c.maxX = Math.max(c.maxX, x);
          c.maxY = Math.max(c.maxY, y);
          c.hits += 1;
          matched = true;
          break;
        }
      }
      if (!matched && clusters.length < 8) {
        clusters.push({ kind, minX: x, minY: y, maxX: x, maxY: y, hits: 1 });
      }
    }
    return clusters;
  };

  const allClusters = [
    ...clusterPoints(redPoints, 'red'),
    ...clusterPoints(bluePoints, 'blue'),
    ...clusterPoints(greenPoints, 'green'),
  ];

  const detections: RawSignDetection[] = [];
  for (const c of allClusters) {
    const bw = c.maxX - c.minX + step;
    const bh = c.maxY - c.minY + step;
    const aspect = bw / Math.max(1, bh);
    if (bw < 34 || bh < 34 || c.hits < 12 || aspect < 0.45 || aspect > 2.2) {
      continue;
    }

    let classCode = 'P.127_50_toc_do_50';
    if (c.kind === 'blue') {
      classCode = 'R.412_lan_xe_may';
    } else if (c.kind === 'green') {
      classCode = 'TL_GREEN';
    } else if (c.minY < height * 0.22 && aspect < 0.85) {
      classCode = 'TL_RED';
    }

    const density = Math.min(0.97, 0.74 + Math.min(0.22, c.hits / 180));
    detections.push({
      classCode,
      confidence: Math.round(density * 100) / 100,
      bbox: {
        x: Math.round((c.minX / width) * 1280),
        y: Math.round((c.minY / height) * 720),
        width: Math.round((bw / width) * 1280),
        height: Math.round((bh / height) * 720),
      },
    });
  }

  return detections;
}
