import { useEffect, useRef, useState } from 'react';
import { VN_TRAFFIC_CLASS_MAP } from '../core/vnTrafficClasses';
import type { ConfirmedSignDetection, RawSignDetection } from '../core/temporalFilter';
import type { DataPrioritySource } from '../core/ruleEngine';
import type { ThermalPolicyResult } from '../core/frameQueue';
import { TrafficSignBadge } from './TrafficSignBadge';

export interface VisionTelemetry {
  aiFps: number;
  inferenceLatencyMs: number;
  processedFrames: number;
  droppedFrames: number;
}

interface CameraVisionPanelProps {
  cameraMode: 'simulation' | 'webcam';
  roadNameVi: string;
  progress: number;
  displaySpeedKmh: number;
  isDriftLocked: boolean;
  effectiveSpeedLimitKmh: number;
  speedLimitSource: DataPrioritySource;
  isOverspeed: boolean;
  thermal: ThermalPolicyResult;
  candidatesInRoi: RawSignDetection[];
  confirmedSigns: ConfirmedSignDetection[];
  telemetry: VisionTelemetry;
  activeWarningBanner: string | null;
  nearestCameraDistM: number | null;
  onWebcamRgbaFrame: (rgba: ArrayBuffer, width: number, height: number) => void;
  onCameraError: (msg: string) => void;
}

const SOURCE_LABELS: Record<DataPrioritySource, string> = {
  LIVE_AI: 'MỨC 1: AI HIỆN TRƯỜNG',
  CAMERA_DB: 'MỨC 2: CSDL CAM PHẠT NGUỘI',
  STATIC_MAP: 'MỨC 3: BẢN ĐỒ / TT31',
};

export function CameraVisionPanel({
  cameraMode,
  roadNameVi,
  progress,
  displaySpeedKmh,
  isDriftLocked,
  effectiveSpeedLimitKmh,
  speedLimitSource,
  isOverspeed,
  thermal,
  candidatesInRoi,
  confirmedSigns,
  telemetry,
  activeWarningBanner,
  nearestCameraDistM,
  onWebcamRgbaFrame,
  onCameraError,
}: CameraVisionPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const grabCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webcamActive, setWebcamActive] = useState(false);

  // Manage live rear WebRTC camera stream when user selects 'webcam'
  useEffect(() => {
    if (cameraMode !== 'webcam') {
      setWebcamActive(false);
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;

    navigator.mediaDevices
      ?.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: thermal.width },
          height: { ideal: thermal.height },
          frameRate: { ideal: thermal.targetFps },
        },
        audio: false,
      })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          void videoRef.current.play();
        }
        setWebcamActive(true);
      })
      .catch(() => {
        onCameraError(
          'Không tìm thấy Camera phần cứng hoặc chưa cấp quyền — Tự động chuyển về Mô phỏng Thực địa Hà Nội'
        );
      });

    return () => {
      cancelled = true;
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [cameraMode, thermal.width, thermal.height, thermal.targetFps, onCameraError]);

  // Extract frames from WebRTC video and dispatch to Web Worker at targetFps
  useEffect(() => {
    if (cameraMode !== 'webcam' || !webcamActive) return;
    const intervalMs = Math.round(1000 / thermal.targetFps);
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;
      if (!grabCanvasRef.current) {
        grabCanvasRef.current = document.createElement('canvas');
      }
      const w = 320;
      const h = 180;
      const grab = grabCanvasRef.current;
      grab.width = w;
      grab.height = h;
      const ctx = grab.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      onWebcamRgbaFrame(imgData.data.buffer.slice(0), w, h);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [cameraMode, webcamActive, thermal.targetFps, onWebcamRgbaFrame]);

  // Render 60fps simulated Hanoi street scene + ROI boundary + AI Bounding Boxes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1280;
    const H = 720;
    ctx.clearRect(0, 0, W, H);

    if (cameraMode === 'simulation') {
      // Sky & Hanoi urban dusk/day gradient
      const sky = ctx.createLinearGradient(0, 0, 0, H * 0.48);
      sky.addColorStop(0, '#0f1c2e');
      sky.addColorStop(1, '#1e334d');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H * 0.48);

      // Elevated Vành đai 3 concrete viaduct pillars along Phạm Hùng
      if (roadNameVi.includes('Phạm Hùng') || roadNameVi.includes('Mai Dịch')) {
        ctx.fillStyle = '#243142';
        ctx.fillRect(0, H * 0.22, W * 0.45, 28);
        for (let p = 0; p < 4; p++) {
          const px = 70 + p * 125;
          ctx.fillRect(px, H * 0.24, 24, H * 0.24);
        }
      }

      // Asphalt surface
      ctx.fillStyle = '#141922';
      ctx.fillRect(0, H * 0.48, W, H * 0.52);

      // Perspective multi-lane road trapezoid
      ctx.fillStyle = '#1f2733';
      ctx.beginPath();
      ctx.moveTo(W * 0.36, H * 0.48);
      ctx.lineTo(W * 0.68, H * 0.48);
      ctx.lineTo(W * 0.98, H);
      ctx.lineTo(W * 0.05, H);
      ctx.closePath();
      ctx.fill();

      // Animated dashed lane markings tied to route progress
      const dashOffset = (progress * 1800) % 80;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4;
      ctx.setLineDash([28, 26]);
      ctx.lineDashOffset = -dashOffset;

      ctx.beginPath();
      ctx.moveTo(W * 0.52, H * 0.48);
      ctx.lineTo(W * 0.52, H);
      ctx.stroke();

      // Dedicated motorcycle right-lane separator (R.412)
      ctx.strokeStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(W * 0.61, H * 0.48);
      ctx.lineTo(W * 0.82, H);
      ctx.stroke();
      ctx.setLineDash([]);

      // Overhead AI Camera Gantry when within 320m of a penalty camera
      if (nearestCameraDistM !== null && nearestCameraDistM <= 340) {
        const scale = Math.max(0.45, 1 - nearestCameraDistM / 420);
        const gy = Math.round(H * (0.36 - scale * 0.14));
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(W * 0.25, H * 0.48);
        ctx.lineTo(W * 0.25, gy);
        ctx.lineTo(W * 0.78, gy);
        ctx.lineTo(W * 0.78, H * 0.48);
        ctx.stroke();

        // AI Camera pod on gantry
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(W * 0.5 - 22, gy - 12, 44, 22);
        ctx.fillStyle = '#090d14';
        ctx.font = 'bold 13px Inter, sans-serif';
        ctx.fillText(`CAM AI ${nearestCameraDistM}m`, W * 0.5 - 38, gy + 26);
      }

      // Render physical simulated signs inside scene at their bbox locations
      for (const det of candidatesInRoi) {
        const meta = VN_TRAFFIC_CLASS_MAP[det.classCode];
        const { x, y, width, height } = det.bbox;
        const cx = x + width / 2;
        const cy = y + height / 2;

        // Pole
        ctx.fillStyle = '#64748b';
        ctx.fillRect(cx - 2, y + height, 4, Math.max(18, H * 0.52 - (y + height)));

        if (meta?.category === 'speed_limit') {
          ctx.beginPath();
          ctx.arc(cx, cy, width / 2, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.lineWidth = Math.max(4, width * 0.13);
          ctx.strokeStyle = '#dc2626';
          ctx.stroke();
          ctx.fillStyle = '#0f172a';
          ctx.font = `900 ${Math.round(width * 0.44)}px Inter, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(meta.speedLimitKmh ?? 50), cx, cy + 1);
        } else if (meta?.category === 'traffic_light') {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(x + width * 0.22, y, width * 0.56, height);
          const lampColor =
            det.classCode === 'TL_RED'
              ? '#ef4444'
              : det.classCode === 'TL_YELLOW'
                ? '#f59e0b'
                : '#10b981';
          ctx.beginPath();
          ctx.arc(cx, cy, width * 0.18, 0, Math.PI * 2);
          ctx.fillStyle = lampColor;
          ctx.fill();
        } else if (
          meta?.category === 'mandatory_lane' ||
          meta?.category === 'residential' ||
          meta?.category === 'auxiliary'
        ) {
          ctx.fillStyle = '#1d4ed8';
          ctx.fillRect(x, y, width, height);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, width, height);
          ctx.fillStyle = '#ffffff';
          ctx.font = `bold ${Math.max(10, Math.round(width * 0.2))}px Inter, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(meta.qcvnCode, cx, cy - 6);
          ctx.fillText(meta.shortLabel, cx, cy + 9);
        } else {
          ctx.beginPath();
          ctx.arc(cx, cy, width / 2, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.lineWidth = Math.max(4, width * 0.12);
          ctx.strokeStyle = '#dc2626';
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(cx - width * 0.3, cy - height * 0.3);
          ctx.lineTo(cx + width * 0.3, cy + height * 0.3);
          ctx.stroke();
        }
      }
    }

    // Draw QCVN 41:2019 65% Top-Right ROI Boundary & shaded bottom-left 35% exclusion mask
    ctx.fillStyle = 'rgba(9, 13, 20, 0.42)';
    ctx.fillRect(0, H * 0.5, W * 0.7, H * 0.5);

    ctx.strokeStyle = 'rgba(6, 182, 212, 0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(0, H * 0.5);
    ctx.lineTo(W * 0.7, H * 0.5);
    ctx.lineTo(W * 0.7, H);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(6, 182, 212, 0.85)';
    ctx.font = '600 13px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('VÙNG QUÉT AI ROI 65% (QCVN 41:2019)', W * 0.71, H * 0.53);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
    ctx.fillText('Vùng loại bỏ đầu xe / mặt đường gần (35%)', 16, H * 0.54);

    // Draw AI Bounding Boxes (Confirmed >= 3 frames in Solid Emerald, Pre-confirmation in Dashed Amber)
    const confirmedMap = new Map(confirmedSigns.map((c) => [c.classCode, c]));

    for (const cand of candidatesInRoi) {
      const confMatch = confirmedMap.get(cand.classCode);
      const meta = VN_TRAFFIC_CLASS_MAP[cand.classCode];
      const pad = 8;
      const bx = cand.bbox.x - pad;
      const by = cand.bbox.y - pad;
      const bw = cand.bbox.width + pad * 2;
      const bh = cand.bbox.height + pad * 2;

      ctx.strokeStyle = confMatch ? '#10b981' : '#f59e0b';
      ctx.lineWidth = confMatch ? 3 : 2;
      if (!confMatch) ctx.setLineDash([5, 4]);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.setLineDash([]);

      const label = `${meta?.qcvnCode ?? cand.classCode} ${Math.round(cand.confidence * 100)}%${
        confMatch ? ` [${confMatch.consecutiveFrames}f✓]` : ' [đang lọc]'
      }`;
      ctx.font = 'bold 13px Inter, sans-serif';
      const textW = ctx.measureText(label).width + 12;
      ctx.fillStyle = confMatch ? 'rgba(16, 185, 129, 0.92)' : 'rgba(245, 158, 11, 0.9)';
      ctx.fillRect(bx, Math.max(4, by - 22), textW, 20);
      ctx.fillStyle = '#04130d';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + 6, Math.max(14, by - 12));
    }
  }, [
    cameraMode,
    roadNameVi,
    progress,
    candidatesInRoi,
    confirmedSigns,
    nearestCameraDistM,
  ]);

  return (
    <section className="vision-card" aria-label="Luồng Camera AI nhận diện biển báo">
      <div className="vision-stage">
        {cameraMode === 'webcam' && (
          <video
            ref={videoRef}
            className="vision-video"
            playsInline
            muted
            style={{ position: 'absolute', inset: 0 }}
          />
        )}
        <canvas
          ref={canvasRef}
          width={1280}
          height={720}
          className="vision-canvas"
          style={{ position: cameraMode === 'webcam' ? 'relative' : 'static', zIndex: 5 }}
        />

        {/* Edge AI Isolate / Web Worker Telemetry */}
        <div className="telemetry-overlay">
          <span className="telemetry-badge">
            AI Worker: <strong>{telemetry.aiFps} FPS</strong> ({telemetry.inferenceLatencyMs} ms)
          </span>
          <span className="telemetry-badge">
            Camera: {thermal.width}×{thermal.height} @ {thermal.targetFps}fps
          </span>
          <span className="telemetry-badge">
            Drop-oldest hủy: {telemetry.droppedFrames} frame
          </span>
          <span className="telemetry-badge">{roadNameVi}</span>
        </div>

        {/* Multimodal High-Priority Visual Warning Banner */}
        {activeWarningBanner && (
          <div className="alert-banner" role="alert">
            <span>{activeWarningBanner}</span>
          </div>
        )}

        {/* Speedometer (>= 36pt per NFR-05) + Active Speed Limit Sign */}
        <div className={`speed-cluster ${isOverspeed ? 'overspeed' : ''}`}>
          <div>
            <div className="speed-digits">{Math.round(displaySpeedKmh)}</div>
            <div className="speed-unit">
              km/h {isDriftLocked ? '• KHÓA TRÔI 0' : ''}
            </div>
          </div>
          <div className="vn-sign-speed" title="Giới hạn tốc độ hiện hành">
            {effectiveSpeedLimitKmh}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <span className="priority-chip">{SOURCE_LABELS[speedLimitSource]}</span>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              {isOverspeed
                ? `Vượt quá +${Math.round(displaySpeedKmh - effectiveSpeedLimitKmh)} km/h!`
                : 'Tốc độ hợp lệ'}
            </span>
          </div>
        </div>

        {/* Confirmed Traffic Signs Dock (>= 3 consecutive frames, conf >= 0.72, > 32x32) */}
        <div className="confirmed-signs-dock" aria-label="Biển báo đã xác nhận qua 3 khung hình">
          {confirmedSigns.length === 0 ? (
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Đang quét biển báo QCVN 41 (yêu cầu ≥3 frame &amp; conf ≥0.72)...
            </span>
          ) : (
            confirmedSigns.slice(0, 4).map((det) => (
              <TrafficSignBadge key={det.classCode} classCode={det.classCode} />
            ))
          )}
        </div>
      </div>
    </section>
  );
}
