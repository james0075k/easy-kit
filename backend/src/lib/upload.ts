import type { MultipartFile } from '@fastify/multipart';
import type { FastifyRequest } from 'fastify';
import { AppError } from './errors.js';

export interface Upload {
  data: Buffer;
  ext: string;
  fields: Record<string, string>;
}
const zip = (b: Buffer) => b.readUInt32BE(0) === 0x504b0304;
const ole = (b: Buffer) => b.readUInt32BE(0) === 0xd0cf11e0;
/** The first bytes must match the name, so a renamed file is turned away early. */
const looksRight: Record<string, (b: Buffer) => boolean> = {
  pdf: (b) => b.subarray(0, 1024).includes('%PDF-'),
  docx: zip,
  pptx: zip,
  xlsx: zip,
  odt: zip,
  odp: zip,
  ods: zip,
  doc: ole,
  ppt: ole,
  xls: ole,
  rtf: (b) => b.subarray(0, 5).toString() === '{\\rtf',
};
export async function readUpload(req: FastifyRequest, allowed: string[], strict = true): Promise<Upload> {
  if (!req.isMultipart()) throw new AppError('Send the file as a form upload.', 415, 'not_multipart');
  let file: MultipartFile | undefined;
  const fields: Record<string, string> = {};
  let data: Buffer | undefined;
  for await (const p of req.parts()) {
    if (p.type === 'file') {
      if (data) throw new AppError('Send one file at a time.');
      file = p;
      data = await p.toBuffer();
    } else fields[p.fieldname] = String(p.value).slice(0, 200);
  }
  if (!file || !data?.length) throw new AppError('Choose a file first.');
  const ext = file.filename.split('.').pop()?.toLowerCase() ?? '';
  if (!allowed.includes(ext))
    throw new AppError(
      `This tool takes ${allowed.map((a) => a.toUpperCase()).join(', ')} files.`,
      415,
      'wrong_type',
    );
  if (strict && (data.length < 8 || !looksRight[ext]?.(data)))
    throw new AppError(`This does not look like a real ${ext.toUpperCase()} file.`, 415, 'wrong_type');
  return { data, ext, fields };
}
