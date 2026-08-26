require('dotenv').config({ path: require('path').join(__dirname, '..', '.env.local') });
const { spawnSync } = require('child_process');
const [cmd, ...args] = process.argv.slice(2);
const result = spawnSync(cmd, args, { stdio: 'inherit', shell: true, env: process.env });
process.exit(result.status ?? 1);
