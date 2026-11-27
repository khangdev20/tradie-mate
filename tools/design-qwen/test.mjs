// Quick manual test: node test.mjs <File.dc.html> "<instruction>"
// Spawns server.mjs, calls edit_design once, prints the result.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [file, instruction] = process.argv.slice(2);
if (!file || !instruction) {
  console.error('usage: node test.mjs <File.dc.html> "<instruction>"');
  process.exit(1);
}
const server = path.join(path.dirname(fileURLToPath(import.meta.url)), 'server.mjs');
const child = spawn('node', [server], { stdio: ['pipe', 'pipe', 'inherit'], env: process.env });
let buf = '';
child.stdout.on('data', (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const msg = JSON.parse(buf.slice(0, i));
    buf = buf.slice(i + 1);
    if (msg.id === 2) {
      console.log(msg.result.content[0].text);
      child.kill();
    }
  }
});
const send = (m) => child.stdin.write(JSON.stringify(m) + '\n');
send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '0' } } });
send({ jsonrpc: '2.0', method: 'notifications/initialized' });
send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'edit_design', arguments: { file, instruction } } });
