# Bitcoin Statement Kit

Turn a BlueWallet, Electrum or Sparrow history CSV into a monthly list of incoming
bitcoin. Download a clean CSV or save a printable statement with your business
name and reference. One offline HTML file, no accounts, external libraries,
wallet connection or tracking.

**[Download the kit](https://github.com/sabre-coder/bitcoin-statement-kit/releases/download/v1.0.2/Bitcoin-Statement-Kit.html)**
· [Try three fictional exports](https://sabre-coder.github.io/bitcoin-statement-kit/)
· [Preview a fictional statement](sample-statement.pdf)
· [Verify version 1.0.2](https://github.com/sabre-coder/bitcoin-statement-kit/blob/v1.0.2/SHA256SUMS)

![Fictional wallet with five incoming entries for March, a daily chart and CSV and print controls](preview.png)

**Using BlueWallet?** [Find the Accounting CSV](https://sabre-coder.github.io/bitcoin-statement-kit/#bluewallet)
and try the [fictional export](samples/bluewallet.csv). In March the two
confirmed receipts total 100,000 sats. A payment one second after the last
March receipt belongs to April.

**Need to convert the complete Sparrow export?** The [free unit check](units/README.md)
converts sats and BTC for every value, running balance and fee. Compare
[the same nine fictional transactions in both units](https://sabre-coder.github.io/bitcoin-statement-kit/#units).

**Using a local assistant?** The [free wallet history MCP server](mcp/)
works from a small summary you prepare and review. Try the fictional
Sparrow example. Use it to compare selected months without supplying
transaction rows to the tool. The assistant and its provider may see all
selected totals.

## Try it in under a minute

1. Save `Bitcoin-Statement-Kit.html` and open it in a current desktop browser.
   The example is synthetic. March totals 101,300 sats and April totals 29,900.
2. Change the period. Use **Download CSV** or **Print or save PDF**. Try Business
   on the fictional data to preview a branded report at no cost.
3. Open your own history file when ready. Use only a transaction history
   export. **Never open wallet files, private keys or recovery phrases here.**
   Compare the totals with your source. Clear the file or close the tab when done.

The CSV export is free for everyone, including at work. Personal PDF statements
are free. [Optional tips](SUPPORT.md) support the open source CSV tools.

## Business PDF licence

One payment of **6,900 sats** on Bitcoin mainnet or **0.0023 native ETH** on
Ethereum mainnet covers version 1.0 for one business, including branded reports
for its clients. [Read the licence and verify the receiving addresses](LICENSE.md).
Select **View business licence** in the offline file. Choose one network, then
use **Copy address** or **Show QR code**. The code includes the amount. Compare
the address, network and amount against the licence before sending. Review
the network fee separately. Payments can be public and irreversible.

Keep the confirmed transaction ID. Tick the licence box when printing
business statements. There is no activation key, recurring fee or hosted
account. An existing version 1.0 licence covers this update.

The optional tip after a CSV export uses a different amount. A tip supports
the free tools and gives no business licence. The kit never starts a transfer
or checks your balance. Switching networks hides the previous code.

### Scan a business licence payment request

Choose one network. Each optional QR code contains only a public address,
network and amount. Check all three against the [version 1.0 terms](https://github.com/sabre-coder/bitcoin-statement-kit/blob/v1.0.0/LICENSE.md)
before approving a payment. Stop if your wallet displays anything different.
The kit never connects to your wallet. CSVs and personal reports are free.

<details>
<summary>Bitcoin mainnet · 6,900 sats (0.00006900 BTC)</summary>

![Bitcoin mainnet request for the version 1.0 business licence](payment/bitcoin.png)

`bc1qgrl4xqvdu03hwacv02jtky4cp6yls0fq05mywx`

[Bitcoin URI format](https://bips.dev/321/). Send on-chain. This QR code
contains no Lightning invoice.

</details>

<details>
<summary>Ethereum mainnet · 0.0023 native ETH</summary>

![Ethereum mainnet request for the version 1.0 business licence](payment/ethereum.png)

`0xb67072a78A7a59B9cD2d50605595d1Da4332b65F`

[Native transfer format](https://eips.ethereum.org/EIPS/eip-681). Chain ID 1,
value 2,300,000,000,000,000 wei. No token or contract approval is needed.

</details>

## BlueWallet Accounting CSV

In BlueWallet 8.0.4, open Wallet Details for an on-chain wallet, then use
**Export History → Accounting → CSV**. The [history export guide](https://github.com/BlueWallet/BlueWallet/pull/9085)
explains the difference between accounting records and a Wallet Labels
backup. Keep the file private. It can include addresses, memos and other
identifying details. The public demo only uses fictional data.

Transfer the original CSV privately to your desktop. Open it in the
downloaded kit. Check the whole-file counts for pending, outgoing and
self-transfer rows. The importer compares BTC with sats for each amount
and any recorded fee. It counts positive **Confirmed** receives only.
Wallet changes already include fees charged to the wallet.
The UTC period uses the date from the file, down to the second.
Compare the resulting entries with your original history before use.

Use an on-chain export with all 27 fields. Older four-column files lack
the confirmation data used here. Lightning histories and BIP-329 JSONL
label backups are unsupported. The bundled example is fictional.
The format was checked against the published source and synthetic data.
No real wallet files were tested.

## Supported files

See [where to export Sparrow and Electrum history](https://sabre-coder.github.io/bitcoin-statement-kit/#export)
and how to check a month's incoming total against your wallet.

| Source | Required format | Example |
| --- | --- | --- |
| [BlueWallet 8.0.4](https://github.com/BlueWallet/BlueWallet/blob/v8.0.4/blue_modules/wallet-history-export.ts#L66-L221) | On-chain Accounting CSV, original column order, UTC dates and both amount units | [CSV](samples/bluewallet.csv) |
| [Sparrow](https://github.com/sparrowwallet/sparrow/blob/master/src/main/java/com/sparrowwallet/sparrow/io/WalletTransactions.java) | Transactions CSV with Date (UTC), Label, Value (BTC) or Value (sats) and Txid | [CSV](samples/sparrow.csv) |
| [Electrum](https://github.com/spesmilo/electrum/blob/master/electrum/wallet.py) | On-chain BTC values in history CSV, with either oc_transaction_hash and amount_chain_bc or transaction_hash and value | [CSV](samples/electrum.csv) |
| [Bitcoin Receipt Log](https://github.com/sabre-coder/bitcoin-receipt-log) | Original, marked block of receipts in RECEIPTS.md | [Markdown](samples/RECEIPTS.md) |
| Custom | UTF-8 CSV headed `timestamp_utc,txid,sats`, with 64 hex characters per ID, whole sats and timestamps like `2026-01-01 12:33:00` | Use one unique transaction per row |

Use up to 5,000 records and 2 MiB. Electrum dates keep the calendar time from
the file. Use a decimal point for Electrum. Sparrow also supports eight-place
decimal commas in quoted BTC fields. Digit grouping is unsupported in CSV
amounts. The kit rejects repeated incoming IDs, malformed values and inconsistent
receipt logs. Unsupported export versions may need the custom format.

## What the numbers mean

- Positive on-chain wallet rows count once, using the wallet’s reported net
  amount. Outgoing, zero, unconfirmed and Lightning-only entries are excluded.
  An Electrum group can represent multiple transactions. A log measures
  incoming outputs to its monitored address. These totals can differ.
- The monthly total can include change and transfers between your own accounts.
  The kit does no chain lookups, conversion or payment verification. A file
  can be edited. A statement cannot prove payment, profit or ownership.
- The export removes labels and balances. Public transaction IDs can still
  reveal private activity. Review the recipient and turn off browser headers
  and footers when printing. Keep downloaded copies private.
- Never post your wallet history or financial details in a public issue.
  Reproduce problems with the fictional files above.

## From the command line

The [Wallet History CSV skill](skills/wallet-history-csv) works with Node.js 22
or later. The version in this repository uses the same parser as the offline app. Older skill bundles predate BlueWallet support. Run it locally or with
a trusted agent. Try the bundled fictional data first.

```sh
cd skills/wallet-history-csv
node scripts/summary.mjs --month 2026-03 < assets/sparrow.csv
```

The JSON summary includes five incoming rows and 101,300 sats for March.
It contains no transaction IDs or labels. To create a private local file
with amounts and transaction IDs, add `--csv incoming.csv` before the
input redirect. Existing files are protected. Avoid sharing wallet exports
in prompts. All files in the skill folder are [MIT-licensed](skills/wallet-history-csv/LICENSE).

The parser and command-line tool are MIT licensed. [Optional contributions](SUPPORT.md)
support their development. The command-line tool never initiates a payment.

## For developers

Use the [MIT-licensed parser](src/receipts.mjs) independently. See
[licence scope](LICENSE.md) for the separate statement template.
The [interactive CSV guide](docs/index.html), its examples and
`build-guide.mjs` are also [MIT-licensed](docs/LICENSE.txt).
The guide uses fictional inputs only. It has no file picker or upload.
The kit was built with AI assistance. It is independent of all three wallets
and tools. Use `node build.mjs` with Node.js 22 to rebuild the offline file.
The builder checks the four QR image hashes before embedding them. To check
the published copy without overwriting it, run these commands.

```sh
node --test test/*.test.mjs mcp/mcp.test.mjs
node build-guide.mjs --check
node build.mjs --check
shasum -a 256 -c SHA256SUMS
```
