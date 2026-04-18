import fs from 'fs/promises';
import { chromium } from 'playwright';

const url = process.env.URL || 'http://localhost:5173';
await fs.mkdir('doc', { recursive: true });

console.log('Navigating to', url);

const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();

await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(url, { waitUntil: 'networkidle' });

console.log('Taking full-page screenshot -> doc/screenshot-full.png');
await page.screenshot({ path: 'doc/screenshot-full.png', fullPage: true });

console.log('Taking social preview screenshot -> doc/screenshot-1200x630.png');
await page.setViewportSize({ width: 1200, height: 630 });
await page.screenshot({ path: 'doc/screenshot-1200x630.png' });

await browser.close();
console.log('Screenshots saved to ./doc/');
