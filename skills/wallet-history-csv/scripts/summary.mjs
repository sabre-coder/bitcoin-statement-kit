// SPDX-License-Identifier: MIT
import {writeFileSync} from 'node:fs';
import {parse, bitcoin, select, exportCSV, limit} from './receipts.mjs';

const usage = 'Usage: node scripts/summary.mjs [--month YYYY-MM] [--csv new-file.csv] < history.csv';
function options(args) {
  const opt = {month:'', csv:''};
  for (let i = 0; i < args.length; i+=2) {
    const key = args[i], value = args[i+1];
    if (key === '--month' && !opt.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(value))
      opt.month = value;
    else if (key === '--csv' && !opt.csv && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}\.csv$/.test(value))
      opt.csv = value;
    else throw new Error(usage);
  }
  return opt;
}

async function history() {
  if (process.stdin.isTTY) throw new Error(usage);
  const parts = [];
  let size = 0;
  for await (const part of process.stdin) {
    size += part.length;
    if (size > limit) throw new Error('Choose a UTF-8 export up to 2 MiB.');
    parts.push(part);
  }
  return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts));
}

try {
  const {month,csv} = options(process.argv.slice(2));
  const report = parse(await history());
  const {rows,total} = select(report,month);
  if (csv) {
    try {
      writeFileSync(csv, exportCSV(rows,report.zone), {flag:'wx',mode:0o600});
    } catch (e) {
      throw new Error(e.code === 'EEXIST' ?
        'Destination exists. Choose a new CSV name.' :
        'Could not finish writing the CSV. Check the destination before retrying.');
    }
  }
  console.log(JSON.stringify({
    source:report.source, timeBasis:report.zone, month:month || null,
    included:rows.length, outsidePeriod:report.records.length-rows.length,
    skippedInFile:report.skipped, sats:total.toString(), btc:bitcoin(total),
    csvWritten:Boolean(csv)
  }, null, 2));
} catch (error) {
  // Parser errors describe the expected format without echoing any field data.
  console.error(error.code === 'ERR_ENCODING_INVALID_ENCODED_DATA' ?
    'Choose a valid UTF-8 history export.' : error.message);
  process.exitCode = 1;
}
