/**
 * Pure TypeScript CSV/TSV parser (supports comma, semicolon, and tab delimiters,
 * quoted values, CRLF/LF newlines, and UTF-8 BOM from Microsoft Excel exports).
 */
export interface ParsedSheet {
  headers: string[];
  rows: Array<Record<string, string>>;
}

function detectDelimiter(headerLine: string): string {
  const candidates = ['\t', ';', ','];
  let best = ',';
  let bestCount = -1;
  for (const d of candidates) {
    let count = 0;
    let inQuotes = false;
    for (let i = 0; i < headerLine.length; i += 1) {
      const ch = headerLine[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (!inQuotes && ch === d) {
        count += 1;
      }
    }
    if (count > bestCount) {
      bestCount = count;
      best = d;
    }
  }
  return best;
}

function splitDelimitedRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(field.trim());
      field = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else if (ch === '\n') {
      row.push(field.trim());
      field = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

export function normalizeHeaderKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^\ufeff/, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function parseDelimitedText(rawText: string, maxRows = 300): ParsedSheet {
  const cleaned = rawText.replace(/^\ufeff/, '').trim();
  if (!cleaned) return { headers: [], rows: [] };

  const firstNewline = cleaned.search(/\r?\n/);
  const firstLine = firstNewline === -1 ? cleaned : cleaned.slice(0, firstNewline);
  const delimiter = detectDelimiter(firstLine);
  const matrix = splitDelimitedRows(cleaned, delimiter);
  if (matrix.length === 0) return { headers: [], rows: [] };

  const rawHeaders = matrix[0];
  const headers = rawHeaders.map((h) => normalizeHeaderKey(h));
  const dataRows = matrix.slice(1, maxRows + 1);

  const rows = dataRows.map((cols) => {
    const record: Record<string, string> = {};
    headers.forEach((key, idx) => {
      if (key) {
        record[key] = (cols[idx] ?? '').trim();
      }
    });
    return record;
  });

  return { headers, rows };
}

export function pickColumnValue(
  row: Record<string, string>,
  aliases: string[],
): string {
  for (const alias of aliases) {
    const key = normalizeHeaderKey(alias);
    if (row[key] !== undefined && row[key] !== '') {
      return row[key];
    }
  }
  return '';
}
