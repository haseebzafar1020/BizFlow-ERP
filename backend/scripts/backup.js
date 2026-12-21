import 'dotenv/config';
import { createBackup } from '../src/services/backup.js';

try {
  const backup = await createBackup();
  console.log(`Created backup ${backup.name}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
