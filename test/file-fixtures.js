import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { crc32, deflateRawSync } from 'node:zlib';
export function zip(entries) {
  let offset = 0;
  const local = [],
    central = [];
  for (const [name, data] of Object.entries(entries)) {
    const n = Buffer.from(name),
      b = Buffer.from(data),
      c = deflateRawSync(b),
      h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(8, 8);
    h.writeUInt32LE(crc32(b), 14);
    h.writeUInt32LE(c.length, 18);
    h.writeUInt32LE(b.length, 22);
    h.writeUInt16LE(n.length, 26);
    local.push(h, n, c);
    const d = Buffer.alloc(46);
    d.writeUInt32LE(0x02014b50);
    d.writeUInt16LE(20, 4);
    d.writeUInt16LE(20, 6);
    d.writeUInt16LE(8, 10);
    d.writeUInt32LE(crc32(b), 16);
    d.writeUInt32LE(c.length, 20);
    d.writeUInt32LE(b.length, 24);
    d.writeUInt16LE(n.length, 28);
    d.writeUInt32LE(offset, 42);
    central.push(d, n);
    offset += h.length + n.length + c.length;
  }
  const cd = Buffer.concat(central),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(Object.keys(entries).length, 8);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cd, end]);
}
export function office(ext, extra = {}) {
  const doc = ext === 'docx',
    root = doc ? 'word/document.xml' : 'xl/workbook.xml',
    type = doc
      ? 'wordprocessingml.document.main+xml'
      : 'spreadsheetml.sheet.main+xml';
  return zip({
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/${root}" ContentType="application/vnd.openxmlformats-officedocument.${type}"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${root}"/></Relationships>`,
    [root]: doc
      ? '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p/></w:body></w:document>'
      : '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets/></workbook>',
    ...extra,
  });
}
export async function samples() {
  const p = await PDFDocument.create();
  p.addPage();
  return {
    jpg: await sharp({
      create: { width: 2, height: 2, channels: 3, background: '#223344' },
    })
      .jpeg()
      .toBuffer(),
    png: await sharp({
      create: { width: 2, height: 2, channels: 3, background: '#223344' },
    })
      .png()
      .toBuffer(),
    webp: await sharp({
      create: { width: 2, height: 2, channels: 3, background: '#223344' },
    })
      .webp()
      .toBuffer(),
    pdf: Buffer.from(await p.save()),
    docx: office('docx'),
    xlsx: office('xlsx'),
    txt: Buffer.from('Synthetic plain text file\n'),
  };
}
