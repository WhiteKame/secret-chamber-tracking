'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../docs');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.svg': 'image/svg+xml' };
const port = Number(process.env.PORT || 4173);
http.createServer((req, res) => {
  const route = req.url.split('?')[0];
  const file = route === '/' ? 'index.html' : route.slice(1);
  const mime = types[path.extname(file)];
  if (!/^[a-zA-Z0-9_./-]+$/.test(file) || file.includes('..') || !mime || path.isAbsolute(file)) {
    res.writeHead(404).end();
    return;
  }
  fs.readFile(path.join(root, file), (err, data) => {
    if (err) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' }).end(data);
  });
}).listen(port, '127.0.0.1', () => console.log(`Preview http://127.0.0.1:${port}/`));
