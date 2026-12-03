// Baut das Spiel zu EINER Datei: node build.js  ->  Solo/Dummy-Massaker/dummy-massaker.html
const fs = require('fs');
const path = require('path');
const r = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const three = '/* three.js r159 – MIT-Lizenz, Copyright 2010-2023 Three.js Authors */\n' + r('vendor/three.min.js').replace(/^console\.warn\([^\n]*\),/, '0,');
const files = ['core', 'physics', 'fx', 'juice', 'audio', 'dummy', 'world', 'weapons', 'arsenal', 'player', 'main'];
const game = files.map(f => r('src/' + f + '.js')).join('\n');
const html = r('src/template.html')
  .replace('/*__THREE__*/', () => three)
  .replace('/*__GAME__*/', () => game)
  .replace('/*__BUILD__*/', () => new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'short', timeStyle: 'short' }));
const out = path.join(__dirname, 'Solo/Dummy-Massaker/dummy-massaker.html');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
fs.writeFileSync(path.join(__dirname, 'index.html'), html); // für GitHub Pages
console.log('dummy-massaker.html geschrieben,', (html.length / 1024).toFixed(0), 'KB');
