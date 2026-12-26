// This file tests database backup creation, cleanup, and retention.
// It uses a temporary folder and a fake pg_dump runner, not the shop database.
import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';
import { mkdtemp, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { database, resetDatabase } from './use-pglite.js';

const { createBackup, listBackups } = await import('../src/services/backup.js');

const envKeys = ['DATABASE_URL', 'BACKUP_DIR', 'BACKUP_KEEP', 'PGPASSWORD', 'PG_DUMP_PATH'];
let originalEnv;
let backupDirectory;

function backupName(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return `erp_db_${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(
    date.getHours()
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}.dump`;
}

async function writeBackupFile(name, modifiedAt) {
  const path = join(backupDirectory, name);
  await writeFile(path, 'old backup');
  await utimes(path, modifiedAt, modifiedAt);
}

beforeEach(async () => {
  await resetDatabase();
  originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  backupDirectory = await mkdtemp(join(tmpdir(), 'bizflow-pglite-backup-'));
  process.env.DATABASE_URL = 'postgresql://backup-user:backup-password@db.invalid:5544/erp_test';
  process.env.BACKUP_DIR = backupDirectory;
  process.env.BACKUP_KEEP = '2';
  process.env.PGPASSWORD = 'ambient-password';
  process.env.PG_DUMP_PATH = 'fake-pg_dump';
});

afterEach(async () => {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  await rm(backupDirectory, { recursive: true, force: true });
});

after(async () => {
  await database.close();
});

test('createBackup injects the password only into env and honors BACKUP_KEEP', async () => {
  const oldNames = [
    'erp_db_2024-06-10_120000.dump',
    'erp_db_2024-06-11_120000.dump',
    'erp_db_2024-06-12_120000.dump',
  ];
  await writeBackupFile(oldNames[0], new Date(2024, 5, 10, 12));
  await writeBackupFile(oldNames[1], new Date(2024, 5, 11, 12));
  await writeBackupFile(oldNames[2], new Date(2024, 5, 12, 12));

  const now = new Date(2024, 5, 15, 12, 34, 56);
  let invocation;
  const runner = async (command, args, options) => {
    invocation = { command, args, options };
    const file = args[args.indexOf('-f') + 1];
    await writeFile(file, 'backup dump');
    await utimes(file, now, now);
  };
  const backup = await createBackup({ runner, now });

  // Injected local noon timestamp is fixed and avoids timezone/midnight boundaries.
  assert.equal(backup.name, backupName(now));
  assert.equal(invocation.command, 'fake-pg_dump');
  // Connection details become pg_dump flags; the password is not present in the args.
  assert.deepEqual(invocation.args, [
    '-h',
    'db.invalid',
    '-p',
    '5544',
    '-U',
    'backup-user',
    '-d',
    'erp_test',
    '-F',
    'c',
    '-f',
    join(backupDirectory, backupName(now)),
  ]);
  assert.equal(invocation.options.env.PGPASSWORD, 'backup-password');
  assert.equal(invocation.options.env.DATABASE_URL, undefined);
  assert.equal(invocation.args.includes('backup-password'), false);

  const backups = await listBackups();
  // BACKUP_KEEP=2 retains the new June 15 dump and the newest old dump from June 12.
  assert.deepEqual(
    backups.map(({ name }) => name),
    [backupName(now), oldNames[2]]
  );
  // Pruning leaves exactly two matching backup files on disk.
  assert.deepEqual((await readdir(backupDirectory)).sort(), [backupName(now), oldNames[2]].sort());
});

test('createBackup removes a partial dump when its injected runner fails', async () => {
  const now = new Date(2024, 5, 16, 12, 0, 0);
  let partialFile;
  const runner = async (_command, args) => {
    partialFile = args[args.indexOf('-f') + 1];
    await writeFile(partialFile, 'incomplete');
    throw new Error('injected pg_dump failure');
  };

  await assert.rejects(
    createBackup({ runner, now }),
    /pg_dump failed\. Check DATABASE_URL, PG_DUMP_PATH, and database access\./
  );
  // The fake process wrote a partial file, and the service must remove it on failure.
  await assert.rejects(stat(partialFile), { code: 'ENOENT' });
  // Failed backup does not leave any matching dump in the directory.
  assert.deepEqual(await readdir(backupDirectory), []);
});
