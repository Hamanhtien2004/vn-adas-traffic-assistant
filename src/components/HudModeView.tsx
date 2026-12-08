import { useState } from 'react';
import type { ConfirmedSignDetection } from '../core/temporalFilter';
import type { CameraAlertMatch } from '../core/directionalGeofencing';
import { TrafficSignBadge } from './TrafficSignBadge';

interface HudModeViewProps {
  displaySpeedKmh: number;
  effectiveSpeedLimitKmh: number;
  isOverspeed: boolean;
  distanceToNextTurnM: number;
  currentInstructionVi: string;
  confirmedSigns: ConfirmedSignDetection[];
  primaryCameraAlert: CameraAlertMatch | null;
  batteryTempC: number;
  aiFps: number;
  onExitHud: () => void;
}

export function HudModeView({
  displaySpeedKmh,
  effectiveSpeedLimitKmh,
  isOverspeed,
  distanceToNextTurnM,
  currentInstructionVi,
  confirmedSigns,
  primaryCameraAlert,
  batteryTempC,
  aiFps,
  onExitHud,
}: HudModeViewProps) {
  const [mirrored, setMirrored] = useState(false);

  return (
    <main className={`hud-screen ${mirrored ? 'mirrored' : ''}`} aria-label="Chế độ HUD tiết kiệm pin">
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <div>
          <strong style={{ color: '#34d399', letterSpacing: '0.06em' }}>
            CHẾ ĐỘ HUD TIẾT KIỆM PIN &amp; GIẢM NHIỆT (FR-07)
          </strong>
          <div style={{ fontSize: '0.8rem', color: '#9ca3af' }}>
            Đã tắt render video màn hình • Camera &amp; AI Worker vẫn chạy ngầm ({aiFps} FPS) • Pin {batteryTempC}°C
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            type="button"
            className="pill-btn"
            onClick={() => setMirrored((m) => !m)}
          >
            {mirrored ? 'Tắt lật gương kính lái' : 'Lật gương chiếu kính lái Ô tô'}
          </button>
          <button type="button" className="pill-btn active" onClick={onExitHud}>
            Thoát HUD (Về Split-Screen)
          </button>
        </div>
      </header>

      <section className="hud-main-grid">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
          <div>
            <div className={`hud-speed-giant ${isOverspeed ? 'overspeed' : ''}`}>
              {Math.round(displaySpeedKmh)}
            </div>
            <div style={{ fontSize: '1.1rem', color: '#9ca3af', fontWeight: 700 }}>
              KM/H • TỐC ĐỘ GPS KALMAN
            </div>
          </div>
          <div
            className="vn-sign-speed"
            style={{ width: 92, height: 92, fontSize: '2.2rem', borderWidth: 10 }}
          >
            {effectiveSpeedLimitKmh}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ fontSize: '2.1rem', fontWeight: 900, color: '#38bdf8' }}>
            {distanceToNextTurnM} m
          </div>
          <div style={{ fontSize: '1.15rem', color: '#f3f4f6' }}>{currentInstructionVi}</div>

          {primaryCameraAlert && (
            <div className="camera-alert-card urgent" style={{ fontSize: '1rem' }}>
              <span>
                CAM PHẠT NGUỘI CÁCH {primaryCameraAlert.distanceMeters}m —{' '}
                {primaryCameraAlert.camera.road_name}
              </span>
            </div>
          )}

          <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
            {confirmedSigns.map((s) => (
              <TrafficSignBadge key={s.classCode} classCode={s.classCode} />
            ))}
          </div>
        </div>
      </section>

      <footer style={{ fontSize: '0.8rem', color: '#6b7280' }}>
        Nền đen OLED #000000 giúp giảm tới 40% nhiệt lượng màn hình khi chạy xe máy ngoài trời nắng gắt.
      </footer>
    </main>
  );
}
