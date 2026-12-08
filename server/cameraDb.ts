import { createRequire } from 'node:module';
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as {
  DatabaseSync: typeof DatabaseSyncType;
};
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import type { AiCameraRecord, CameraTypeCode } from '../src/core/directionalGeofencing.ts';
import { HANOI_SEED_CAMERAS } from '../src/core/hanoiCamerasSeed.ts';

export interface NewCameraReportInput {
  latitude: number;
  longitude: number;
  bearing_angle: number;
  camera_type: CameraTypeCode;
  speed_limit_moto: number;
  speed_limit_car: number;
  road_name: string;
}

/**
 * Section 4.2 & 5.1: Local/Server Spatial Camera Repository backed by SQLite R-Tree.
 * Spatial bounding-box lookups complete in < 2 milliseconds even at 10,000+ rows.
 */
export class AiCameraRepository {
  private db: DatabaseSyncType;

  constructor(dbPath = ':memory:') {
    this.db = new DatabaseSync(dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS ai_cameras (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        camera_id TEXT NOT NULL UNIQUE,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        bearing_angle REAL NOT NULL CHECK (bearing_angle >= 0.0 AND bearing_angle <= 360.0),
        camera_type INTEGER NOT NULL CHECK (camera_type IN (1, 2, 3)),
        speed_limit_moto INTEGER NOT NULL,
        speed_limit_car INTEGER NOT NULL,
        road_name TEXT NOT NULL,
        is_verified INTEGER NOT NULL DEFAULT 0 CHECK (is_verified IN (0, 1))
      );

      CREATE VIRTUAL TABLE IF NOT EXISTS cameras_rtree USING rtree(
        id,
        minLat, maxLat,
        minLng, maxLng
      );
    `);
  }

  seedDefaultHanoiCameras(): void {
    const countRow = this.db
      .prepare('SELECT COUNT(*) as cnt FROM ai_cameras')
      .get() as { cnt: number };
    if (countRow.cnt > 0) return;

    const insertCam = this.db.prepare(`
      INSERT INTO ai_cameras (
        camera_id, latitude, longitude, bearing_angle,
        camera_type, speed_limit_moto, speed_limit_car, road_name, is_verified
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertRTree = this.db.prepare(`
      INSERT INTO cameras_rtree (id, minLat, maxLat, minLng, maxLng)
      VALUES (?, ?, ?, ?, ?)
    `);

    this.db.exec('BEGIN TRANSACTION');
    try {
      for (const cam of HANOI_SEED_CAMERAS) {
        const res = insertCam.run(
          cam.camera_id,
          cam.latitude,
          cam.longitude,
          cam.bearing_angle,
          cam.camera_type,
          cam.speed_limit_moto,
          cam.speed_limit_car,
          cam.road_name,
          cam.is_verified
        );
        const rowId = Number(res.lastInsertRowid);
        insertRTree.run(rowId, cam.latitude, cam.latitude, cam.longitude, cam.longitude);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  listAll(): AiCameraRecord[] {
    const rows = this.db
      .prepare(`
        SELECT camera_id, latitude, longitude, bearing_angle,
               camera_type, speed_limit_moto, speed_limit_car, road_name, is_verified
        FROM ai_cameras
        ORDER BY is_verified DESC, id ASC
      `)
      .all() as unknown as AiCameraRecord[];
    return rows;
  }

  queryNearbyRTree(
    lat: number,
    lng: number,
    radiusDeg = 0.005
  ): { cameras: AiCameraRecord[]; queryTimeMs: number } {
    const t0 = performance.now();
    const minLat = lat - radiusDeg;
    const maxLat = lat + radiusDeg;
    const minLng = lng - radiusDeg;
    const maxLng = lng + radiusDeg;

    const rows = this.db
      .prepare(`
        SELECT c.camera_id, c.latitude, c.longitude, c.bearing_angle,
               c.camera_type, c.speed_limit_moto, c.speed_limit_car, c.road_name, c.is_verified
        FROM cameras_rtree r
        JOIN ai_cameras c ON c.id = r.id
        WHERE r.maxLat >= ? AND r.minLat <= ?
          AND r.maxLng >= ? AND r.minLng <= ?
      `)
      .all(minLat, maxLat, minLng, maxLng) as unknown as AiCameraRecord[];

    const queryTimeMs = Math.round((performance.now() - t0) * 1000) / 1000;
    return { cameras: rows, queryTimeMs };
  }

  addCommunityReport(input: NewCameraReportInput): AiCameraRecord {
    const camera_id = randomUUID();
    const bearing = ((input.bearing_angle % 360) + 360) % 360;
    const camera_type: CameraTypeCode =
      input.camera_type === 2 || input.camera_type === 3 ? input.camera_type : 1;

    const insertCam = this.db.prepare(`
      INSERT INTO ai_cameras (
        camera_id, latitude, longitude, bearing_angle,
        camera_type, speed_limit_moto, speed_limit_car, road_name, is_verified
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
    `);
    const insertRTree = this.db.prepare(`
      INSERT INTO cameras_rtree (id, minLat, maxLat, minLng, maxLng)
      VALUES (?, ?, ?, ?, ?)
    `);

    const res = insertCam.run(
      camera_id,
      input.latitude,
      input.longitude,
      bearing,
      camera_type,
      input.speed_limit_moto,
      input.speed_limit_car,
      input.road_name.trim() || 'Điểm Camera Cộng đồng'
    );
    const rowId = Number(res.lastInsertRowid);
    insertRTree.run(rowId, input.latitude, input.latitude, input.longitude, input.longitude);

    return {
      camera_id,
      latitude: input.latitude,
      longitude: input.longitude,
      bearing_angle: bearing,
      camera_type,
      speed_limit_moto: input.speed_limit_moto,
      speed_limit_car: input.speed_limit_car,
      road_name: input.road_name.trim() || 'Điểm Camera Cộng đồng',
      is_verified: 0,
    };
  }

  verifyCamera(cameraId: string): boolean {
    const res = this.db
      .prepare('UPDATE ai_cameras SET is_verified = 1 WHERE camera_id = ?')
      .run(cameraId);
    return Number(res.changes) > 0;
  }

  close(): void {
    this.db.close();
  }
}
