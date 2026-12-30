import { readFile, open } from 'node:fs/promises';
import { crc32 } from 'node:zlib';
import sharp from 'sharp';
import { open as zipOpen, type ZipFile, type Entry } from 'yauzl';
import { XMLValidator, XMLParser } from 'fast-xml-parser';
import { posix } from 'node:path';
import { PDFDocument, PDFDict, PDFArray, PDFName } from 'pdf-lib';
import { MIME } from './policy.js';
export class FileFormatError extends Error {}
const invalid = () => {
  throw new FileFormatError('Unverified format');
};
// Worker-only parsing: bounded files on private scratch disk, never API body buffering.
export async function verifyFormat(
  path: string,
  extension: string,
  signal: AbortSignal,
): Promise<string> {
  signal.throwIfAborted();
  const data = await readFile(path, { signal });
  if (
    !['docx', 'xlsx'].includes(extension) &&
    data.includes(Buffer.from('504b0304', 'hex')) &&
    data.includes(Buffer.from('504b0506', 'hex'))
  )
    invalid();
  if (['jpg', 'jpeg', 'png', 'webp'].includes(extension)) {
    if (extension === 'png') {
      if (!data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')))
        invalid();
      let at = 8,
        ended = false;
      while (at + 12 <= data.length) {
        const length = data.readUInt32BE(at),
          end = at + 12 + length;
        if (end > data.length) invalid();
        if (
          crc32(data.subarray(at + 4, end - 4)) !== data.readUInt32BE(end - 4)
        )
          invalid();
        const tag = data.toString('ascii', at + 4, at + 8);
        at = end;
        if (tag === 'IEND') {
          ended = length === 0 && at === data.length;
          break;
        }
      }
      if (!ended) invalid();
    } else if (extension === 'webp') {
      if (
        data.toString('ascii', 0, 4) !== 'RIFF' ||
        data.toString('ascii', 8, 12) !== 'WEBP' ||
        data.readUInt32LE(4) + 8 !== data.length
      )
        invalid();
    } else if (
      data[0] !== 255 ||
      data[1] !== 216 ||
      data[data.length - 2] !== 255 ||
      data[data.length - 1] !== 217
    )
      invalid();
    const image = sharp(path, {
      failOn: 'warning',
      limitInputPixels: 16_000_000,
    });
    image.timeout({ seconds: 10 });
    const m = await image.metadata();
    if (
      m.format !== (extension === 'jpg' ? 'jpeg' : extension) ||
      (m.pages ?? 1) !== 1
    )
      invalid();
    await image.stats();
  } else if (extension === 'txt') {
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(data);
    } catch {
      return invalid();
    }
    if (
      !text.trim() ||
      /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]|<[!?a-z/][^>]*>|^\s*(?:#!|<\?php|@echo|powershell\b|(?:import|export)\s|(?:const|let|var|function)\s)/im.test(
        text,
      )
    )
      invalid();
  } else if (extension === 'pdf') {
    if (
      !data
        .subarray(0, 8)
        .toString('ascii')
        .match(/^%PDF-1\.[0-7]/) ||
      !/%%EOF\s*$/.test(data.subarray(-128).toString('ascii'))
    )
      invalid();
    let doc: PDFDocument;
    try {
      doc = await PDFDocument.load(data, {
        ignoreEncryption: false,
        throwOnInvalidObject: true,
        updateMetadata: false,
      });
    } catch {
      return invalid();
    }
    const seen = new Set<unknown>();
    const inspect = (value: unknown) => {
      if (seen.has(value)) return;
      seen.add(value);
      if (value instanceof PDFDict)
        for (const [key, child] of value.entries()) {
          if (
            /^(JavaScript|JS|OpenAction|AA|Launch|EmbeddedFiles|EF|RichMedia|XFA|URI|GoToR|SubmitForm|ImportData)$/i.test(
              key.decodeText(),
            )
          )
            invalid();
          inspect(child);
        }
      else if (value instanceof PDFArray)
        for (let i = 0; i < value.size(); i++) inspect(value.get(i));
      else if (
        value instanceof PDFName &&
        /^(JavaScript|Launch|RichMedia|EmbeddedFile)$/i.test(value.decodeText())
      )
        invalid();
      else if (value && typeof value === 'object' && 'dict' in value)
        inspect(value.dict);
    };
    for (const [, value] of doc.context.enumerateIndirectObjects())
      inspect(value);
    if (doc.getPageCount() < 1) invalid();
  } else if (extension === 'docx' || extension === 'xlsx') {
    if (
      !data.subarray(0, 4).equals(Buffer.from('504b0304', 'hex')) ||
      data.length < 22 ||
      data.readUInt32LE(data.length - 22) !== 0x06054b50 ||
      data.readUInt16LE(data.length - 2) !== 0
    )
      invalid();
    await verifyOffice(path, extension, signal);
  } else invalid();
  signal.throwIfAborted();
  return MIME[extension]!;
}
async function verifyOffice(path: string, ext: string, signal: AbortSignal) {
  const zip = await new Promise<ZipFile>((resolve, reject) =>
    zipOpen(
      path,
      { lazyEntries: true, validateEntrySizes: true, strictFileNames: true },
      (e, z) => (e ? reject(e) : resolve(z!)),
    ),
  );
  const fd = await open(path, 'r');
  const names = new Set<string>();
  const xmlParts = new Map<string, string>();
  let total = 0,
    count = 0,
    contentTypes = '';
  try {
    await new Promise<void>((resolve, reject) => {
      const abort = () => {
        zip.close();
        reject(new Error('Aborted'));
      };
      signal.addEventListener('abort', abort, { once: true });
      const fail = (e: unknown) => {
        signal.removeEventListener('abort', abort);
        zip.close();
        reject(e);
      };
      zip.on('error', fail);
      zip.on('end', () => {
        signal.removeEventListener('abort', abort);
        resolve();
      });
      zip.on('entry', (entry: Entry) => {
        void (async () => {
          signal.throwIfAborted();
          const name = entry.fileName;
          if (
            ++count > 2000 ||
            names.has(name.toLowerCase()) ||
            entry.generalPurposeBitFlag & 1 ||
            ![0, 8].includes(entry.compressionMethod) ||
            entry.uncompressedSize > 8_000_000 ||
            entry.uncompressedSize > Math.max(1, entry.compressedSize) * 200 ||
            (total += entry.uncompressedSize) > 100_000_000 ||
            /(?:^|\/)(?:vba|activex|embeddings)|\.(?:bin|exe|dll|js|vbs|html?|svg|zip|rar|7z)$/i.test(
              name,
            )
          )
            invalid();
          names.add(name.toLowerCase());
          const header = Buffer.alloc(30);
          await fd.read(header, 0, 30, entry.relativeOffsetOfLocalHeader);
          if (header.readUInt32LE(0) !== 0x04034b50) invalid();
          const nameBytes = Buffer.alloc(header.readUInt16LE(26));
          await fd.read(
            nameBytes,
            0,
            nameBytes.length,
            entry.relativeOffsetOfLocalHeader + 30,
          );
          if (nameBytes.toString('utf8') !== name) invalid();
          const stream = await new Promise<NodeJS.ReadableStream>((res, rej) =>
            zip.openReadStream(entry, (e, s) => (e ? rej(e) : res(s!))),
          );
          let length = 0,
            crc = 0;
          const parts: Buffer[] = [];
          for await (const chunk of stream) {
            signal.throwIfAborted();
            const b = chunk as Buffer;
            length += b.length;
            if (length > 8_000_000 || length > entry.uncompressedSize)
              invalid();
            crc = crc32(b, crc);
            if (/\.(?:xml|rels)$/i.test(name)) parts.push(b);
          }
          if (length !== entry.uncompressedSize || crc !== entry.crc32)
            invalid();
          if (parts.length) {
            const xml = new TextDecoder('utf-8', { fatal: true }).decode(
              Buffer.concat(parts),
            );
            if (
              /<!DOCTYPE|<!ENTITY|TargetMode\s*=\s*["']external|macroEnabled|vbaProject|oleObject|attachedTemplate/i.test(
                xml,
              ) ||
              XMLValidator.validate(xml) !== true
            )
              invalid();
            if (name === '[Content_Types].xml') contentTypes = xml;
            if (
              name.endsWith('.rels') ||
              name === 'word/document.xml' ||
              name === 'xl/workbook.xml' ||
              name === '[Content_Types].xml'
            )
              xmlParts.set(name, xml);
          }
          zip.readEntry();
        })().catch(fail);
      });
      zip.readEntry();
    });
    const root = ext === 'docx' ? 'word/document.xml' : 'xl/workbook.xml';
    const type =
      ext === 'docx'
        ? 'wordprocessingml.document.main+xml'
        : 'spreadsheetml.sheet.main+xml';
    if (
      !names.has(root) ||
      !names.has('[content_types].xml') ||
      !names.has('_rels/.rels') ||
      !contentTypes.includes(type) ||
      names.has(ext === 'docx' ? 'xl/workbook.xml' : 'word/document.xml')
    )
      invalid();
    const parser = new XMLParser({
      ignoreAttributes: false,
      removeNSPrefix: true,
      processEntities: true,
    });
    const object = (v: unknown): Record<string, unknown> =>
      v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
    const array = (v: unknown): unknown[] =>
      v === undefined ? [] : Array.isArray(v) ? v : [v];
    const main = object(parser.parse(xmlParts.get(root) ?? ''));
    const document = object(main[ext === 'docx' ? 'document' : 'workbook']);
    const namespace =
      ext === 'docx'
        ? 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
        : 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    if (
      !Object.hasOwn(document, ext === 'docx' ? 'body' : 'sheets') ||
      !xmlParts.get(root)?.includes(namespace)
    )
      invalid();
    const types = object(object(parser.parse(contentTypes)).Types);
    if (
      !array(types.Override).some((v) => {
        const a = object(v);
        return (
          a['@_PartName'] === '/' + root &&
          a['@_ContentType'] ===
            'application/vnd.openxmlformats-officedocument.' + type
        );
      })
    )
      invalid();
    let mainRelationship = false;
    for (const [name, xml] of xmlParts) {
      if (!name.endsWith('.rels')) continue;
      const rels = object(object(parser.parse(xml)).Relationships);
      for (const value of array(rels.Relationship)) {
        const r = object(value),
          target = r['@_Target'];
        if (
          typeof target !== 'string' ||
          String(r['@_TargetMode']).toLowerCase() === 'external'
        )
          invalid();
        const decoded = decodeURIComponent(target as string);
        if (/^(?:[a-z][a-z0-9+.-]*:|\\|\/\/)/i.test(decoded)) invalid();
        const base = name === '_rels/.rels' ? '' : name.split('/_rels/')[0]!;
        const local = decoded.split('#')[0]!;
        const resolved = posix.normalize(posix.join(base, local));
        if (
          local &&
          (resolved.startsWith('../') ||
            posix.isAbsolute(resolved) ||
            !names.has(resolved.toLowerCase()))
        )
          invalid();
        if (
          name === '_rels/.rels' &&
          resolved === root &&
          r['@_Type'] ===
            'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument'
        )
          mainRelationship = true;
      }
    }
    if (!mainRelationship) invalid();
  } finally {
    zip.close();
    await fd.close();
  }
}
