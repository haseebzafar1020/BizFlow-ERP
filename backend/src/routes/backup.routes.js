import { Router } from 'express';
import { createBackupNow, downloadBackup, getBackups } from '../controllers/backup.controller.js';

const router = Router();

router.get('/', getBackups);
router.post('/', createBackupNow);
router.get('/:name/download', downloadBackup);

export default router;
