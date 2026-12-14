'use strict';
// Read-only browser smoke test. Only the local test fixture is signed, never forwarded browser cookies.
const http = require('node:http');
const https = require('node:https');
const {signed} = require('../tests/auth-fixtures.cjs');
http.createServer(async (req, res) => {
  if (req.headers.host !== '127.0.0.1:8799' || req.method !== 'GET' || !/^\/(?:admin\/(?!auth)|api\/admin\/config$|assets\/|locales\/|image-data\.js|favicon\.ico)/.test(req.url)) {
    res.writeHead(403).end(); return;
  }
  const upstream = https.get({hostname:'127.0.0.1', port:8788, path:req.url, rejectUnauthorized:false,
    headers:{host:'atohome.cn', cookie:'__Host-atohome-admin='+await signed()}}, response => {
    res.writeHead(response.statusCode,{'Content-Type':response.headers['content-type'] || 'application/octet-stream','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"});
    response.pipe(res);
  });
  upstream.on('error',error=>{console.error(error.message);res.writeHead(502).end();});
}).listen(8799,'127.0.0.1',()=>console.log('Read-only fixture: http://127.0.0.1:8799/admin/'));
