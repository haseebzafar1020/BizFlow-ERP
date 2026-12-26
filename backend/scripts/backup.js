// This script makes one database backup using the shared backup service.
// Run it manually when the shop needs an extra backup outside the schedule.
import 'dotenv/config';
import { createBackup } from '../src/services/backup.js';

try {
  const backup = await createBackup();
  console.log(`Created backup ${backup.name}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
