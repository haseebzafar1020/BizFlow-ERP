import { execFile as execFileCallback } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFile = promisify(execFileCallback);
const backupNamePattern = /^erp_db_\d{4}-\d{2}-\d{2}_\d{6}\.dump$/;
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
let backupInProgress;

export const getBackupDirectory = () =>
  path.resolve(process.env.BACKUP_DIR || path.join(projectRoot, 'backups'));

export const isBackupName = (name) => backupNamePattern.test(name);

export function getBackupFilePath(name) {
  if (!isBackupName(name)) throw new Error('Invalid backup name');
  return path.join(getBackupDirectory(), name);
}

function getConnectionDetails() {
  try {
    const url = new URL(process.env.DATABASE_URL);
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error();

    const host = url.hostname.replace(/^\[|\]$/g, '');
    const user = decodeURIComponent(url.username);
    const password = decodeURIComponent(url.password);
    const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
    if (!host || !user || !database) throw new Error();

    return { host, port: url.port || '5432', user, password, database };
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL for backups.');
  }
}

function localTimestamp(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(
    date.getHours()
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function getKeepCount() {
  const value = Number(process.env.BACKUP_KEEP ?? 30);
  return Number.isSafeInteger(value) && value >= 1 ? value : 30;
}

export async function listBackups() {
  const directory = getBackupDirectory();
  let entries;
  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw new Error('Could not read the backup directory.');
  }

  const backups = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && isBackupName(entry.name))
      .map(async (entry) => {
        const stats = await fs.stat(path.join(directory, entry.name));
        return {
          name: entry.name,
          size: stats.size,
          created_at: stats.mtime.toISOString(),
          modified_at: stats.mtimeMs,
        };
      })
  );

  return backups
    .sort((a, b) => b.modified_at - a.modified_at || b.name.localeCompare(a.name))
    .map(({ name, size, created_at }) => ({ name, size, created_at }));
}

async function pruneBackups() {
  const backups = await listBackups();
  for (const backup of backups.slice(getKeepCount())) {
    await fs.unlink(getBackupFilePath(backup.name));
  }
}

async function createBackupNow({ runner = execFile, now = new Date() } = {}) {
  const { host, port, user, password, database } = getConnectionDetails();
  const directory = getBackupDirectory();
  try {
    await fs.mkdir(directory, { recursive: true });
  } catch {
    throw new Error('Could not create the backup directory.');
  }

  const name = `erp_db_${localTimestamp(now)}.dump`;
  const file = getBackupFilePath(name);
  try {
    await fs.stat(file);
    throw new Error('A backup with this timestamp already exists. Retry shortly.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const childEnv = { ...process.env };
  delete childEnv.DATABASE_URL;
  const args = ['-h', host, '-p', port, '-U', user, '-d', database, '-F', 'c', '-f', file];
  try {
    await runner(process.env.PG_DUMP_PATH || 'pg_dump', args, {
      env: { ...childEnv, PGPASSWORD: password },
      windowsHide: true,
    });
    const stats = await fs.stat(file);
    if (!stats.isFile()) throw new Error();
  } catch (error) {
    console.error('pg_dump error:', error.code, error.stderr || error.message);
    await fs.rm(file, { force: true }).catch(() => {});
    throw new Error('pg_dump failed. Check DATABASE_URL, PG_DUMP_PATH, and database access.');
  }

  const stats = await fs.stat(file);
  const backup = { name, size: stats.size, created_at: stats.mtime.toISOString() };
  try {
    await pruneBackups();
  } catch (error) {
    console.error('Backup prune error:', error);
    console.warn('Backup was created, but old backups could not be removed.');
  }
  return backup;
}

export function createBackup(options) {
  if (!backupInProgress) {
    backupInProgress = createBackupNow(options).finally(() => {
      backupInProgress = undefined;
    });
  }
  return backupInProgress;
}
