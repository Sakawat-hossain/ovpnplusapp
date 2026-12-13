import { createHash, createPublicKey, verify } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pipeline } from 'node:stream/promises';
import { shell } from 'electron';
import config from '@/config';
import { publicKey } from './windows-key.json';

const key = createPublicKey({ format: 'der', type: 'spki', key: Buffer.concat([
  Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(publicKey, 'base64'),
]) });
const endpoint = new URL('api/client/windows/', config.PanelURL);
let available;
let pending;
let ready;
let launching = false;

export function verifyRelease({ payload, signature }, channel) {
  if (typeof payload !== 'string' || !verify(null, Buffer.from(payload), key, Buffer.from(signature, 'base64'))) {
    throw Error('Invalid OVPNPlus release signature');
  }
  const item = JSON.parse(payload);
  if (!['stable', 'beta'].includes(channel) || item?.product !== 'OVPNPlus' ||
      item.arch !== process.arch || item.channel !== channel ||
      typeof item.version !== 'string' || typeof item.sha256 !== 'string' ||
      !/^\d+\.\d+\.\d+$/.test(item.version) || !/^[a-f0-9]{64}$/.test(item.sha256) ||
      !Number.isSafeInteger(item.size) || item.size <= 0 || item.size > 512 * 1024 ** 2) throw Error('Invalid release');
  return item;
}

async function get(path, signal) {
  if (endpoint.protocol !== 'https:') throw Error('HTTPS is required for updates');
  const response = await fetch(new URL(path, endpoint), { redirect: 'error', signal });
  if (!response.ok) throw Error('Update server unavailable');
  return response;
}

export async function windowsRelease(beta, newer) {
  let best;
  for (const channel of beta ? ['stable', 'beta'] : ['stable']) {
    const response = await get(`${process.arch}/${channel}`, AbortSignal.timeout(15000));
    if (response.status === 204) continue;
    const item = verifyRelease(await response.json(), channel);
    if (!best || newer(best.version, item.version)) best = item;
  }
  available = best;
  return { generic: { version: best?.version || '0.0.0', notes: best?.notes, releaseNotes: [] }, beta: best?.channel === 'beta' };
}

async function checkFile({ path, item }) {
  const digest = createHash('sha256');
  let size = 0;
  for await (const chunk of createReadStream(path)) {
    size += chunk.length;
    if (size > item.size) throw Error('Unexpected installer size');
    digest.update(chunk);
  }
  if (size !== item.size || digest.digest('hex') !== item.sha256) throw Error('Installer verification failed');
}

export function cancelWindowsDownload() {
  pending?.abort();
}

export async function downloadWindows(progress, current, newer) {
  const item = available;
  if (pending || launching || !item || !newer(current, item.version)) throw Error('Check for a newer release first');
  const controller = new AbortController();
  pending = controller;
  let directory;
  try {
    directory = await mkdtemp(join(tmpdir(), 'ovpn-update-'));
    const path = join(directory, 'OVPNPlus.exe');
    const response = await get('files/' + item.sha256, AbortSignal.any([controller.signal, AbortSignal.timeout(900000)]));
    let received = 0;
    let last = 0;
    async function* track(stream) {
      for await (const chunk of stream) {
        received += chunk.length;
        if (received > item.size) throw Error('Unexpected installer size');
        if (Date.now() - last >= 100) {
          progress(item.size, received);
          last = Date.now();
        }
        yield chunk;
      }
    }
    await pipeline(response.body, track, createWriteStream(path, { flags: 'wx' }));
    if (received !== item.size) throw Error('Unexpected installer size');
    await checkFile({ path, item });
    controller.signal.throwIfAborted();
    ready = { path, item };
    return path;
  } catch (error) {
    if (directory) await rm(directory, { recursive: true, force: true });
    if (!controller.signal.aborted) throw error;
  } finally { pending = null; }
}

export async function launchWindows(path) {
  if (launching || pending || !ready || ready.path !== path) throw Error('Download the signed update again');
  launching = true;
  try {
    await checkFile(ready);
    const error = await shell.openPath(path);
    if (error) throw Error(error);
    ready = undefined;
  } finally {
    launching = false;
  }
}
