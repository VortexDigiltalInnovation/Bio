// Server statico minimo per Render. Nessuna dipendenza e nessun segreto.
const http = require('http'), fs = require('fs'), path = require('path');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const PUBLIC = /^\/(index\.html|sw\.js|manifest\.json|icons\/[\w.-]+\.png|assets\/[\w.-]+\.(png|jpg))$/;
http.createServer((req, res) => {
  let url = req.url.split('?')[0];
  if (url === '/api/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{"ok":true}'); }
  if (url === '/') url = '/index.html';
  if (!PUBLIC.test(url)) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(path.join(__dirname, url), (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(url)], 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}).listen(process.env.PORT || 3000, '0.0.0.0');
