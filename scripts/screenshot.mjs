import fs from 'fs/promises';
import { chromium } from 'playwright';

// Load preview URL (default to localhost preview)
const url = process.env.URL || 'http://localhost:5173';
await fs.mkdir('doc', { recursive: true });

console.log('Navigating to', url);
const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();

// Accept the name prompt shown on New Game
page.on('dialog', async (dialog) => {
  console.log('Dialog detected:', dialog.type(), dialog.message());
  await dialog.accept('AutomatedDev');
});

await page.goto(url, { waitUntil: 'networkidle' });
// Wait for the Phaser canvas to appear
const canvas = await page.waitForSelector('canvas', { timeout: 10000 });
const bbox = await canvas.boundingBox();
if (!bbox) throw new Error('Canvas bounding box not found');

// Calculate click on "New Game" button coordinates in game pixels (game width 960x640)
const gameX = 480; // center
const gameY = 300; // cy - 20 (320 - 20)
const clickX = Math.round(bbox.x + (gameX / 960) * bbox.width);
const clickY = Math.round(bbox.y + (gameY / 640) * bbox.height);

console.log('Clicking New Game at canvas coords', clickX, clickY);
await page.click('canvas', { position: { x: clickX - bbox.x, y: clickY - bbox.y } });

// Wait for VenueScene to be active
console.log('Waiting for VenueScene to be active...');
await page.waitForFunction(() => {
  return window.phaserGame && window.phaserGame.scene && typeof window.phaserGame.scene.isActive === 'function' && window.phaserGame.scene.isActive('VenueScene');
}, { timeout: 10000 });

// Focus the page and simulate movement so the player appears walking
console.log('Simulating player input...');
await page.focus('canvas');
await page.keyboard.down('ArrowRight');
await page.waitForTimeout(600);
await page.keyboard.up('ArrowRight');
await page.waitForTimeout(200);
await page.keyboard.down('ArrowDown');
await page.waitForTimeout(600);
await page.keyboard.up('ArrowDown');

// Small delay to let animations settle
await page.waitForTimeout(200);

console.log('Taking full-page screenshot -> doc/screenshot-full.png');
await page.screenshot({ path: 'doc/screenshot-full.png', fullPage: true });

console.log('Taking social preview screenshot -> doc/screenshot-1200x630.png');
await page.setViewportSize({ width: 1200, height: 630 });
await page.screenshot({ path: 'doc/screenshot-1200x630.png' });

await browser.close();
console.log('Screenshots saved to ./doc/');
