import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppError } from './errors.js';

/** Lets a few heavy jobs run at once and makes the rest wait their turn. */
export class Queue {
  private active = 0;
  private waiting: (() => void)[] = [];
  constructor(
    private readonly limit: number,
    private readonly maxWaiting = 20,
  ) {}
  async run<T>(job: () => Promise<T>): Promise<T> {
    if (this.active >= this.limit) {
      if (this.waiting.length >= this.maxWaiting)
        throw new AppError('We are very busy right now. Please try again in a minute.', 503, 'busy');
      await new Promise<void>((go) => this.waiting.push(go));
    } else this.active++;
    try {
      return await job();
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.active--;
    }
  }
}
/** A private folder that is always deleted afterwards, whether the job works or not. */
export async function withFolder<T>(job: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), 'clearkit-'));
  try {
    return await job(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
export interface Result {
  code: number;
  output: string;
}
/** Runs a program without a shell, with a time limit. File names are never read as options or commands. */
export function run(
  cmd: string,
  args: string[],
  { cwd, timeout, env }: { cwd: string; timeout: number; env?: Record<string, string> },
): Promise<Result> {
  return new Promise((resolve, reject) => {
    // A dead proxy keeps documents from loading anything over the network.
    const dead = 'http://127.0.0.1:9';
    const p = spawn(cmd, args, {
      cwd,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        PATH: process.env.PATH ?? '',
        HOME: cwd,
        TMPDIR: cwd,
        LANG: 'C.UTF-8',
        http_proxy: dead,
        https_proxy: dead,
        ...env,
      },
    });
    let output = '',
      late = false;
    const keep = (b: Buffer) => {
      output = (output + b.toString()).slice(-8000);
    };
    p.stdout.on('data', keep);
    p.stderr.on('data', keep);
    const stop = () => {
      try {
        process.kill(-p.pid!, 'SIGKILL');
      } catch {
        /* already gone */
      }
    };
    const timer = setTimeout(() => {
      late = true;
      stop();
    }, timeout);
    p.on('error', (e: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(
        e.code === 'ENOENT'
          ? new AppError(
              `This tool is switched off because ${cmd} is not installed on the server.`,
              503,
              'not_installed',
            )
          : e,
      );
    });
    p.on('close', (code) => {
      clearTimeout(timer);
      if (late)
        reject(new AppError('This file took too long to process. Try a smaller one.', 422, 'timeout'));
      else resolve({ code: code ?? 1, output });
    });
  });
}
