import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {apply} from './index.js';
import {createPanelApi} from './core.mjs';
import {createGroupImporter} from './group-import.mjs';

test('DSH bundle resolves its runtime files', () => {
  const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)));
  assert.equal(typeof apply, 'function');
  for (const path of [...pkg.files, pkg.dsh.bundle.patch, pkg.exports['./client']]) assert.ok(readFileSync(new URL(path, import.meta.url)).length);
});

test('unconfigured balance sends no requests', async () => {
  let calls = 0;
  const api = createPanelApi({fetchImpl: async () => { calls++; }});
  assert.equal((await api.getBalance()).code, 'TOKEN_NOT_CONFIGURED');
  assert.equal(calls, 0);
});

test('only selected models are saved after confirmation', async () => {
  const entry = {options:{id:'demo', name:'@deepseek-ai/dsh-llm-pi-ai', config:{}},fiber:{}};
  const importer = createGroupImporter({
    getEditor: () => ({entries:()=>[entry], edit:async (target,change)=>{target.options.config=change(target.options.config);}}),
    credentials:{set:async()=>{}},getApi:()=>({getPage:async()=>({ok:true,data:[{id:1,name:'Example'}]})}),
    fetchImpl:async()=>({ok:true,json:async()=>({data:[{id:'first'},{id:'second'}]})})
  });
  const {ticket}=await importer.preview({tokenId:1,providerId:'example',api:'openai-responses',apiKey:'fixture-only'});
  assert.deepEqual(entry.options.config,{});
  assert.equal((await importer.commit({ticket,models:[]})).ok,false);
  const modelOptions = { input: ['text', 'image'], reasoningEfforts: {low:'low', medium:'medium', high:'high'} };
  assert.equal((await importer.commit({ticket,models:['second'],modelOptions})).ok,true);
  assert.deepEqual(entry.options.config.providers.example.models,[{id:'second', name:'second', ...modelOptions}]);
  importer.dispose();
});
