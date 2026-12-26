// This file starts the local Express server and schedules automatic backups.
// It binds to the loopback address by default so the API is local to this computer.
import 'dotenv/config';
import app from './app.js';
import { createBackup, listBackups } from './services/backup.js';


const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '127.0.0.1';
const DAY_MS = 24 * 60 * 60 * 1000;
const AUTO_BACKUP_INTERVAL_MS = 6 * 60 * 60 * 1000;

async function backupIfStale() {
  try {
    // Keep at least one recent backup; if none exists or it is over a day old, make one.
    const [newest] = await listBackups();
    const newestAt = newest ? Date.parse(newest.created_at) : NaN;
    if (!Number.isFinite(newestAt) || Date.now() - newestAt > DAY_MS) {
      await createBackup();
    }
  } catch (error) {
    console.warn(
      'Automatic backup failed:',
      error instanceof Error ? error.message : String(error)
    );
  }
}

const server = app.listen(PORT, HOST, () => {
  const address = server.address();
  if (!address || typeof address === 'string') {
    console.log(`Server running at ${address}`);
    return;
  }
  const host = address.family === 'IPv6' ? `[${address.address}]` : address.address;
  console.log(`Server running on http://${host}:${address.port}`);

  // Check for a stale backup at startup and then every six hours.
  if (process.env.AUTO_BACKUP !== '0') {
    void backupIfStale();
    setInterval(() => {
      void backupIfStale();
    }, AUTO_BACKUP_INTERVAL_MS);
  }
});

