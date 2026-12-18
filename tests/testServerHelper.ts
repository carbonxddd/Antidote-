import { spawn, type ChildProcess } from 'node:child_process';
import net from 'node:net';

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

async function isReachable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(800) });
    return res.ok;
  } catch {
    return false;
  }
}

export interface RunningAntidoteServer {
  baseUrl: string;
  close: () => Promise<void>;
}

export async function startAntidoteTestServer(
  opts: { forceNew?: boolean; env?: Record<string, string> } = {}
): Promise<RunningAntidoteServer> {
  if (!opts.forceNew && (await isReachable('http://127.0.0.1:3000/api/health'))) {
    return {
      baseUrl: 'http://127.0.0.1:3000',
      close: async () => {},
    };
  }

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  let stderr = '';
  const child: ChildProcess = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: 'production',
      GEMINI_API_KEY: '',
      ...opts.env,
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  child.stderr?.on('data', (d) => {
    stderr += d.toString();
  });

  const close = async () => {
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 1500);
      child.once('exit', () => {
        clearTimeout(timer);
        resolve(undefined);
      });
    });
  };

  try {
    const deadline = Date.now() + 15_000;
    let ready = false;
    while (Date.now() < deadline) {
      if (await isReachable(`${baseUrl}/api/health`)) {
        ready = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    if (!ready) {
      throw new Error(`Test server failed to start on ${baseUrl}: ${stderr}`);
    }
    return { baseUrl, close };
  } catch (err) {
    await close();
    throw err;
  }
}

export async function withAntidoteTestServer(
  fn: (baseUrl: string) => Promise<void>,
  opts: { forceNew?: boolean; env?: Record<string, string> } = {}
): Promise<void> {
  const srv = await startAntidoteTestServer(opts);
  try {
    await fn(srv.baseUrl);
  } finally {
    await srv.close();
  }
}
