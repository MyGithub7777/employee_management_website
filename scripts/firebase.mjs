import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { resolve, delimiter, dirname } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const env = { ...process.env };
const portableRoot = resolve('.tools/java21');
if (!env.JAVA_HOME && existsSync(portableRoot)) {
  const folder = readdirSync(portableRoot).find((name) => name.startsWith('jdk-'));
  if (folder) env.JAVA_HOME = resolve(portableRoot, folder);
}
env.PATH = `${dirname(process.execPath)}${delimiter}${env.JAVA_HOME ? resolve(env.JAVA_HOME, 'bin') + delimiter : ''}${env.PATH ?? env.Path ?? ''}`;
const args = process.argv.slice(2).map((arg) => arg.startsWith('node --test ')
  ? `"${process.execPath}" ${arg.slice(5)}` : arg);
const child = spawn(process.execPath, [require.resolve('firebase-tools/lib/bin/firebase.js'), ...args], {
  stdio: 'inherit', env,
});
child.on('error', () => { console.error('Unable to start Firebase CLI. Run npm ci and check Java 21.'); process.exitCode = 1; });
child.on('exit', (code) => { process.exitCode = code ?? 1; });
