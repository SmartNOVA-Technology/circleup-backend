import 'dotenv/config';
import { validateEnvironment } from '../src/config/environment.js';
// Fail closed until the approved ManagementStaff schema and first-login flags exist.
try {
  const env = validateEnvironment(process.env);
  if (!env.BOOTSTRAP_SUPER_ADMIN_ENABLED)
    console.log('SUPER_ADMIN bootstrap disabled');
  else
    throw new Error(
      'BLOCKED: approved ManagementStaff schema required; no database writes performed',
    );
} catch {
  console.error(
    'SUPER_ADMIN bootstrap unavailable: check configuration and approved schema readiness',
  );
  process.exitCode = 1;
}
