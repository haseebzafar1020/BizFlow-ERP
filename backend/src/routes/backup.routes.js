// This file maps /api/backups requests to backup handlers.
// app.js mounts it; handlers return backup details or a local dump file.
import { Router } from 'express';
import { createBackupNow, downloadBackup, getBackups } from '../controllers/backup.controller.js';

const router = Router();

// List available database dumps; no request parameters are needed.
router.get('/', getBackups);
// Create a dump and return its file name and details.
router.post('/', createBackupNow);
// Download the named dump; only local requests may use this route.
router.get('/:name/download', downloadBackup);

// Export these endpoint mappings for app.js to mount.
export default router;
