import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
const hashes=JSON.parse(readFileSync(new URL('./production-v0100-hashes.json',import.meta.url)));
const source=readFileSync(new URL('../js/unified-editor.js',import.meta.url),'utf8');
test('production entry uses reviewed global editor while preview remains separate',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const preview=readFileSync(new URL('../unified-editor.html',import.meta.url),'utf8');
 assert.match(html,/data-mode="production"/);
 const scriptHash=createHash('sha256').update(source.replace(/\r\n/g,'\n')).digest('hex').slice(0,12);
 assert.ok(html.includes('js/unified-editor.js?v=geo'+scriptHash),'production script cache reflects current source');
 assert.match(html,/css\/style.css\?v=mountain-soft-5/);
 assert.doesNotMatch(preview,/data-mode="production"/);
 assert.match(html,/id="itineraryGeometry"/);assert.doesNotMatch(source,/if\(!IS_PRODUCTION&&\$\('itineraryGeometry'\)\)/);
 assert.match(source,/migrateLegacyPlanDays\(restoredDays/);
});
test('v0.10.0 production modules match the release baseline and preserve storage',()=>{
 for(const name of ['quick-topology.js','mobile-touch-sort.js','planner.js','day-link.js','scroll-anchor.js','time-input.js','validation.js']){
  assert.equal(createHash('sha256').update(readFileSync(new URL('../js/'+name,import.meta.url),'utf8').replace(/\r\n/g,'\n')).digest('hex'),hashes[name],name+' production baseline unchanged');
 }
 // Preview adds presentation helpers after the unchanged production module.
 const productionQuick=readFileSync(new URL('../js/quick-add.js',import.meta.url),'utf8');
 const previewQuick=readFileSync(new URL('../preview/js/quick-add.js',import.meta.url),'utf8');
 assert.ok(previewQuick.startsWith(productionQuick),'Production quick-add logic must stay intact in Preview');
 assert.match(source,/IS_PRODUCTION\?'v0\.10\.3'/);
 assert.match(source,/mountain-planner\.global-autosave\.v1/);
 assert.doesNotMatch(source,/\(!IS_PRODUCTION\?/);
 assert.doesNotMatch(source,/if\(!IS_PRODUCTION\)try/);
});
