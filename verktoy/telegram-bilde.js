// Tar skjermbilde av arbeidsplanen og sender det til en Telegram-gruppe.
// Brukes av .github/workflows/telegram.yml. Krever miljøvariablene
// PLAN_KODE, TELEGRAM_BOT_TOKEN og TELEGRAM_CHAT_ID.
const { chromium } = require('playwright');
const fs = require('fs');

const URL = process.env.PLAN_URL || 'http://localhost:8765/';
const { PLAN_KODE, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID } = process.env;
const FIL = 'arbeidsplan.png';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 2300, height: 900 },
    deviceScaleFactor: 1.5,
    locale: 'nb-NO',
    timezoneId: 'Europe/Oslo',
  });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.fill('#code', PLAN_KODE);
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => /Uke \d+–\d+/.test(document.getElementById('rangeTitle')?.textContent || ''),
    null, { timeout: 30000 }
  );
  await page.waitForTimeout(2500);
  const uker = await page.$eval('#rangeTitle', (el) => el.textContent.trim());
  await page.screenshot({ path: FIL, fullPage: true });
  await browser.close();

  const naa = new Date().toLocaleString('nb-NO', {
    timeZone: 'Europe/Oslo', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
  });
  const tekst = `Arbeidsplan ${uker.toLowerCase()}, oppdatert ${naa}\nhttps://vhu-drift.github.io/arbeidsplan/`;

  const send = async (metode, felt) => {
    const form = new FormData();
    form.append('chat_id', TELEGRAM_CHAT_ID);
    form.append('caption', tekst);
    form.append(felt, new Blob([fs.readFileSync(FIL)], { type: 'image/png' }), FIL);
    const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/${metode}`, { method: 'POST', body: form });
    const json = await res.json();
    if (!json.ok) throw new Error(`${metode}: ${json.description}`);
  };

  // sendPhoto gir forhåndsvisning i chatten; faller tilbake til fil hvis bildet avvises.
  try {
    await send('sendPhoto', 'photo');
  } catch (e) {
    console.warn(e.message, '– sender som fil i stedet');
    await send('sendDocument', 'document');
  }
  console.log('Sendt til Telegram:', tekst.split('\n')[0]);
})().catch((e) => { console.error(e); process.exit(1); });
