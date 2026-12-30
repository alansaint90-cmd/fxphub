import { spawn } from 'node:child_process';
import { run } from './smart-ia-notifications.mjs';
const app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start'], { stdio: 'inherit' });
app.on('exit', code => process.exit(code ?? 1));
for (const signal of ['SIGTERM','SIGINT']) process.on(signal, () => { app.kill(signal); process.exit(0); });
run().catch(() => { console.error('Smart IA: worker interrompido.'); app.kill(); process.exit(1); });
