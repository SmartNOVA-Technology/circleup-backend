import {
  BadRequestException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
export const MAX_FILE_BYTES = 25_000_000;
export const FREE_QUOTA_BYTES = 500_000_000;
export const MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain',
};
export function fileName(value: string, mime: string) {
  const name = value.normalize('NFC').trim();
  if (
    !name ||
    Buffer.byteLength(name) > 255 ||
    /[\x00-\x1f\x7f/\\\u202a-\u202e\u2066-\u2069]/u.test(name) ||
    name.startsWith('.') ||
    name.endsWith('.') ||
    name.endsWith(' ')
  )
    throw new BadRequestException();
  const extension = name.split('.').at(-1)!.toLowerCase();
  if (
    !MIME[extension] ||
    MIME[extension] !== mime ||
    /\.(exe|dll|js|html?|svg|sh|bat|cmd|zip|rar|vbs|ps1)\./i.test(name)
  )
    throw new UnsupportedMediaTypeException();
  return { name, extension };
}
