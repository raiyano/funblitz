// Makes the smaller files the game actually loads (*.min.js, style.min.css).
// Run after every change:  NODE_PATH=<folder with terser and csso> node tools/build.js
// (install once with: npm install terser@5 csso@5)
const fs = require('fs'), path = require('path');
const { minify } = require('terser');
const csso = require('csso');
const root = path.join(__dirname, '..');
(async () => {
  for (const f of ['game-logic.js', 'net.js', 'app.js', 'arcade.js']) {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    const out = await minify(src, { compress: { passes: 2 }, mangle: true, format: { comments: false, ascii_only: false } });
    fs.writeFileSync(path.join(root, f.replace('.js', '.min.js')), out.code);
    console.log(f, src.length, '→', out.code.length);
  }
  const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
  const min = csso.minify(css, { restructure: false }).css;
  fs.writeFileSync(path.join(root, 'style.min.css'), min);
  console.log('style.css', css.length, '→', min.length);
})().catch(e => { console.error(e); process.exit(1); });
