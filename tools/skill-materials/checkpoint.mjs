import {createHash} from 'node:crypto';
import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

// The opt-in work directory contains raw wiki text. It is never a snapshot
// artifact. Reuse it only to finish a single run interrupted between batches.
export function withCheckpoint(client, directory, {onRead} = {}) {
  const request = client.request.bind(client);
  client.request = async parameters => {
    const url = client.url(parameters).href;
    const file = join(directory, createHash('sha256').update(url).digest('hex') + '.json');
    try {
      const data = JSON.parse(await readFile(file, 'utf8'));
      if (!data.query || data.error) throw new Error('Invalid acquisition checkpoint');
      await onRead?.(file);
      return data;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await mkdir(directory, {recursive: true, mode: 0o700});
    const data = await request(parameters);
    if (data.query && !data.error) {
      const temp = file + '.' + process.pid + '.tmp';
      await writeFile(temp, JSON.stringify(data), {mode: 0o600});
      await rename(temp, file);
    }
    return data;
  };
  return client;
}
