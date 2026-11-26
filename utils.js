import { timingSafeEqual } from 'node:crypto';
import { extname } from 'node:path';
export function authorized(header, token) {
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return false;
  const a = Buffer.from(header.slice(7)), b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}
const video = new Set(['.mp4','.mov','.webm','.mkv','.m4v','.avi','.3gp']);
const image = new Set(['.png','.jpg','.jpeg','.webp','.gif']);
const audio = new Set(['.mp3','.ogg','.opus','.wav','.m4a','.aac','.flac']);
export function extension(name, field) {
  const ext = extname(name || '').toLowerCase();
  const allowed = field === 'audio' ? audio : field === 'video' ? video : field === 'image' ? image : new Set();
  if (!allowed.has(ext)) throw new Error('Formato de archivo no admitido');
  return ext;
}
export function optionsFor(fields, body = {}) {
  const v = fields.video?.[0], i = fields.image?.[0], a = fields.audio?.[0];
  if ((!v && !i) || (v && i)) throw new Error('Envía video o image, no ambos');
  if (i && !a) throw new Error('Una imagen necesita un audio');
  const durationSec = body.duration === undefined ? 10 : Number(body.duration);
  if (!Number.isFinite(durationSec) || durationSec < 0.5 || durationSec > 10) throw new Error('duration debe estar entre 0.5 y 10 segundos');
  const fit = body.fit ?? 'contain';
  if (!['contain','cover'].includes(fit)) throw new Error('fit debe ser contain o cover');
  return { filePath: (v || i).path, ...(a ? {audioPath:a.path} : {useVideoAudio:true}), durationSec, maxDurationSec:10, fit };
}
