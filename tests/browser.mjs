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
      const safeAddress='${account}',safeTxHash='0x'+'33'.repeat(32)
      if(method==='sendTransactions') window.sent=params.txs
      const data={
        getSafeInfo:{chainId:1,safeAddress,isReadOnly:false,threshold:2},
        rpcCall:'0x',sendTransactions:{safeTxHash},
        getTxBySafeTxHash:{safeAddress,txStatus:window.executed?'SUCCESS':'AWAITING_CONFIRMATIONS',
          detailedExecutionInfo:{safeTxHash},txHash:'0x'+'aa'.repeat(32)}
      }[method]
      source.postMessage({id,version:'1.0.0',success:true,data},origin)
    })
    </script><iframe style="width:370px;height:810px" src="https://gallery.example/wallet"></iframe>`,
      }),
    );
    await page.goto('https://app.safe.global/');
    const app = page.frameLocator('iframe');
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
