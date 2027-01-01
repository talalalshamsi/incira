// The site serves its own images and names incira.ae as its address.
// Runs with plain Node (no jsdom): node --test tests/own-assets.test.cjs
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
test('no page still loads anything from the old taraf address',()=>{
  for(const f of ['index.html','privacy.html'])assert.doesNotMatch(fs.readFileSync(path.join(root,f),'utf8'),/talalalshamsi\.github\.io\/taraf/);
});
test('canonical, og:url and JSON-LD url are https://incira.ae/',()=>{
  assert.match(html,/<link rel="canonical" href="https:\/\/incira\.ae\/">/);
  assert.match(html,/<meta property="og:url" content="https:\/\/incira\.ae\/">/);
  const ld=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld.url,'https://incira.ae/');
  for(const k of ['image','logo'])assert.match(ld[k],/^https:\/\/incira\.ae\/img\//);
});
test('every image the page names exists in this repo',()=>{
  const refs=new Set([...html.matchAll(/(?:src|href|content)="(?:https:\/\/incira\.ae\/)?(img\/[^"]+)"/g)].map(m=>m[1]));
  const ld=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  for(const k of ['image','logo'])refs.add(ld[k].replace('https://incira.ae/',''));
  assert.ok(refs.size>=12);
  for(const r of refs)assert.ok(fs.existsSync(path.join(root,r)),r+' missing');
});
test('robots.txt and sitemap.xml point at incira.ae',()=>{
  assert.match(fs.readFileSync(path.join(root,'robots.txt'),'utf8'),/Sitemap: https:\/\/incira\.ae\/sitemap\.xml/);
  const sm=fs.readFileSync(path.join(root,'sitemap.xml'),'utf8');
  assert.match(sm,/<loc>https:\/\/incira\.ae\/<\/loc>/);assert.doesNotMatch(sm,/github\.io/);
});
