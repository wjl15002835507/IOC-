type TemplateValidation = { field: string; values: string[]; errorTitle: string; errorMessage: string; prompt?: string };
type TemplateOptions = { freezeHeader?: boolean; protectSheet?: boolean; fieldKeys?: string[] };

const encoder = new TextEncoder();
const escapeXml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, character => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' }[character] || character));
const columnName = (index: number) => {
  let value = index + 1;
  let result = '';
  while (value > 0) {
    value -= 1;
    result = String.fromCharCode(65 + value % 26) + result;
    value = Math.floor(value / 26);
  }
  return result;
};
const inlineCell = (reference: string, value: unknown, style = 0) => `<c r="${reference}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) value = (value & 1) ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[index] = value >>> 0;
  }
  return table;
})();
const crc32 = (bytes: Uint8Array) => {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};
const write16 = (target: Uint8Array, offset: number, value: number) => { target[offset] = value & 0xff; target[offset + 1] = (value >>> 8) & 0xff; };
const write32 = (target: Uint8Array, offset: number, value: number) => { write16(target, offset, value & 0xffff); write16(target, offset + 2, value >>> 16); };
const joinBytes = (parts: Uint8Array[]) => {
  const result = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.length; }
  return result;
};
const zipFiles = (files: { name: string; content: string }[]) => {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = encoder.encode(file.content);
    const checksum = crc32(data);
    const localHeader = new Uint8Array(30);
    write32(localHeader, 0, 0x04034b50); write16(localHeader, 4, 20); write16(localHeader, 6, 0x0800);
    write32(localHeader, 14, checksum); write32(localHeader, 18, data.length); write32(localHeader, 22, data.length); write16(localHeader, 26, name.length);
    localParts.push(localHeader, name, data);
    const centralHeader = new Uint8Array(46);
    write32(centralHeader, 0, 0x02014b50); write16(centralHeader, 4, 20); write16(centralHeader, 6, 20); write16(centralHeader, 8, 0x0800);
    write32(centralHeader, 16, checksum); write32(centralHeader, 20, data.length); write32(centralHeader, 24, data.length); write16(centralHeader, 28, name.length); write32(centralHeader, 42, localOffset);
    centralParts.push(centralHeader, name);
    localOffset += localHeader.length + name.length + data.length;
  }
  const central = joinBytes(centralParts);
  const end = new Uint8Array(22);
  write32(end, 0, 0x06054b50); write16(end, 8, files.length); write16(end, 10, files.length); write32(end, 12, central.length); write32(end, 16, localOffset);
  return joinBytes([...localParts, central, end]);
};

export const createXlsxTemplateBytes = (fields: string[], sample: Record<string, unknown>, validations: TemplateValidation[], dataRows: Record<string, unknown>[] = [], editableFields: string[] = [], options: TemplateOptions = {}) => {
  const rowData = dataRows.length ? dataRows : [sample];
  const editable = new Set(editableFields);
  const rows = [
    `<row r="1" ht="24" customHeight="1">${fields.map((field, index) => inlineCell(`${columnName(index)}1`, field, 1)).join('')}</row>`,
    ...rowData.map((row, rowIndex) => `<row r="${rowIndex + 2}">${fields.map((field, index) => inlineCell(`${columnName(index)}${rowIndex + 2}`, row[options.fieldKeys?.[index] ?? field] ?? '', editable.has(field) ? 2 : 0)).join('')}</row>`),
  ].join('');
  const validationEntries = validations.map((validation, validationIndex) => {
    const fieldIndex = fields.indexOf(validation.field);
    if (fieldIndex < 0 || !validation.values.length) return '';
    const column = columnName(fieldIndex);
    const configColumn = columnName(validationIndex);
    return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" showInputMessage="1" errorStyle="stop" sqref="${column}2:${column}500" errorTitle="${escapeXml(validation.errorTitle)}" error="${escapeXml(validation.errorMessage)}" promptTitle="请选择配置值" prompt="${escapeXml(validation.prompt || '选项来自对应材料配置页面')}"><formula1>&apos;配置项&apos;!$${configColumn}$2:$${configColumn}$${validation.values.length + 1}</formula1></dataValidation>`;
  }).filter(Boolean);
  const validationsXml = validationEntries.length ? `<dataValidations count="${validationEntries.length}">${validationEntries.join('')}</dataValidations>` : '';
  const widths = fields.map((field, index) => `<col min="${index + 1}" max="${index + 1}" width="${Math.min(32, Math.max(14, field.length * 2 + 4))}" customWidth="1"/>`).join('');
  const sheetViews = options.freezeHeader === false ? '' : '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>';
  const protection = options.protectSheet === false ? '' : '<sheetProtection sheet="1" objects="1" scenarios="1" selectLockedCells="1" selectUnlockedCells="0"/>';
  const sheet1 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${sheetViews}<cols>${widths}</cols><sheetData>${rows}</sheetData>${protection}<autoFilter ref="A1:${columnName(fields.length - 1)}${rowData.length + 1}"/>${validationsXml}</worksheet>`;
  const configRows = Array.from({ length: Math.max(1, ...validations.map(validation => validation.values.length)) + 1 }, (_, rowIndex) => {
    const cells = validations.map((validation, columnIndex) => inlineCell(`${columnName(columnIndex)}${rowIndex + 1}`, rowIndex === 0 ? validation.field : validation.values[rowIndex - 1] ?? '')).join('');
    return `<row r="${rowIndex + 1}">${cells}</row>`;
  }).join('');
  const sheet2 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${configRows}</sheetData></worksheet>`;
  const files = [
    { name:'[Content_Types].xml', content:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
    { name:'_rels/.rels', content:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name:'xl/workbook.xml', content:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="导入数据" sheetId="1" r:id="rId1"/><sheet name="配置项" sheetId="2" state="hidden" r:id="rId2"/></sheets></workbook>' },
    { name:'xl/_rels/workbook.xml.rels', content:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { name:'xl/styles.xml', content:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Microsoft YaHei"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Microsoft YaHei"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0C9B78"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><protection locked="0"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>' },
    { name:'xl/worksheets/sheet1.xml', content:sheet1 },
    { name:'xl/worksheets/sheet2.xml', content:sheet2 },
  ];
  return zipFiles(files);
};

export const createXlsxTemplate = (fields: string[], sample: Record<string, unknown>, validations: TemplateValidation[], dataRows: Record<string, unknown>[] = [], editableFields: string[] = [], options: TemplateOptions = {}) => {
  const bytes = createXlsxTemplateBytes(fields, sample, validations, dataRows, editableFields, options);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new Blob([buffer], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
};

export const readXlsxRows = async (file: File): Promise<Record<string, string>[]> => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let endOffset = -1;
  for (let offset = bytes.length - 22; offset >= Math.max(0, bytes.length - 65_557); offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) { endOffset = offset; break; }
  }
  if (endOffset < 0) throw new Error('文件不是有效的 XLSX 工作簿。');
  const entryCount = view.getUint16(endOffset + 10, true);
  let directoryOffset = view.getUint32(endOffset + 16, true);
  const entries = new Map<string, { method: number; compressedSize: number; localOffset: number }>();
  const decoder = new TextDecoder();
  for (let index = 0; index < entryCount; index += 1) {
    if (view.getUint32(directoryOffset, true) !== 0x02014b50) throw new Error('XLSX 文件目录损坏。');
    const method = view.getUint16(directoryOffset + 10, true);
    const compressedSize = view.getUint32(directoryOffset + 20, true);
    const nameLength = view.getUint16(directoryOffset + 28, true);
    const extraLength = view.getUint16(directoryOffset + 30, true);
    const commentLength = view.getUint16(directoryOffset + 32, true);
    const localOffset = view.getUint32(directoryOffset + 42, true);
    const name = decoder.decode(bytes.subarray(directoryOffset + 46, directoryOffset + 46 + nameLength));
    entries.set(name, { method, compressedSize, localOffset });
    directoryOffset += 46 + nameLength + extraLength + commentLength;
  }
  const readEntry = async (name: string) => {
    const entry = entries.get(name);
    if (!entry) return '';
    const local = entry.localOffset;
    if (view.getUint32(local, true) !== 0x04034b50) throw new Error(`XLSX 文件中的 ${name} 数据损坏。`);
    const nameLength = view.getUint16(local + 26, true);
    const extraLength = view.getUint16(local + 28, true);
    const start = local + 30 + nameLength + extraLength;
    const compressed = bytes.slice(start, start + entry.compressedSize);
    let content: Uint8Array;
    if (entry.method === 0) content = compressed;
    else if (entry.method === 8) {
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      content = new Uint8Array(await new Response(stream).arrayBuffer());
    } else throw new Error(`暂不支持 XLSX 压缩格式 ${entry.method}。`);
    return decoder.decode(content);
  };
  const parseXml = (xml: string) => {
    const document = new DOMParser().parseFromString(xml, 'application/xml');
    if (document.getElementsByTagName('parsererror').length) throw new Error('XLSX 工作表内容无法解析。');
    return document;
  };
  const sharedXml = await readEntry('xl/sharedStrings.xml');
  const sharedStrings = sharedXml ? Array.from(parseXml(sharedXml).getElementsByTagName('si')).map(item => Array.from(item.getElementsByTagName('t')).map(text => text.textContent ?? '').join('')) : [];
  const sheetXml = await readEntry('xl/worksheets/sheet1.xml');
  if (!sheetXml) throw new Error('XLSX 文件缺少第一个工作表。');
  const sheet = parseXml(sheetXml);
  const rows = Array.from(sheet.getElementsByTagName('row')).map(row => {
    const cells = new Map<number, string>();
    for (const cell of Array.from(row.getElementsByTagName('c'))) {
      const reference = cell.getAttribute('r') ?? '';
      const column = reference.match(/^[A-Z]+/)?.[0];
      if (!column) continue;
      const columnIndex = Array.from(column).reduce((value, character) => value * 26 + character.charCodeAt(0) - 64, 0) - 1;
      const type = cell.getAttribute('t');
      const value = cell.getElementsByTagName('v')[0]?.textContent ?? '';
      const inlineValue = Array.from(cell.getElementsByTagName('t')).map(text => text.textContent ?? '').join('');
      cells.set(columnIndex, type === 's' ? sharedStrings[Number(value)] ?? '' : type === 'inlineStr' ? inlineValue : value);
    }
    return cells;
  });
  const headerCells = rows[0];
  if (!headerCells) throw new Error('XLSX 工作表没有标题行。');
  const maxColumn = Math.max(...headerCells.keys());
  const headers = Array.from({ length: maxColumn + 1 }, (_, index) => (headerCells.get(index) ?? '').trim());
  return rows.slice(1).map(row => Object.fromEntries(headers.map((header, index) => [header, row.get(index) ?? '']))).filter(row => Object.values(row).some(value => value.trim()));
};
