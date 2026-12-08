import http from 'node:http';
import { URL } from 'node:url';
import type { AiCameraRepository } from './cameraDb.ts';

export interface ApiDispatchInput {
  method: string;
  url: string;
  body?: Record<string, unknown>;
}

export interface ApiDispatchResult {
  status: number;
  payload: unknown;
}

export function dispatchApiRequest(
  repo: AiCameraRepository,
  req: ApiDispatchInput
): ApiDispatchResult {
  if (req.method === 'OPTIONS') {
    return { status: 204, payload: {} };
  }

  const parsedUrl = new URL(req.url, 'http://127.0.0.1');
  const pathname = parsedUrl.pathname;

  if (req.method === 'GET' && pathname === '/api/health') {
    return {
      status: 200,
      payload: {
        status: 'ok',
        engine: 'SQLite R-Tree Spatial Index',
        totalCameras: repo.listAll().length,
      },
    };
  }

  if (req.method === 'GET' && pathname === '/api/cameras') {
    const cameras = repo.listAll();
    return { status: 200, payload: { cameras, count: cameras.length } };
  }

  if (req.method === 'GET' && pathname === '/api/cameras/nearby') {
    const lat = Number(parsedUrl.searchParams.get('lat'));
    const lng = Number(parsedUrl.searchParams.get('lng'));
    const radiusDeg = Number(parsedUrl.searchParams.get('radiusDeg') ?? '0.005');

    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      return { status: 400, payload: { error: 'Missing or invalid lat/lng query parameters' } };
    }
    return { status: 200, payload: repo.queryNearbyRTree(lat, lng, radiusDeg) };
  }

  if (req.method === 'POST' && pathname === '/api/cameras/report') {
    const body = req.body ?? {};
    const lat = Number(body.latitude);
    const lng = Number(body.longitude);
    const bearing = Number(body.bearing_angle ?? 0);
    const camType = Number(body.camera_type ?? 1) as 1 | 2 | 3;

    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      return { status: 400, payload: { error: 'Valid latitude and longitude are required' } };
    }

    const created = repo.addCommunityReport({
      latitude: lat,
      longitude: lng,
      bearing_angle: bearing,
      camera_type: camType,
      speed_limit_moto: Number(body.speed_limit_moto ?? 50),
      speed_limit_car: Number(body.speed_limit_car ?? 60),
      road_name: String(body.road_name ?? 'Điểm Camera Cộng đồng'),
    });
    return { status: 201, payload: created };
  }

  const verifyMatch = pathname.match(/^\/api\/cameras\/([0-9a-f-]+)\/verify$/i);
  if (req.method === 'PATCH' && verifyMatch) {
    const ok = repo.verifyCamera(verifyMatch[1]);
    return { status: ok ? 200 : 404, payload: { verified: ok } };
  }

  return { status: 404, payload: { error: 'Endpoint not found' } };
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf-8');
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

export function createApiServer(repo: AiCameraRepository): http.Server {
  return http.createServer(async (req, res) => {
    try {
      const body =
        req.method === 'POST' || req.method === 'PATCH' ? await readJsonBody(req) : undefined;
      const out = dispatchApiRequest(repo, {
        method: req.method ?? 'GET',
        url: req.url ?? '/',
        body,
      });
      sendJson(res, out.status, out.payload);
    } catch (err) {
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'Internal Server Error',
      });
    }
  });
}
