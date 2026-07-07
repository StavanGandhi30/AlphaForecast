const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const vendorDir = path.join(root, 'public', 'vendor');
const fontsDir = path.join(vendorDir, 'fonts');

fs.mkdirSync(fontsDir, { recursive: true });

function copy(src, dest) {
  fs.copyFileSync(src, dest);
  console.log(`copied ${path.relative(root, src)} -> ${path.relative(root, dest)}`);
}

copy(
  path.join(root, 'node_modules', 'chart.js', 'dist', 'chart.umd.js'),
  path.join(vendorDir, 'chart.umd.js')
);

const fontFiles = [
  ['@fontsource/inter/files', 'inter-latin-400-normal.woff2'],
  ['@fontsource/inter/files', 'inter-latin-500-normal.woff2'],
  ['@fontsource/inter/files', 'inter-latin-600-normal.woff2'],
  ['@fontsource/inter/files', 'inter-latin-700-normal.woff2'],
  ['@fontsource/space-grotesk/files', 'space-grotesk-latin-500-normal.woff2'],
  ['@fontsource/space-grotesk/files', 'space-grotesk-latin-600-normal.woff2'],
  ['@fontsource/space-grotesk/files', 'space-grotesk-latin-700-normal.woff2'],
  ['@fontsource/ibm-plex-mono/files', 'ibm-plex-mono-latin-400-normal.woff2'],
  ['@fontsource/ibm-plex-mono/files', 'ibm-plex-mono-latin-500-normal.woff2'],
  ['@fontsource/ibm-plex-mono/files', 'ibm-plex-mono-latin-600-normal.woff2']
];

for (const [pkgDir, file] of fontFiles) {
  copy(
    path.join(root, 'node_modules', pkgDir, file),
    path.join(fontsDir, file)
  );
}

console.log('Vendor assets copied.');
