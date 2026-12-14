'use strict';
const assert = require('node:assert/strict');
const https = require('node:https');
const {signed} = require('../tests/auth-fixtures.cjs');

function request(path, {method = 'GET', token, origin, body, host = 'atohome.cn'} = {}) {
  return new Promise((resolve, reject) => {
    const req = https.request({hostname:'127.0.0.1',port:8788,path,method,rejectUnauthorized:false,
      headers:{Host:host,...(token?{Cookie:'__Host-atohome-admin='+token}:{}),...(origin?{Origin:origin}:{}),...(body?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(JSON.stringify(body))}:{})}}, response => {
      let text='';response.setEncoding('utf8');response.on('data',chunk=>text+=chunk);
      response.on('end',()=>resolve({status:response.statusCode,headers:response.headers,text}));
    });
    req.on('error',reject);req.end(body?JSON.stringify(body):undefined);
  });
}
async function main() {
  const token=await signed();
  for (const path of ['/api/admin/config','/api/deployments/'+'a'.repeat(40),'/admin/admin.js']) {
    const result=await request(path);assert.equal(result.status,401,path);
    assert.equal(result.headers['cache-control'],'private, no-store');
  }
  assert.equal((await request('/api/admin/config',{token:await signed({sub:'999'})})).status,403);
  assert.equal((await request('/api/admin/config',{token:await signed({iat:1,exp:2})})).status,403);
  const config=await request('/api/admin/config',{token});assert.equal(config.status,200);
  assert.deepEqual(JSON.parse(config.text),{revision:0,github:null,cloudflare:null,activeOperation:null});
  assert.equal((await request('/api/admin/config/github',{method:'DELETE',token,origin:'https://evil.example',body:{revision:0}})).status,403);
  assert.equal((await request('/api/admin/config/github',{method:'DELETE',token,body:{revision:0}})).status,403);
  assert.equal((await request('/api/admin/config/github',{method:'DELETE',token,origin:'https://atohome.cn',body:{revision:1}})).status,409);
  assert.equal((await request('/api/admin/config',{token,host:'localhost'})).status,403);
  const asset=await request('/admin/admin.js',{token});assert.equal(asset.status,200);assert.match(asset.text,/PublicationContent/);
  const template=await request('/admin/publication-template.json',{token});assert.equal(template.status,200);assert.ok(JSON.parse(template.text).config.media);
  const admin=await request('/admin/',{token});assert.equal(admin.status,200);assert.match(admin.text,/server-publisher\.js/);
  assert.equal((await request('/api/deployments/'+'a'.repeat(40),{token})).status,503);
  assert.equal((await request('/')).status,200);
  console.log('PASS: local Pages auth, ID whitelist, expiry, D1 config, revision, Origin, alias, protected assets, deployment boundary and public site.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
