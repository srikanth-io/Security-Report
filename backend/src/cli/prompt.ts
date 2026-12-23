import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

/** Asks questions on the terminal; `secret` answers are not echoed. */
export function prompter() {
  let hidden = false;
  const output = new Writable({
    write(chunk, _enc, done) {
      if (!hidden) process.stdout.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: !!process.stdin.isTTY });
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (question: string, secret = false) => {
    process.stdout.write(question);
    hidden = secret;
    const { value } = await lines.next();
    hidden = false;
    if (secret) process.stdout.write('\n');
    return String(value ?? '');
  };
  return { ask, close: () => rl.close() };
}
