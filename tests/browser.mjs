import { decodeFunctionData } from 'viem';
import abi from '../assets/contractAbi.json' with { type: 'json' };
import { chromium } from 'playwright-core';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { account, mock } from './fixtures.mjs';

const origin = process.env.TEST_ORIGIN ?? 'http://127.0.0.1:4173';
if (new URL(origin).hostname !== '127.0.0.1') throw new Error('Tests require loopback');
if (!process.env.TEST_ORIGIN) {
  const { preview } = await import('vite');
  const server = await preview({ preview: { port: 4173, host: '127.0.0.1', strictPort: true } });
  after(() => server.close());
}
const legacy = process.env.LEGACY === '1';
const output = process.env.CAPTURES;
async function capture(page, name) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map((img) => {
        img.loading = 'eager';
        return img.decode();
      }),
    );
  });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, name);
  if (output) {
    await mkdir(output, { recursive: true });
    await page.screenshot({
      path: output + '/' + page.viewportSize().width + '-' + name + '.png',
      fullPage: true,
      animations: 'disabled',
    });
  }
}
for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  test('gallery and wallet ' + width, async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    });
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport: { width, height },
      timezoneId: 'UTC',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    await mock(page);
    await inject(page);
    await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 60000 });
    const search = page.getByPlaceholder('Search Token ID');
    await page.getByText('#16', { exact: true }).first().waitFor();
    await capture(page, 'gallery');
    await search.fill('999');
    await page.getByText(/no results/i).waitFor();
    await search.fill('2');
    await page.getByText('#2', { exact: true }).first().click();
    await page.getByText('Sunset').waitFor();
    await capture(page, 'details');
    if (legacy) await page.getByTitle('Close the popup').click();
    else {
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
        'View token #2',
      );
    }
    await search.fill('');
    await page.locator('main button').first().click();
    if (legacy) await page.getByText('MetaMask', { exact: true }).first().click();
    await page.locator('a[href="/wallet"]').first().click();
    await page.getByText('total balance', { exact: true }).waitFor();
    await capture(page, 'wallet');
    await page.getByLabel('Select token #2', { exact: true }).check();
    if (!legacy) {
      await search.fill('4');
      await page.getByText(/hidden by your search filters/).waitFor();
      await search.fill('');
      await page.getByLabel('Select token #3', { exact: true }).waitFor();
      assert.equal(await page.getByLabel('This token has nothing to withdraw').isDisabled(), true);
    }
    await page.getByRole('button', { name: 'Withdraw', exact: true }).click();
    await page.getByText(/You are about to withdraw/).waitFor();
    await capture(page, 'withdraw');
    if (!legacy) {
      const yes = page.getByRole('button', { name: 'Yes', exact: true });
      if (width === 390) {
        await page.evaluate(() => (window.rejectSend = true));
        await yes.click();
        await page.getByText(/Not confirmed/).waitFor();
        await page.evaluate(() => (window.rejectSend = false));
      }
      if (width === 1440) {
        await page.evaluate(() => (window.revert = true));
        await yes.click();
        await page.getByText(/Not confirmed/).waitFor();
        await page.evaluate(() => (window.revert = false));
      }
      await yes.click();
      await page.getByText('Success!', { exact: true }).waitFor();
      const tx = await page.evaluate(() => window.lastTx);
      assert.equal(tx.to.toLowerCase(), '0x5bfbf78d81cd7d255dfa44d9f568375131361775');
      assert.equal(tx.value, '0x0');
      const decoded = decodeFunctionData({ abi, data: tx.data });
      assert.equal(decoded.functionName, 'withdraw');
      assert.deepEqual(decoded.args, [1n, [2n]]);
      await page.getByRole('button', { name: 'Close', exact: true }).click();
      await page.evaluate(() => window.changeChain('0x5'));
      await page.getByText('Wrong network!', { exact: true }).waitFor();
      assert.equal(await page.getByText('Withdraw', { exact: true }).count(), 0);
      await page.evaluate(() => window.changeChain('0x1'));
      await page.getByRole('button', { name: /Manage wallet/ }).click();
      await page.getByRole('button', { name: 'Disconnect' }).click();
      await page.waitForURL(origin + '/');
    }
    assert.deepEqual(errors, []);
  });
}

if (!legacy)
  test('Safe refresh waits for execution and a successful receipt', async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    });
    t.after(() => browser.close());
    const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(12000);
    await mock(page, true);
    const app = await openSafe(page);
    await app.getByText('Refresh inactivity period', { exact: true }).click();
    await app.getByText(/Safe proposal submitted/).waitFor();
    assert.equal(await app.getByText(/reset successfully/).count(), 0);
    assert.equal(await page.evaluate(() => window.sent[0].value), '0');
    const payload = await page.evaluate(() => window.sent[0].data);
    assert.equal(decodeFunctionData({ abi, data: payload }).functionName, 'refreshLatestWithdrawalTimestamp');
    await page.evaluate(() => (window.executed = true));
    await app.getByText(/reset successfully/).waitFor();
  });

if (!legacy)
  test('static routes, assets and disconnected direct access', async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    });
    t.after(() => browser.close());
    const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 320, height: 568 } });
    await mock(page);
    const response = await page.goto(origin + '/wallet');
    assert.equal(response.status(), 200);
    await page.waitForURL(origin + '/');
    await page.getByRole('button', { name: 'View token #1', exact: true }).waitFor();
    assert.equal(await page.title(), 'Gallery - Open Devs Crew');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    for (const path of ['/manifest.json', '/assets/images/icon.png', '/ogimage.jpg', '/wallet.html']) {
      const res = await page.request.get(origin + path, { maxRedirects: 0 });
      assert.equal(res.status(), 200, path);
    }
    assert.equal((await page.request.get(origin + '/missing-route')).status(), 404);
  });

async function inject(page) {
  await page.addInitScript((address) => {
    const listeners = {};
    window.changeChain = (chain) => {
      window.chain = chain;
      for (const fn of listeners.chainChanged || []) fn(chain);
    };
    window.ethereum = {
      isMetaMask: true,
      on(event, fn) {
        (listeners[event] ??= []).push(fn);
      },
      removeListener(event, fn) {
        listeners[event] = listeners[event]?.filter((f) => f !== fn);
      },
      async request({ method, params }) {
        if (method === 'eth_sendTransaction') {
          window.lastTx = params[0];
          window.submissions = (window.submissions || 0) + 1;
          if (window.rejectSend) throw Object.assign(new Error('Rejected'), { code: 4001 });
          return '0x' + (window.revert ? 'bb' : 'aa').repeat(32);
        }
        if (method === 'eth_requestAccounts') sessionStorage.authorized = 'yes';
        if (['eth_requestAccounts', 'eth_accounts'].includes(method))
          return sessionStorage.authorized ? [address] : [];
        if (method === 'wallet_requestPermissions') {
          sessionStorage.authorized = 'yes';
          return [
            {
              parentCapability: 'eth_accounts',
              caveats: [{ type: 'restrictReturnedAccounts', value: [address] }],
            },
          ];
        }
        if (method === 'eth_chainId') return window.chain || '0x1';
        if (method === 'net_version') return '1';
        if (method === 'eth_getBalance') return '0x0';
        throw new Error('Unsupported mock ' + method);
      },
    };
  }, account);
}
async function openSafe(page) {
  await page.route('https://gallery.example/**', async (route) => {
    const url = new URL(route.request().url());
    const response = await fetch(origin + url.pathname + url.search, { redirect: 'error' });
    await route.fulfill({
      status: response.status,
      contentType: response.headers.get('content-type'),
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
  await page.route('https://app.safe.global/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<script>
    window.addEventListener('message',({data:{id,method,params},source,origin})=>{
      if(origin!=='https://gallery.example')return
      const safeAddress=window.activeSafe||'${account}',safeTxHash='0x'+'33'.repeat(32)
      if(method==='sendTransactions') {window.sent=params.txs;window.submissions=(window.submissions||0)+1}
      if(method==='getTxBySafeTxHash' && window.lookupError) {
        source.postMessage({id,version:'1.0.0',success:false,error:'Not indexed yet'},origin)
        return
      }
      const data={
        getSafeInfo:{chainId:1,safeAddress,isReadOnly:false,threshold:2},
        rpcCall:'0x',sendTransactions:{safeTxHash},
        getTxBySafeTxHash:{safeAddress,txStatus:window.statusOverride || (window.executed?'SUCCESS':'AWAITING_CONFIRMATIONS'),
          detailedExecutionInfo:{safeTxHash},txHash:'0x'+'aa'.repeat(32)}
      }[method]
      source.postMessage({id,version:'1.0.0',success:true,data},origin)
    })
    </script><iframe style="width:370px;height:810px" src="https://gallery.example/wallet"></iframe>`,
    }),
  );
  await page.goto('https://app.safe.global/');
  const app = page.frameLocator('iframe');
  return app;
}

function regression(name, check) {
  if (legacy) return;
  test(name, async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    });
    t.after(() => browser.close());
    const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await mock(page, true);
    await check(page);
    assert.deepEqual(errors, []);
  });
}

async function openWallet(page) {
  await inject(page);
  await page.goto(origin);
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await page.getByRole('link', { name: 'Wallet', exact: true }).click();
  await page.getByText('total balance', { exact: true }).waitFor();
}

const endpoint = 'https://ethereum-rpc.publicnode.com/**';
function readName(request) {
  const q = request.postDataJSON();
  return q.method === 'eth_call'
    ? decodeFunctionData({ abi, data: q.params[0].data }).functionName
    : q.method;
}
function failRead(route) {
  const { id } = route.request().postDataJSON();
  return route.fulfill({
    json: { id, jsonrpc: '2.0', error: { code: 3, message: 'Fixture unavailable' } },
    headers: { 'access-control-allow-origin': '*' },
  });
}

regression('Safe lookup failure keeps the accepted proposal and retries only reads', async (page) => {
  const app = await openSafe(page);
  await page.evaluate(() => (window.lookupError = true));
  await app.getByText('Refresh inactivity period', { exact: true }).click();
  await app.getByText('0x' + '33'.repeat(32), { exact: true }).waitFor();
  const retry = app.getByRole('button', { name: 'Check status' });
  await retry.waitFor();
  assert.equal(await app.getByText('Refresh inactivity period', { exact: true }).count(), 0);
  await page.evaluate(() => {
    window.lookupError = false;
    window.executed = true;
  });
  await retry.click();
  await app.getByText(/reset successfully/).waitFor();
  assert.equal(await page.evaluate(() => window.submissions), 1);
});

regression('confirmed refresh stays locked through delayed and stale timestamp reads', async (page) => {
  await openWallet(page);
  let release;
  const hold = new Promise((resolve) => (release = resolve));
  let confirmed = false;
  await page.route(endpoint, async (route) => {
    const name = readName(route.request());
    if (name === 'eth_getTransactionReceipt') confirmed = true;
    if (confirmed && name === 'getLatestWithdrawalTimestamp') await hold;
    return route.fallback();
  });
  await page.getByText('Refresh inactivity period', { exact: true }).click();
  try {
    await page.getByText(/reset successfully/).waitFor();
    assert.equal(await page.getByText('Refresh inactivity period', { exact: true }).count(), 0);
  } finally {
    release();
  }
  await page.getByRole('button', { name: 'Retry wallet data' }).waitFor();
  await page.route(endpoint, (route) =>
    readName(route.request()) === 'getLatestWithdrawalTimestamp' ? failRead(route) : route.fallback(),
  );
  await page.getByRole('button', { name: 'Retry wallet data' }).click();
  await page.getByText(/Wallet data unavailable/).waitFor();
  assert.equal(await page.getByText('Refresh inactivity period', { exact: true }).count(), 0);
  await page.route(endpoint, (route) =>
    readName(route.request()) === 'getLatestWithdrawalTimestamp'
      ? route.fulfill({
          json: {
            jsonrpc: '2.0',
            id: route.request().postDataJSON().id,
            result: '0x' + BigInt(1798502400).toString(16).padStart(64, '0'),
          },
          headers: { 'access-control-allow-origin': '*' },
        })
      : route.fallback(),
  );
  await page.getByRole('button', { name: 'Retry wallet data' }).click();
  await page.getByText('Wallet Expiration Notice').waitFor({ state: 'hidden' });
  await page.getByText('2026-12-29').waitFor();
  assert.equal(await page.evaluate(() => window.submissions), 1);
});

regression('wallet policy failure cannot block the public gallery', async (page) => {
  await page.route(endpoint, (r) =>
    readName(r.request()) === 'DIAMOND_HANDS_HOLDER_TIME_FRAME' ? failRead(r) : r.fallback(),
  );
  await page.goto(origin);
  await page.getByRole('button', { name: 'View token #16', exact: true }).waitFor();
  await page.getByPlaceholder('Search Token ID').fill('999');
  await page.getByText('No results').waitFor();
});

regression('rejected network switch still allows disconnect', async (page) => {
  await openWallet(page);
  await page.evaluate(() => window.changeChain('0x5'));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole('button', { name: 'Switch to Ethereum Mainnet' }).click();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByText(/Switch to Ethereum Mainnet in your wallet/).waitFor();
  await page.getByRole('button', { name: /Manage wallet/ }).click();
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await page.waitForURL(origin + '/');
});

regression('metadata recovers after an initial CDN failure without a supply change', async (page) => {
  let calls = 0;
  await page.route('https://cdn.opendevs.io/data/**', (r) => (++calls === 1 ? r.abort() : r.fallback()));
  await page.goto(origin);
  await page.getByRole('button', { name: 'View token #2', exact: true }).click();
  await page.getByRole('button', { name: 'Retry metadata' }).click();
  await page.getByText('Sunset').waitFor();
  assert.equal(calls, 2);
});

regression('a hidden withdrawal clears only the submitted selection', async (page) => {
  await openWallet(page);
  const select = (id) => page.getByLabel('Select token #' + id, { exact: true });
  await select(2).check();
  await page.getByRole('button', { name: 'Withdraw', exact: true }).click();
  let release;
  const hold = new Promise((resolve) => (release = resolve));
  await page.route(endpoint, async (r) => {
    if (readName(r.request()) === 'eth_getTransactionReceipt') await hold;
    return r.fallback();
  });
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  try {
    await page
      .getByRole('dialog')
      .getByText(/Submitted. Waiting/)
      .waitFor();
    await page.getByRole('button', { name: 'Hide' }).click();
    await select(3).check();
    await page.getByTitle('Select all', { exact: true }).check();
    await page.getByPlaceholder('Search Token ID').fill('3');
    await page.getByText(/hidden by your search filters/).waitFor();
  } finally {
    release();
  }
  await page.getByText('View confirmed withdrawal').waitFor();
  await page.getByPlaceholder('Search Token ID').fill('');
  assert.equal(await select(2).isChecked(), false);
  assert.equal(await page.getByLabel(/^Deselect token #/).count(), 4);
  assert.equal(await page.getByLabel('Deselect token #3', { exact: true }).count(), 1);
});

regression('Safe tracking survives reload and unlocks after verified cancellation', async (page) => {
  const app = await openSafe(page);
  await page.evaluate(() => (window.lookupError = true));
  await app.getByText('Refresh inactivity period', { exact: true }).click();
  await app.getByRole('button', { name: 'Check status' }).waitFor();
  const frame = page.frame({ url: 'https://gallery.example/wallet' });
  await page.evaluate(() => (window.activeSafe = '0x' + '22'.repeat(20)));
  await frame.goto(frame.url());
  await app.getByText('Refresh inactivity period', { exact: true }).waitFor();
  assert.equal(await app.getByText('0x' + '33'.repeat(32), { exact: true }).count(), 0);
  await page.evaluate(() => (window.activeSafe = undefined));
  await frame.goto(frame.url());
  await app.getByRole('button', { name: 'Check status' }).waitFor();
  assert.equal(await app.getByText('Refresh inactivity period', { exact: true }).count(), 0);
  await page.evaluate(() => {
    window.lookupError = false;
    window.statusOverride = 'CANCELLED';
  });
  await app.getByRole('button', { name: 'Check status' }).click();
  await app.getByText(/Not confirmed/).waitFor();
  assert.ok(await app.getByText('Refresh inactivity period', { exact: true }).isEnabled());
  assert.equal(await page.evaluate(() => window.submissions), 1);
});

regression(
  'expired same-supply metadata survives a failed revalidation and is replaced on retry',
  async (page) => {
    await page.goto(origin);
    await page.waitForFunction(() => localStorage.token_general_data);
    await page.evaluate(() => {
      const cached = JSON.parse(localStorage.token_general_data);
      cached.traitsData[0].values[1] = 'Old value';
      cached.fetchedAt = Date.now() - 3600001;
      localStorage.token_general_data = JSON.stringify(cached);
    });
    await page.route(
      'https://cdn.opendevs.io/data/**',
      (r) =>
        r.fulfill({
          json: { tokensData: {}, traitsData: [null] },
          headers: { 'access-control-allow-origin': '*' },
        }),
      { times: 1 },
    );
    await page.reload();
    await page.getByRole('button', { name: 'View token #2', exact: true }).click();
    await page.getByText('Old value').waitFor();
    await page.getByRole('button', { name: 'Retry metadata' }).click();
    await page.getByText('Sunset').waitFor();
    assert.equal(await page.getByText('Old value').count(), 0);
  },
);

for (const method of [
  'DIAMOND_HANDS_HOLDER_TIME_FRAME',
  'ADDRESS_INACTIVITY_TIME_FRAME',
  'getLatestWithdrawalTimestamp',
])
  regression(method + ' failure allows browsing and recovers without reconnect', async (page) => {
    await inject(page);
    let unavailable = true;
    await page.route(endpoint, (r) =>
      unavailable && readName(r.request()) === method ? failRead(r) : r.fallback(),
    );
    await page.goto(origin);
    await page.getByRole('button', { name: 'Connect', exact: true }).click();
    await page.getByText(/Wallet data unavailable/).waitFor();
    await page.getByRole('button', { name: 'View token #16', exact: true }).waitFor();
    assert.equal(await page.getByText('Refresh inactivity period', { exact: true }).count(), 0);
    unavailable = false;
    await page.getByRole('button', { name: 'Retry wallet data' }).click();
    await page.getByText('Refresh inactivity period', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.submissions || 0), 0);
  });
