# Bitcoin statement totals for MCP

Ask an assistant for incoming bitcoin by month without giving this tool your wallet history. A separate command turns a transaction export into a small file that you can read before sharing it.

**Start with fictional data.** The local MCP server only knows the example until you point it at a reviewed summary. An assistant that has other file or shell tools can access data independently. Keep private files outside its workspace and use a client you trust.

| Try asking | Result for the fictional Sparrow file |
| --- | --- |
| How much came in during March 2026? | Five entries totalling 101,300 sats |
| What about April? | Two entries totalling 29,900 sats |
| How much across both months? | Seven entries totalling 131,200 sats, or 0.00131200 BTC |
| What about May? | Outside the example. No figure is available. |

## Try it locally

Use a reviewed checkout of this repository with Node.js 22 or later. No dependencies, registration, account keys or wallet connection. From the repository root, check the parser and the server with the fictional samples.

```sh
node --test mcp/mcp.test.mjs
node mcp/prepare.mjs 2026-03 2026-04 < samples/sparrow.csv
```

The second command prints the totals in JSON. It does not change the data available to the server. To try the example in a client with local stdio support, use its equivalent of this configuration. Replace the absolute program path.

```json
{
  "mcpServers": {
    "bitcoin-months": {
      "command": "node",
      "args": ["/absolute/path/to/bitcoin-statement-kit/mcp/server.mjs", "--example"]
    }
  }
}
```

[Codex](https://developers.openai.com/codex/mcp/) uses a TOML table instead.

```toml
[mcp_servers.bitcoin_months]
command = "node"
args = ["/absolute/path/to/bitcoin-statement-kit/mcp/server.mjs", "--example"]
```

Ask the assistant to call `bitcoin_incoming_months` for `2026-03`. The optional `month` argument is a string in YYYY-MM format. A call with no arguments returns all selected months. The result includes the source format, time basis, row counts, exact decimal strings for sats and BTC, and a warning about interpretation. Check the `mode` field. The default is `example`.

## Choose what to share

**A connected client or model provider may retain every selected total.** For a fully local summary, use just the preparation command. Skip the MCP connection if the totals should stay on your device. Never use wallet databases, seeds, keys or account recovery files.

1. In a private terminal, use the [supported history formats](../README.md#supported-files). Choose one to twelve distinct months explicitly. The example below writes a new file in the current directory. Change the paths and dates for your own export. Keep the file out of public repositories and shared folders.

   ```sh
   node /absolute/path/to/bitcoin-statement-kit/mcp/prepare.mjs --out months.json 2026-03 2026-04 < history.csv
   ```

2. Review every month, amount, count and time basis in `months.json`. Compare the result with the source. It leaves out individual dates, labels, balances, transaction IDs and unselected months. If something looks wrong, stop. Generate a fresh summary with a new name to change the selection.
3. Only if you want to share **all** of the reviewed months, replace the example arguments with the following array. Use absolute paths. The second file must be the small JSON summary.

   ```json
   ["/absolute/path/to/bitcoin-statement-kit/mcp/server.mjs", "--reviewed", "/absolute/private/path/months.json"]
   ```

4. Reconnect the client. Responses now say `reviewed`. This tells you a locally supplied summary was loaded. It cannot confirm who prepared it or how accurate it is. Stop the local process to clear its active copy. Restart with the example arguments to switch back. Removing the file does not erase earlier assistant conversations.

## Limits

- Keep separate sources apart. Combining overlapping exports can double count a transaction. Positive on-chain rows may include transfers between your own accounts. Figures cannot establish income, ownership, settlement or profit.
- The [parser](../src/receipts.mjs) accepts up to 2 MiB and 5,000 records. BlueWallet Accounting CSV, Sparrow and Bitcoin Receipt Log use UTC. Electrum keeps the exported times. A zero means no included entries in that period in this file. Check export coverage first.
- The [server](server.mjs) reads one fixed summary at startup. A tool call cannot select another file, connect to a wallet, initiate a payment or retrieve individual entries. The only input field is the optional month. There is no network listener, automatic lookup or telemetry.
- The [protocol adapter](protocol.mjs) implements a small subset of [MCP over stdio](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio) and the older [initialisation flow](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle). The 1 MiB request limit applies per line. The tests cover local requests and outputs. A Codex CLI 0.163.0 inventory check discovered the tool. Client support varies.

## Need a printable statement?

The adapter and its source in this folder are [MIT licensed](LICENSE). Optional [support for free tools](../SUPPORT.md) is separate. For a PDF, the [offline Statement Kit](../README.md#try-it-in-under-a-minute) reads the original history export locally. Personal reports and fictional previews are free. A [business licence](../README.md#business-pdf-licence) covers work statements for 6,900 sats or 0.0023 native ETH once per business. The MCP tool does not handle payment or generate invoices.
