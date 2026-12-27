// Makes the shadow's picture: what a browser draws around a round box, with the box left out of it.
import { chromium } from '@playwright/test';
const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 220, height: 220 }, deviceScaleFactor: 1 });
await page.setContent('<style>html{background:transparent}body{margin:0}div{position:absolute;left:54px;top:40px;width:112px;height:112px;border-radius:12px;box-shadow:0 14px 40px #000;background:#000}</style><div></div>');
await page.screenshot({ path: 'trial-out/shadow.png', omitBackground: true }); await browser.close();
