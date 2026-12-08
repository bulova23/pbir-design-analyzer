import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once, EventEmitter } from 'node:events';
import { createOwnedBackendShutdown } from '../vscode-extension/scripts/packaged-process-shutdown.mjs';

test('acceptance waits until its own backend closes before releasing extracted files', async () => {
  const child = spawn(process.execPath, ['-e', "process.on('SIGTERM',()=>setTimeout(()=>process.exit(0),50));setInterval(()=>{},1000);process.stdout.write('ready');"], { stdio: ['ignore', 'pipe', 'ignore'] });
  const shutdown = createOwnedBackendShutdown(child, 1000);
  let closed = false; child.once('close', () => { closed = true; });
  const closing = once(child, 'close');
  try {
    await once(child.stdout, 'data');
    await shutdown();
    assert.equal(closed, true, 'cleanup must wait for the process close event');
  } finally { if (!closed) child.kill('SIGKILL'); await closing; }
});
test('an already exited owned backend requires no kill', async () => {
  let killed = false;
  const child = new EventEmitter(); child.exitCode = null; child.signalCode = null; child.kill = () => { killed = true; };
  const shutdown = createOwnedBackendShutdown(child);
  child.exitCode = 0; child.emit('close', 0, null);
  await shutdown();
  assert.equal(killed, false);
});
test('shutdown escalates only its own unresponsive process and remains bounded', async () => {
  const child = new EventEmitter(); child.exitCode = null; child.signalCode = null; const signals = [];
  child.kill = signal => { signals.push(signal); if (signal === 'SIGKILL') setImmediate(() => child.emit('close', null, signal)); return true; };
  await createOwnedBackendShutdown(child, 15)();
  assert.deepEqual(signals, ['SIGTERM', 'SIGKILL']);
});
test('failure to stop the owned process is reported rather than treated as a clean exit', async () => {
  const child = new EventEmitter(); child.exitCode = null; child.signalCode = null; child.kill = () => true;
  await assert.rejects(createOwnedBackendShutdown(child, 10)(), /did not close/);
});

test('an exited parent still waits for inherited output streams to close', async () => {
  const child = spawn(process.execPath, ['-e', "const {spawn}=require('node:child_process');spawn(process.execPath,['-e','setTimeout(()=>{},300)'],{stdio:['ignore',1,2]});process.exit(0);"], { stdio: ['ignore', 'pipe', 'ignore'] });
  const shutdown = createOwnedBackendShutdown(child, 1000);
  let closed = false; child.once('close', () => { closed = true; });
  const closing = once(child, 'close');
  try {
    await once(child, 'exit');
    assert.equal(closed, false);
    await shutdown();
    assert.equal(closed, true, 'an exit code is not proof that inherited handles are closed');
  } finally { await closing; }
});

test('spawn errors remain failures after the tracked close event', async () => {
  const child = new EventEmitter(); child.exitCode = null; child.signalCode = null; child.kill = () => assert.fail('must not signal a closed process');
  const shutdown = createOwnedBackendShutdown(child);
  child.emit('error', new Error('spawn failed')); child.exitCode = -2; child.emit('close', -2, null);
  await assert.rejects(shutdown(), /spawn failed/);
});
