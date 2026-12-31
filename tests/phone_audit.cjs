// Phone / tablet audit. Opens the BUILT site (static_dist) in headless Chromium at five device sizes, seeds demo data in a
// throw-away account and reports: sideways overflow, clipped items, inputs under 16px, small tap targets, add-transaction window fit.
// Run:  1) python app.py   (use a temporary DATABASE_PATH and FLASK_DEBUG=1)   2) npm i playwright && npx playwright install chromium
//       3) node tests/phone_audit.cjs [iphoneSE,iphone14,android360,ipadPortrait,ipadLandscape]     (screenshots go to $OUT)
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:5055';
const OUT = process.env.OUT || '/tmp/audit';
require('fs').mkdirSync(OUT, { recursive: true });
const H = { 'X-Requested-With': 'ExpenseTracker', 'Content-Type': 'application/json' };

const today = new Date(); const iso = (d) => d.toISOString().slice(0, 16); const ymd = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => { const d = new Date(today); d.setDate(d.getDate() - n); return d; };
const acc = (id, name, bank, type, bal, color, theme, last4) => ({ id, name, bankName: bank, cardType: type, startingBalance: bal, currentBalance: bal, colorHex: color, isExcluded: false, ...(theme ? { theme } : {}), ...(last4 ? { cardLast4: last4 } : {}) });
const accounts = [
  acc('a1', 'City Bank Platinum Credit Card', 'City Bank', 'credit', -12500.5, '#3B82F6', 'platinum', '4821'),
  acc('a2', 'Prime Bank Salary Account', 'Prime Bank', 'bank', 84250.75, '#10B981', 'emerald', '9034'),
  acc('a3', 'bKash Personal', 'bKash', 'mobile', 1520, '#E2136E', 'crimson'),
  acc('a4', 'Nagad', 'Nagad', 'mobile', 306.51, '#F6921E', 'sunset'),
  acc('a5', 'Cash in Hand', 'Cash', 'cash', 4200, '#F59E0B'),
  acc('a6', 'DPS Dutch-Bangla 5000/month', 'Dutch-Bangla Bank', 'dps', 60000, '#8B5CF6', 'violet'),
  acc('a7', 'Emergency Savings', 'Islami Bank', 'savings', 150000, '#06B6D4', 'ocean'),
];
const cats = ['Food', 'Shopping', 'Travel', 'Bills', 'Health', 'Utilities'];
const expenses = [];
for (let i = 0; i < 30; i++) expenses.push({ id: 'e' + i, title: ['Lunch at Star Kabab and Restaurant Dhanmondi', 'Rickshaw', 'Electricity bill DESCO', 'Grocery Shwapno', 'Mobile recharge', 'Pharmacy'][i % 6], amount: 120 + i * 37.5, type: 'EXPENSE', category: cats[i % 6], categoryIcon: 'Utensils', walletId: ['a2', 'a3', 'a4', 'a5'][i % 4], date: iso(daysAgo(i % 25)), tags: i % 3 === 0 ? ['family', 'weekend'] : [], note: i % 4 === 0 ? 'A rather long note to see how the row wraps on a very small screen' : '' });
expenses.push({ id: 'i1', title: 'Salary', amount: 65000, type: 'INCOME', category: 'Salary', categoryIcon: 'Briefcase', walletId: 'a2', date: iso(daysAgo(3)), tags: [], note: '' });
const state = {
  accounts, expenses,
  plannedTransactions: [{ id: 'p1', title: 'House rent', amount: 18000, type: 'EXPENSE', category: 'Bills', walletId: 'a2', frequency: 'MONTHLY', nextDueDate: ymd(daysAgo(1)), autoDeposit: false }, { id: 'p2', title: 'Internet bill', amount: 1200, type: 'EXPENSE', category: 'Utilities', walletId: 'a3', frequency: 'MONTHLY', nextDueDate: ymd(new Date(today.getTime() + 5 * 864e5)), autoDeposit: false }],
  debtsDues: [{ id: 'd1', personName: 'Rahim Uddin', type: 'LENT', amount: 15000, paidAmount: 5000, dueDate: ymd(new Date(today.getTime() + 9 * 864e5)), note: 'for shop', isSettled: false }, { id: 'd2', personName: 'Karim', type: 'BORROWED', amount: 8000, paidAmount: 0, dueDate: ymd(daysAgo(2)), note: '', isSettled: false }],
  customCategories: [], userName: 'Anon Khan', currency: '৳', budget: { periodType: 'MONTHLY', limitAmount: 30000 },
  walletGroupOrder: ['bank', 'mobile', 'cash', 'dps', 'savings', 'investment', 'credit'], feeRates: {}, onboardingDone: true,
};

const DEVICES = [
  { name: 'iphoneSE', viewport: { width: 375, height: 667 }, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1', mobile: true },
  { name: 'iphone14', viewport: { width: 390, height: 844 }, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1', mobile: true },
  { name: 'android360', viewport: { width: 360, height: 780 }, ua: 'Mozilla/5.0 (Linux; Android 13; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36', mobile: true },
  { name: 'ipadPortrait', viewport: { width: 768, height: 1024 }, ua: 'Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1', mobile: true },
  { name: 'ipadLandscape', viewport: { width: 1024, height: 768 }, ua: 'Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1', mobile: true },
];
const only = process.argv[2] ? process.argv[2].split(',') : null;

const PROBE = () => {
  const vw = window.innerWidth, vh = window.innerHeight;
  const visible = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0'; };
  const inHScroll = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const cs = getComputedStyle(p); if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && p.scrollWidth > p.clientWidth + 1) return true; } return false; };
  const desc = (el) => (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : '') + ' "' + (el.innerText || el.getAttribute('aria-label') || el.placeholder || '').trim().slice(0, 28).replace(/\n/g, ' ') + '"');
  const clipped = [], smallInputs = [], smallTargets = [];
  document.querySelectorAll('body *').forEach((el) => {
    if (!visible(el)) return;
    const r = el.getBoundingClientRect();
    if ((r.right > vw + 1 || r.left < -1) && !el.closest('.pointer-events-none') && !inHScroll(el) && !el.closest('[aria-hidden="true"]') && getComputedStyle(el).position !== 'fixed') clipped.push(desc(el) + ` [${Math.round(r.left)}..${Math.round(r.right)}]`);
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && el.type !== 'checkbox' && el.type !== 'radio' && el.type !== 'hidden' && el.type !== 'color') { const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 16) smallInputs.push(desc(el) + ` ${fs}px`); }
    if (/^(BUTTON|A)$/.test(el.tagName) || el.getAttribute('role') === 'button') { if (r.width < 32 || r.height < 32) smallTargets.push(desc(el) + ` ${Math.round(r.width)}x${Math.round(r.height)}`); }
  });
  let tapTotal = 0, tapOk = 0;
  document.querySelectorAll('button').forEach((b) => { if (!visible(b) || b.disabled) return; const r = b.getBoundingClientRect(); if (r.height >= 40 && r.width >= 40) return; const x = r.left - 5, y = r.top + r.height / 2; if (x < 0 || y < 0 || y > vh) return; tapTotal++; const hit = document.elementFromPoint(x, y); if (hit && (hit === b || b.contains(hit))) tapOk++; });
  const scrollers = [...document.querySelectorAll('main, .app-scroll, [class*="overflow-y-auto"]')].filter(visible);
  const hOverflow = scrollers.filter((s) => s.scrollWidth > s.clientWidth + 1).map((s) => desc(s) + ` scrollW=${s.scrollWidth} clientW=${s.clientWidth}`);
  return { pageHOverflow: document.documentElement.scrollWidth > vw + 1, hOverflow, clipped: [...new Set(clipped)].slice(0, 8), smallInputs: [...new Set(smallInputs)].slice(0, 6), smallTargets: [...new Set(smallTargets)].slice(0, 8), smallTargetCount: smallTargets.length, tapTotal, tapOk };
};

(async () => {
  const browser = await chromium.launch();
  // set up the account + data once
  const setup = await browser.newContext(); const api = setup.request;
  let r = await api.post(BASE + '/api/register', { headers: H, data: { username: 'audit', password: 'Audit-Pass-2026!x' } });
  if (!r.ok()) { r = await api.post(BASE + '/api/login', { headers: H, data: { username: 'audit', password: 'Audit-Pass-2026!x' } }); }
  console.log('auth', r.status());
  const put = await api.put(BASE + '/api/state', { headers: H, data: { data: state, baseVersion: 0 } });
  console.log('seed state', put.status()); await setup.close();

  const report = {};
  for (const dev of DEVICES) {
    if (only && !only.includes(dev.name)) continue;
    const ctx = await browser.newContext({ viewport: dev.viewport, userAgent: dev.ua, isMobile: dev.mobile, hasTouch: true, deviceScaleFactor: 2 });
    const login = await ctx.request.post(BASE + '/api/login', { headers: H, data: { username: 'audit', password: 'Audit-Pass-2026!x' } });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 120)); });
    await page.goto(BASE + '/'); await page.waitForTimeout(1500);
    const res = {}; const snap = async (key) => { await page.waitForTimeout(400); res[key] = await page.evaluate(PROBE); await page.screenshot({ path: `${OUT}/${dev.name}_${key}.png` }); };
    const phone = dev.viewport.width < 1024; page.setDefaultTimeout(6000);
    await snap('home');
    const go = async (label) => {
      if (phone) {
        const direct = page.locator('nav:visible button', { hasText: new RegExp('^' + label + '$') });
        if (await direct.count()) { await direct.first().click(); }
        else { await page.locator('nav:visible button', { hasText: /^More$/ }).click(); await page.waitForTimeout(250); await page.locator('div.fixed button', { hasText: new RegExp(label) }).first().click(); }
      } else { await page.locator('aside button', { hasText: new RegExp(label) }).first().click(); }
      await page.waitForTimeout(500);
    };
    if (phone) { await page.locator('nav:visible button', { hasText: /^More$/ }).click(); await page.waitForTimeout(400); res.more_sheet_buttons = await page.evaluate(() => [...document.querySelectorAll('div.fixed button')].filter(b => b.offsetWidth).map(b => (b.innerText||b.getAttribute('aria-label')||'').trim()).filter(Boolean)); await page.screenshot({ path: `${OUT}/${dev.name}_more.png` }); await page.locator('nav:visible button', { hasText: /^More$/ }).click(); await page.waitForTimeout(300); }
    for (const [label, key] of [['Wallets', 'wallets'], ['Insights', 'insights'], ['Planned', 'planned'], ['Debts', 'debts'], ['History', 'history'], ['Settings', 'settings']]) {
      try { await go(phone ? label : (label === 'Insights' ? 'Analytics|Insights' : label)); await snap(key); } catch (e) { res[key] = { error: 'could not open: ' + String(e).split('\n').slice(0, 6).join(' | ').slice(0, 400) }; }
    }
    // modals
    try {
      await go('Home'); 
      const add = phone ? page.locator('nav:visible button[aria-label="Log transaction"]') : page.locator('button', { hasText: /Log Transaction|Add Transaction|Log/ }).first();
      await add.click(); await page.waitForTimeout(500); await snap('modal_add');
      const m = await page.evaluate(() => { const el = document.querySelector('.glass-modal'); if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, scrollH: el.scrollHeight, clientH: el.clientHeight, canScroll: getComputedStyle(el).overflowY }; });
      res.modal_add_fit = m;
      await page.keyboard.press('Escape'); const closeBtn = page.locator('.glass-modal button').first(); await closeBtn.click().catch(() => {});
    } catch (e) { res.modal_add = { error: String(e).split('\n')[0].slice(0, 120) }; }
    res.errors = errs.slice(0, 5); report[dev.name] = res; await ctx.close();
  }
  fs.writeFileSync(OUT + '/report.json', JSON.stringify(report, null, 1));
  // summary
  for (const [d, res] of Object.entries(report)) {
    console.log('\n=== ' + d);
    for (const [k, v] of Object.entries(res)) {
      if (k === 'errors') { if (v.length) console.log('  ERRORS', v); continue; }
      if (k === 'more_sheet_buttons') { console.log('  more sheet:', v.join(', ')); continue; }
      if (k === 'modal_add_fit') { console.log('  modal fit', JSON.stringify(v)); continue; }
      if (v.error) { console.log('  ' + k + ': ' + v.error); continue; }
      const bits = []; if (v.pageHOverflow) bits.push('PAGE H-OVERFLOW'); if (v.hOverflow.length) bits.push('scroller overflow: ' + v.hOverflow.join(' | ')); if (v.clipped.length) bits.push('clipped: ' + v.clipped.join(' | ')); if (v.smallInputs.length) bits.push('inputs<16px: ' + v.smallInputs.join(' | ')); if (v.smallTargetCount) bits.push(`small targets(${v.smallTargetCount}): ` + v.smallTargets.join(' | ')); if (v.tapTotal) bits.push(`tap area 5px outside: ${v.tapOk}/${v.tapTotal} hit`);
      console.log('  ' + k + ': ' + (bits.length ? bits.join('\n      ') : 'OK'));
    }
  }
  await browser.close();
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
