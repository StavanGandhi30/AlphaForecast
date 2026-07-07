const fs = require('fs');
const path = require('path');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff'
};

function serveStatic(rootDir) {
  const root = path.resolve(rootDir);

  return function handleStatic(req, res, pathname) {
    let relPath = pathname;
    if (relPath === '/') relPath = '/index.html';

    const resolved = path.resolve(root, '.' + relPath);
    if (!resolved.startsWith(root)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return true;
    }

    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      return false;
    }

    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(resolved).pipe(res);
    return true;
  };
}

module.exports = { serveStatic, MIME_TYPES };
