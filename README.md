<div align="center">
  <img width="400" src="./assets/images/odc-logo.png" alt="Open Devs Crew Logo" />
</div>

# Open Devs Crew Token Gallery

Browse the [collection](https://opendevs.io) at [crew.opendevs.io](https://crew.opendevs.io).
The Gallery reads Ethereum Mainnet and public token metadata without requiring a wallet.
Connect to view your tokens, review inactivity, refresh the activity timestamp or withdraw
eligible balances. Only the last two actions request a transaction.

## Run locally

Use the latest Node 26 LTS patch and npm 11. From the repository root run

```sh
npm ci
npm run dev
```

Open [the Gallery](http://127.0.0.1:3000). A normal development session uses live
public reads. Use the automated fixtures below for simulated wallet actions.

- `npm run typecheck` checks TypeScript. `npm test` runs offline unit tests.
- `npm run check` runs both checks and the static build. The build looks up the
  [Node release index](https://nodejs.org/dist/index.json) and stops if the latest
  LTS patch for the major in [.node-version](.node-version) cannot be verified.
- `npm run preview -- --host 127.0.0.1` serves the built files.
- `npm run test:browser` starts its own preview on port 4173 after a build.
  Close any existing preview first. Set `CHROMIUM` to an installed Chrome or
  Chromium executable outside the default macOS Chrome location. Use
  `CAPTURES=coverage/captures npm run test:browser` for full-page PNGs.
  To test a running dev server set `TEST_ORIGIN=http://127.0.0.1:3000`.
  [Browser tests](tests/browser.mjs) use isolated profiles, synthetic token
  data and intercepted requests. No real wallet, signature or transaction is needed.

Keep exact direct versions, strict peers, disabled installation scripts and the
seven-day minimum release age in [.npmrc](.npmrc). Review source, age, integrity,
peer compatibility and the lockfile diff for dependency changes. Verify with a
clean install, the checks above and an npm audit. Keep the lockfile in Git.

## Structure and wallet behavior

The [Vite configuration](vite.config.ts) builds separate documents for `/`,
`/wallet` and missing pages. React renders the interactive UI in the browser.
[Collection state](scripts/CollectionContext.tsx) refreshes public data, filters
owned tokens and resets selection on account or chain changes. The Gallery uses
the existing [collection ABI](assets/contractAbi.json), public thumbnails and
traits from cdn.opendevs.io, OpenSea, Etherscan and the bundled Rubik font.
Amounts stay in integer wei until display. A token held beyond the contract's
holding window is required for withdrawal. The inactivity notice appears in
the last 60 days of the contract window.

[Wallet discovery](scripts/Wallet.tsx) uses wagmi Core and injected EIP-1193
providers, including EIP-6963 announcements. Mobile users need an injecting browser.
The Gallery restores only the last selected connector. If that provider is
missing, choose a wallet again. Disconnect clears the choice without
activating another authorized provider. It does not erase pending requests.
There is no QR relay. The [Safe integration](scripts/safe.ts) runs in the official
Safe web app frame on Mainnet. Read-only Safes cannot propose transactions.

[Contract actions](scripts/contract.ts) simulate the selected call before submission.
Check the account, network and token IDs in your wallet. A Safe proposal requires
approval and execution. Both paths wait for a successful receipt. [Pending operations](scripts/useTransaction.ts)
are tracked per Mainnet account and wallet type. When session storage is available,
the same tab can resume tracking an accepted proposal or transaction after reload.
Check status retries reads only. A confirmed refresh stays locked until a newer
activity timestamp arrives. If storage is blocked, the tab closes or the wallet
returns no identifier, check wallet or Safe history and Etherscan before retrying.

Before handing an injected transaction to the wallet, the Gallery saves
a pending request for the Mainnet account in the current tab. Explicit
rejection allows another attempt. After an interrupted request or a lost
response, check the wallet history and Etherscan for that account and
action. Wait while any request or transaction is pending. The recovery
buttons record the outcome you verified and never submit a transaction.
Reload recovery requires writable session storage and does not span tabs.
When Back or Forward restores a cached page, the Gallery checks the selected
wallet again and reads the tab’s latest pending operation before enabling actions.
If a request could not be saved, only the original document retains its lock.

A temporary Safe identity error pauses writes without navigating away. If a
reload interrupts a Safe request before its ID arrives, check the matching
account, action and token IDs in Safe history and the queue. Leave pending
requests locked. Confirm the outcome only after verifying it in Safe. The
recovery controls never submit a transaction. This protection across reloads
requires writable session storage in the same tab.

Wallet connections fall back to session storage if local storage is unavailable.
Public browsing works even when both are denied. A connection may need to be
re-established after navigation without storage.
Wallet read failures disable actions while public browsing remains available.
A successful poll clears selections that are no longer owned or payable.
Open details follow the token by ID and close if it leaves the current list.
[Metadata](scripts/useMetadata.ts) is revalidated after one hour or a supply change.
If the CDN fails, saved traits remain visible with a retry control in token details.
Automatic retries run once a minute while the failure persists.

## Static hosting

Build from the root with `npm ci && npm run build` and publish only `dist/`.
Serve `index.html` at the root, `wallet.html` at `/wallet` and `404.html` with
HTTP 404 for missing routes. Preserve the [Safe manifest](public/manifest.json),
its icon and the [cross-origin headers](public/_headers). There are no server functions.

Set `SITE_ORIGIN` to the public site origin for social cards. The fallback order
is `CF_PAGES_URL` then the existing `NEXT_PUBLIC_BASE_URL` local setting.
`VITE_RPC_URL` optionally replaces the default public Mainnet RPC. All frontend
settings are public. Keep credentials out of them.

For Cloudflare Pages check both Preview and Production independently. Verify
the build image supports Node 26, set `NODE_VERSION=26`, skip automatic
installation with `SKIP_DEPENDENCY_INSTALL=1` when using the clean build command
above, and confirm the actual Node patch, output directory and site origin in
each build. Check branch triggers before pushing. If a builder uses a stale
runtime, refresh its image or cache before retrying. To roll back, restore a
known-good artifact with its matching build settings.
