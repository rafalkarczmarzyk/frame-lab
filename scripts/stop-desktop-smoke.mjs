import { once } from 'node:events';

export async function stopDesktopSmoke(app) {
  if (!app) return;
  const child = app.process();
  const running = () => child.exitCode === null && child.signalCode === null;
  if (!running()) return;

  const exited = once(child, 'exit', {
    signal: globalThis.AbortSignal.timeout(5_000),
  });
  // A failed assertion can leave edits in the disposable test profile.
  void app
    .evaluate(({ app }) => {
      globalThis.setImmediate(() => app.exit(0));
    })
    .catch(() => {});
  try {
    await exited;
  } catch (error) {
    if (error.name !== 'AbortError') throw error;
    if (!running()) return;
    const killed = once(child, 'exit', {
      signal: globalThis.AbortSignal.timeout(5_000),
    });
    child.kill('SIGKILL');
    await killed;
  }
}
