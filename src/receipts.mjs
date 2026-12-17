// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sabre-coder
// This module never performs I/O. All amounts are integers until display.
export const limit = 2 * 1024 * 1024;
const maxSats = 2100000000000000n;
const txPattern = /^[a-f0-9]{64}$/i;
const fail = message => { throw new Error(message); };

export function bitcoin(n) {
  const digits = BigInt(n).toString().padStart(9, '0');
  return digits.slice(0, -8) + '.' + digits.slice(-8);
}

function amount(raw, unit) {
  const value = raw.trim();
  const parts = /^([+-]?)(\d{1,16})(?:\.(\d{0,8}))?$/.exec(value);
  if (!parts || (unit === 'sats' && parts[3] !== undefined))
    fail('Check the ' + unit + ' amount. Use a decimal point for BTC and no digit grouping.');
  const digits = unit === 'sats' ? parts[2] : parts[2] + (parts[3] || '').padEnd(8, '0');
  const sats = BigInt(digits);
  if (sats > maxSats) fail('Amount is outside the Bitcoin range.');
  return parts[1] === '-' ? -sats : sats;
}

function timestamp(raw) {
  const date = raw.trim().replace('T',' ');
  if (!/^20\d\d-\d\d-\d\d \d\d:\d\d:\d\d$/.test(date)) fail('Expected a date and time in YYYY-MM-DD HH:MM:SS format.');
  const iso = date.replace(' ','T') + 'Z';
  const d = new Date(iso);
  if (!Number.isFinite(d.valueOf()) || d.toISOString().slice(0,19) !== iso.slice(0,19))
    fail('Invalid calendar date or time.');
  return date;
}

// Quoted CSV fields can contain a comma, CR/LF or doubled quotes. Refuse
// malformed input so dangerous or ambiguous data never becomes an export.
function csv(input) {
  const table = [];
  let row = [], field = '', quoted = false, sealed = false;
  function endColumn() {
    row.push(field);
    if (row.length > 50) fail('Unexpected columns in the CSV.');
    field = '';
    sealed = false;
  }
  for (let i=0; i<=input.length; i++) {
    const c = i === input.length ? '\n' : input[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (input[i+1] === '"') { field += '"'; i++; }
      else { quoted=false; sealed=true; }
    } else if (c === ',') endColumn();
    else if (c === '\n' || c === '\r') {
      endColumn();
      if (row.length > 1 || row[0].trim()) table.push(row);
      if (table.length > 5100) fail('Split the file into smaller reports.');
      row=[];
      if (c === '\r' && input[i+1] === '\n') i++;
    } else if (sealed) fail('Unexpected text after a quoted field.');
    else if (c === '"') {
      if (field) fail('Unexpected quote in the CSV.');
      quoted = true;
    } else field += c;
    if (field.length > 16384) fail('One CSV field is too long.');
  }
  if (quoted) fail('Unclosed quote in the CSV.');
  return table;
}

function markdown(input) {
  const start = '<!-- received-funds:start -->', end = '<!-- received-funds:end -->';
  if (input.split(start).length !== 2 || input.split(end).length !== 2 ||
      input.indexOf(end) < input.indexOf(start)) fail('A complete RECEIPTS.md log with both markers is required.');
  const body = input.split(start)[1].split(end)[0];
  const lines = body.split(/\r?\n/).filter(line => line.trim());
  const records = lines.map((line, index) => {
    const match = /^- (.{19}) UTC \(block time\): \*\*([\d,]+) sats \((\d+\.\d{8}) BTC\)\*\*; \[transaction\]\(https:\/\/mempool\.space\/tx\/([a-f0-9]{64})\)\. <!-- bitcoin-receipt:([a-f0-9]{64}) -->$/.exec(line);
    if (!match || match[4] !== match[5]) fail('Check receipt ' + (index+1) + ' in the original log.');
    const sats = amount(match[2].replaceAll(',',''), 'sats');
    if (sats <= 0n || bitcoin(sats) !== match[3] || match[2] !== sats.toLocaleString('en-US'))
      fail('The sats and BTC fields in the log must agree.');
    return {date:match[1], id:match[4], sats};
  });
  return {source:'Bitcoin Receipt Log', zone:'UTC', records, skipped:0};
}

function wallet(input) {
  const [fields,...rows] = csv(input);
  if (!fields) fail('Choose a transaction history export.');
  const h = fields.map(x => x.trim().toLowerCase());
  if (new Set(h).size !== h.length) fail('Duplicate column name.');
  const has = (...names) => names.every(name => h.includes(name));
  let source, zone, date, id, value, unit, confirmations, lightning;
  if (has('date (utc)','txid','label') && h.filter(x=>/^value \((btc|sats?)\)$/.test(x)).length === 1) {
    source='Sparrow'; zone='UTC'; date='date (utc)'; id='txid';
    value=h.find(x=>/^value \((btc|sats?)\)$/.test(x));
    unit=value === 'value (btc)' ? 'BTC' : 'sats';
  } else if (has('confirmations','timestamp','label') &&
             (has('oc_transaction_hash','amount_chain_bc','ln_payment_hash') || has('transaction_hash','value'))) {
    const modern = has('oc_transaction_hash','amount_chain_bc','ln_payment_hash');
    source='Electrum'; zone='as exported'; date='timestamp'; unit='BTC';
    id=modern ? 'oc_transaction_hash' : 'transaction_hash';
    value=modern ? 'amount_chain_bc' : 'value';
    confirmations='confirmations'; lightning=modern ? 'ln_payment_hash' : null;
  } else if (/^timestamp_(utc|as_exported),txid,sats(,btc)?$/.test(h.join(','))) {
    source='Standard CSV'; date=h[0]; zone=date === 'timestamp_utc' ? 'UTC' : 'as exported'; id='txid'; value='sats'; unit='sats';
  } else fail('Choose a supported transaction history CSV or RECEIPTS.md. Keep wallet and key files private.');
  const records = [];
  let skipped = 0, footnotes = false;
  for (const [index,row] of rows.entries()) {
    if (source === 'Sparrow' && row[0].startsWith('#') && !row.slice(1).some(x => txPattern.test(x))) {
      footnotes=true;
      continue;
    }
    if (footnotes || row.length !== h.length) fail('Check CSV record ' + (index+2) + ' for an unexpected row or missing fields.');
    const get = key => row[h.indexOf(key)].trim();
    if (lightning && !get(id) && txPattern.test(get(lightning))) { skipped++; continue; }
    if (!txPattern.test(get(id))) fail('Check the transaction ID in CSV record ' + (index+2) + '.');
    if (confirmations) {
      const status = get(confirmations);
      if (!/^-?\d+$/.test(status)) fail('Expected a confirmation count in the Electrum export.');
      if (Number(status) <= 0) { skipped++; continue; }
    }
    if (source === 'Sparrow' && get(date).toLowerCase() === 'unconfirmed') { skipped++; continue; }
    let raw = get(value);
    // Sparrow emits exactly eight decimals for BTC, including comma locales.
    if (source === 'Sparrow' && unit === 'BTC' && /^[+-]?\d+,\d{8}$/.test(raw))
      raw = raw.replace(',', '.');
    const sats = amount(raw,unit);
    if (source === 'Standard CSV' && has('btc') && amount(get('btc'),'BTC') !== sats)
      fail('The sats and BTC columns must agree.');
    if (sats <= 0n) { skipped++; continue; }
    records.push({id:get(id),date:get(date),sats});
  }
  return {source,zone,records,skipped};
}

export function parse(text) {
  if (typeof text !== 'string' || !text.trim()) fail('The file is empty.');
  if (text.length > limit || text.includes('\0')) fail('Choose a UTF-8 text file up to 2 MiB.');
  const input = text.replace(/^\uFEFF/,'');
  const report = input.includes('<!-- received-funds:start -->') ? markdown(input) : wallet(input);
  if (report.records.length + report.skipped > 5000) fail('Use at most 5,000 records at a time.');
  const seen = new Set();
  for (const entry of report.records) {
    entry.id = entry.id.toLowerCase();
    if (seen.has(entry.id)) fail('Repeated incoming transaction. Check for duplicate rows before exporting.');
    seen.add(entry.id);
    entry.date = timestamp(entry.date);
  }
  report.records.sort((a,b)=>a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return report;
}

export function select(report, month='') {
  const rows = report.records.filter(r => !month || r.date.slice(0,7) === month);
  return {rows, total:rows.reduce((sum,row)=>sum+row.sats,0n)};
}

export function exportCSV(rows, zone) {
  const title = zone === 'UTC' ? 'timestamp_utc' : 'timestamp_as_exported';
  const data = rows.map(r => {
    if (!txPattern.test(r.id) || typeof r.sats !== 'bigint' || r.sats <= 0n) fail('Invalid receipt.');
    return [timestamp(r.date), r.id, r.sats.toString(), bitcoin(r.sats)].join(',');
  });
  return [title + ',txid,sats,btc', ...data, ''].join('\r\n');
}
