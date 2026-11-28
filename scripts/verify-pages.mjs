import assert from 'node:assert/strict';
import { preview } from 'vite';
import { chromium } from '@playwright/test';

const server = await preview({preview:{host:'127.0.0.1',port:4173,strictPort:true}});
const browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--mute-audio']});
try {
  const page = await browser.newPage({viewport:{width:1440,height:1000}});
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:4173/music_page/');
  await page.getByRole('heading',{name:'소리가 남긴 모양.'}).waitFor();
  const audio = page.locator('audio');
  assert.ok((await audio.getAttribute('src')).startsWith('/music_page/audio/'), 'Audio must be served from the repository subpath');
  assert.ok((await page.locator('.art-panel img').getAttribute('src')).startsWith('/music_page/images/'), 'Artwork must be served from the repository subpath');
  await page.waitForFunction(() => document.querySelector('audio').duration > 279);
  await page.waitForFunction(() => document.querySelector('.art-panel img').naturalWidth > 0);
  await page.getByRole('button',{name:'재생',exact:true}).click();
  await page.waitForFunction(() => document.querySelector('audio').currentTime > .2);
  await page.getByRole('slider',{name:'재생 위치',exact:true}).fill('90');
  await page.waitForFunction(() => document.querySelector('audio').currentTime >= 90);
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('GitHub Pages production subpath, image, full audio, playback and seeking passed.');
} finally {await browser.close();await new Promise(resolve => server.httpServer.close(resolve));}
