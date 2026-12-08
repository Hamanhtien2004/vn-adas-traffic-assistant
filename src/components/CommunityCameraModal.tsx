import { useState } from 'react';
import type { AiCameraRecord, CameraTypeCode } from '../core/directionalGeofencing';

interface CommunityCameraModalProps {
  currentLat: number;
  currentLng: number;
  currentHeadingDeg: number;
  defaultRoadName: string;
  onClose: () => void;
  onSubmitted: (cam: AiCameraRecord) => void;
}

export function CommunityCameraModal({
  currentLat,
  currentLng,
  currentHeadingDeg,
  defaultRoadName,
  onClose,
  onSubmitted,
}: CommunityCameraModalProps) {
  // Default oncoming camera lens faces opposite to rider heading: (heading + 180) mod 360
  const suggestedBearing = (currentHeadingDeg + 180) % 360;
  const [roadName, setRoadName] = useState(`${defaultRoadName} (Cộng đồng báo)`);
  const [cameraType, setCameraType] = useState<CameraTypeCode>(1);
  const [speedMoto, setSpeedMoto] = useState(50);
  const [speedCar, setSpeedCar] = useState(60);
  const [bearing, setBearing] = useState(suggestedBearing);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = {
      latitude: Number(currentLat.toFixed(6)),
      longitude: Number(currentLng.toFixed(6)),
      bearing_angle: bearing,
      camera_type: cameraType,
      speed_limit_moto: speedMoto,
      speed_limit_car: speedCar,
      road_name: roadName,
    };

    try {
      const res = await fetch('/api/cameras/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const created = (await res.json()) as AiCameraRecord;
        onSubmitted(created);
        onClose();
        return;
      }
    } catch {
      // Offline-first fallback: persist immediately in local session cache
    }

    const offlineRecord: AiCameraRecord = {
      camera_id: crypto.randomUUID(),
      ...payload,
      is_verified: 0,
    };
    onSubmitted(offlineRecord);
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="report-cam-title">
      <form className="modal-panel" onSubmit={handleSubmit}>
        <h2 id="report-cam-title" style={{ fontSize: '1.05rem' }}>
          Đóng góp Vị trí Camera AI / Phạt nguội Mới
        </h2>
        <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
          Tọa độ hiện tại: {currentLat.toFixed(5)}, {currentLng.toFixed(5)} • Góc ống kính ngược chiều xe: {bearing}°
        </p>

        <label className="field-row">
          <span>Tên nút giao / tuyến đường</span>
          <input
            type="text"
            value={roadName}
            onChange={(e) => setRoadName(e.target.value)}
            required
          />
        </label>

        <label className="field-row">
          <span>Phân loại Camera giám sát</span>
          <select
            value={cameraType}
            onChange={(e) => setCameraType(Number(e.target.value) as CameraTypeCode)}
          >
            <option value={1}>1 — Cam phạt nguội vượt đèn đỏ / sai làn</option>
            <option value={2}>2 — Cam bắn tốc độ tự động</option>
            <option value={3}>3 — Cam giám sát cấm dừng đỗ</option>
          </select>
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
          <label className="field-row">
            <span>Góc soi (0–360°)</span>
            <input
              type="number"
              min={0}
              max={360}
              value={bearing}
              onChange={(e) => setBearing(Number(e.target.value))}
            />
          </label>
          <label className="field-row">
            <span>TĐ Xe máy</span>
            <input
              type="number"
              min={20}
              max={90}
              step={10}
              value={speedMoto}
              onChange={(e) => setSpeedMoto(Number(e.target.value))}
            />
          </label>
          <label className="field-row">
            <span>TĐ Ô tô</span>
            <input
              type="number"
              min={30}
              max={120}
              step={10}
              value={speedCar}
              onChange={(e) => setSpeedCar(Number(e.target.value))}
            />
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.35rem' }}>
          <button type="button" className="pill-btn" onClick={onClose}>
            Hủy
          </button>
          <button type="submit" className="pill-btn active" disabled={submitting}>
            {submitting ? 'Đang lưu R-Tree...' : 'Gửi lên CSDL R-Tree'}
          </button>
        </div>
      </form>
    </div>
  );
}
