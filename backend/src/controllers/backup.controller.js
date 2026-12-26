// This file handles requests to list, create, and download database backups.
// The backup routes call these handlers and return backup details or a dump file.
import { createBackup, getBackupFilePath, isBackupName, listBackups } from '../services/backup.js';

const localAddresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

// Take no input and return available backup files with their sizes and timestamps.
export async function getBackups(req, res) {
  try {
    res.json(await listBackups());
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Could not list backups' });
  }
}

// Take no input, create a database dump, and return its name, size, and timestamp.
export async function createBackupNow(req, res) {
  try {
    res.status(201).json(await createBackup());
  } catch (error) {
    res.status(500).json({ error: error.message || 'Could not create backup' });
  }
}

// Read the backup name from the URL and stream the file to a local caller.
// Reject remote callers and names that do not match the backup format.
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
