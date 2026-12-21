import { createBackup, getBackupFilePath, isBackupName, listBackups } from '../services/backup.js';

const localAddresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export async function getBackups(req, res) {
  try {
    res.json(await listBackups());
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Could not list backups' });
  }
}

export async function createBackupNow(req, res) {
  try {
    res.status(201).json(await createBackup());
  } catch (error) {
    res.status(500).json({ error: error.message || 'Could not create backup' });
  }
}

export function downloadBackup(req, res) {
  const { name } = req.params;
  if (!localAddresses.has(req.ip) || !isBackupName(name)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  return res.download(getBackupFilePath(name), name, (error) => {
    if (!error) return;
    if (res.headersSent) return res.destroy(error);
    if (error.code === 'ENOENT') return res.status(404).json({ error: 'Backup not found' });
    return res.status(500).json({ error: 'Could not download backup' });
  });
}
