import { describe, expect, it } from 'vitest';
import { AiCameraRepository } from '../server/cameraDb';
import { dispatchApiRequest } from '../server/app';
import type { AiCameraRecord } from '../src/core/directionalGeofencing';

describe('SQLite R-Tree AI Camera Repository & REST API (Section 5.1 & 5.2)', () => {
  it('seeds verified Hanoi penalty cameras and executes R-Tree spatial queries in < 10ms', () => {
    const repo = new AiCameraRepository(':memory:');
    repo.seedDefaultHanoiCameras();

    const all = repo.listAll();
    expect(all.length).toBeGreaterThanOrEqual(16);

    // Query near Phạm Hùng - Tôn Thất Thuyết / Bến xe Mỹ Đình (±0.005 deg ~ 550m)
    const { cameras, queryTimeMs } = repo.queryNearbyRTree(21.0310, 105.7795, 0.005);
    expect(cameras.length).toBeGreaterThanOrEqual(3);
    expect(queryTimeMs).toBeLessThan(10);
    // Distant Giải Phóng / Thanh Xuân cameras must NOT appear in R-Tree bounding box
    expect(cameras.some((c) => c.road_name.includes('Giải Phóng'))).toBe(false);
    repo.close();
  });

  it('accepts community camera reports (is_verified=0) via API handler and indexes them in R-Tree', () => {
    const repo = new AiCameraRepository(':memory:');
    repo.seedDefaultHanoiCameras();

    try {
      const reportRes = dispatchApiRequest(repo, {
        method: 'POST',
        url: '/api/cameras/report',
        body: {
          latitude: 21.0352,
          longitude: 105.7831,
          bearing_angle: 95,
          camera_type: 2,
          speed_limit_moto: 50,
          speed_limit_car: 60,
          road_name: 'Xuân Thủy - Chợ Nhà Xanh (Cộng đồng đóng góp)',
        },
      });
      expect(reportRes.status).toBe(201);
      const created = reportRes.payload as AiCameraRecord;
      expect(created.is_verified).toBe(0);
      expect(created.camera_id).toMatch(/^[0-9a-f-]{36}$/i);

      // Must immediately be discoverable via R-Tree spatial endpoint
      const nearbyRes = dispatchApiRequest(repo, {
        method: 'GET',
        url: '/api/cameras/nearby?lat=21.0352&lng=105.7831&radiusDeg=0.003',
      });
      expect(nearbyRes.status).toBe(200);
      const nearbyData = nearbyRes.payload as { cameras: AiCameraRecord[]; queryTimeMs: number };
      expect(nearbyData.cameras.some((c) => c.camera_id === created.camera_id)).toBe(true);

      // Admin verify endpoint flips is_verified -> 1
      const verifyRes = dispatchApiRequest(repo, {
        method: 'PATCH',
        url: `/api/cameras/${created.camera_id}/verify`,
      });
      expect(verifyRes.status).toBe(200);
    } finally {
      repo.close();
    }
  });
});
