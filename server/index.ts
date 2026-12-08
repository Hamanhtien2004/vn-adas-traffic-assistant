import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AiCameraRepository } from './cameraDb.ts';
import { createApiServer } from './app.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbFile = path.join(dataDir, 'vn_adas_cameras.db');
const repo = new AiCameraRepository(dbFile);
repo.seedDefaultHanoiCameras();

const port = Number(process.env.PORT ?? 3001);
const server = createApiServer(repo);

server.listen(port, '127.0.0.1', () => {
  console.log(`[VN-ADAS API] SQLite R-Tree server listening on http://127.0.0.1:${port}`);
});
