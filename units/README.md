# Sparrow CSV unit check

[**Download the offline converter**](https://github.com/sabre-coder/bitcoin-statement-kit/releases/download/units-v1.0.0/Sparrow-Units.html) · [Check its SHA-256](SHA256SUMS) · [Compare two fictional CSV files](https://sabre-coder.github.io/bitcoin-statement-kit/#units)

Sparrow can export transactions in either BTC or sats. A header change alone can leave amounts wrong by a factor of 100 million. This free file checks the three Bitcoin columns together, converts them with whole-number arithmetic and reads the result back before offering a download.

If you can export again, first try choosing the Bitcoin Unit in Sparrow and exporting Transactions in the unit your other software expects. Keep your original and verify at least one amount. For example, **8,200 sats is 0.00008200 BTC**.

![Fictional Sparrow transaction preview with the original sats and corresponding BTC amounts, a switch to see fees and balances and a separate save control](preview.png)

## Make a copy

1. Save `Sparrow-Units.html` to disk, check its [digest](SHA256SUMS) and open the saved copy in a desktop browser. You can disconnect from the network. The first nine transactions are fictional.
2. Select **Open Sparrow CSV**. Use a complete, original **Transactions** CSV only. Never choose a wallet, key, backup or seed phrase. File input is disabled over HTTP and HTTPS.
3. Compare **Value**, **Balance** and **Fee** in both units. Check the number of rows and any pending transactions. A blank fee stays blank and an explicit zero stays zero.
4. Choose an output unit, review the privacy notice and save a separate CSV. It includes all transactions in order, including outgoing and pending rows. Keep the original. For a monthly total of incoming transactions, see the [separate statement tool](../README.md).

## Which files work

- UTF-8, comma separated, up to 2 MiB and 5,000 transactions. Input order must follow the wallet’s running balance from a zero opening balance. Check for filters, sorting or missing rows if a check fails. A mismatch does not establish a problem with the wallet.
- The first five headings are Date (UTC), Label, Value, Balance and Fee, with BTC or sats specified on the last three. Txid is last. The six-column version, one extra fiat value column, and the expanded version with fiat value, cost basis and gain are handled. The converter omits those extra columns and footer notes.
- BTC amounts require eight decimal places. A quoted decimal comma is supported. Sats must be integers. The tool rejects duplicate IDs, mismatched headings, invalid dates, fractional sats and inconsistent running balances. It respects the optional exclusion of incoming pending amounts from the running balance.
- The output uses a decimal point and a blank Label column. It contains **private transaction IDs**, timestamps and the amount, balance and fee for every row. Keep IDs as text and inspect the file before opening it in a spreadsheet. The file is a six-column conversion. Third-party import compatibility is unverified.

## Check the code

The [converter](../docs/units.mjs) and [browser code](client.js) use no third-party libraries. The offline file makes no background requests. The opt-in GitHub links go online when clicked. Clear the preview or close the tab when finished. A saved file remains on your device.

For a reproducible build from the repository root with Node 22, run the following.

```sh
node build-guide.mjs --check
node --test test/units.test.mjs
node units/build.mjs --check
```

Run the last command without `--check` to regenerate the HTML and checksum. The unit tool is [MIT licensed](LICENSE). [Voluntary contributions](../SUPPORT.md) support development of the free CSV tools.

## References

The [2.5.7 exporter](https://github.com/sparrowwallet/sparrow/blob/2.5.7/src/main/java/com/sparrowwallet/sparrow/io/WalletTransactions.java), [balance calculation](https://github.com/sparrowwallet/sparrow/blob/2.5.7/src/main/java/com/sparrowwallet/sparrow/wallet/WalletTransactionsEntry.java), [BTC formatting](https://github.com/sparrowwallet/sparrow/blob/2.5.7/src/main/java/com/sparrowwallet/sparrow/UnitFormat.java) and [development exporter](https://github.com/sparrowwallet/sparrow/blob/8ac96d9822511b2b2e9e66203b495800b06a94c9/src/main/java/com/sparrowwallet/sparrow/io/WalletTransactions.java) informed the test cases. This is an independent utility built with AI assistance. It was tested with synthetic data in Chrome. It cannot check the blockchain, identify income, prepare a tax return or verify payments.
