// Run from the Pet-Odyssey-API-Node folder:  node export-schema.js
// Collects ONLY Mongoose model files (files that define a Schema) into schema-export.txt.
// It does not read .env, node_modules or any other file.
const fs = require('fs');
const path = require('path');

const root = path.join(process.cwd(), 'src');
const skip = new Set(['node_modules', '.git']);
const found = [];

function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p);
    else if (p.endsWith('.js')) {
      const text = fs.readFileSync(p, 'utf8');
      if (/new\s+(mongoose\.)?Schema\s*\(/.test(text)) found.push([p, text]);
    }
  }
}

if (!fs.existsSync(root)) {
  console.error('src folder not found. Run this inside Pet-Odyssey-API-Node.');
  process.exit(1);
}
walk(root);

const out = found
  .map(([p, t]) => `\n===== ${path.relative(process.cwd(), p)} =====\n${t}`)
  .join('\n');
fs.writeFileSync('schema-export.txt', out || 'No Schema files found.');
console.log(`Done: ${found.length} model file(s) written to schema-export.txt`);
