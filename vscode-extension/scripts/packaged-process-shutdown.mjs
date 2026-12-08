// Call immediately after spawn. Exit codes do not prove inherited stdio is closed.
// Acceptance owns this ChildProcess object; never resolve or signal another PID.
export function createOwnedBackendShutdown(child, timeoutMs = 5000) {
  let hasClosed = false;
  let processError;
  let resolveClose;
  const closed = new Promise(resolve => { resolveClose = resolve; });
  const failed = error => { processError = error; };
  child.on('error', failed);
  child.once('close', () => {
    hasClosed = true;
    child.removeListener('error', failed);
    resolveClose();
  });
  let stopping;
  const running = () => child.exitCode === null && child.signalCode === null;
  return function stopOwnedBackend() {
    if (hasClosed) return processError ? Promise.reject(processError) : Promise.resolve();
    if (stopping) return stopping;
    stopping = new Promise((resolve, reject) => {
      let timer;
      let finished = false;
      const finish = error => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        if (error) reject(error); else resolve();
      };
      closed.then(() => finish(processError));
      timer = setTimeout(() => {
        timer = setTimeout(() => finish(new Error('Owned packaged backend did not close')), timeoutMs);
        if (running()) {
          try { child.kill('SIGKILL'); } catch (error) { finish(error); }
        }
      }, timeoutMs);
      if (running()) {
        try { child.kill('SIGTERM'); } catch (error) { finish(error); }
      }
    });
    return stopping;
  };
}
