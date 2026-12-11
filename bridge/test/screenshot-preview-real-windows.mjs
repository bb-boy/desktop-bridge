/** Manual Windows smoke test: isolated relay and agent, no desktop actions. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {startServer} from '../server/index.mjs';
import {opaque,hash,passwordHash} from '../server/security.mjs';
const project=fileURLToPath(new URL('../',import.meta.url));
const runtime=path.join(project,'client');
const sharp=createRequire(path.join(runtime,'package.json'))('sharp');
const driver=process.env.CUA_DRIVER_PATH??path.join(process.env.LOCALAPPDATA,'Programs','Cua','cua-driver','bin','cua-driver.exe');
assert.ok(fs.existsSync(driver),'Installed CUA driver required');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bridge-webp-real-'));
const token=opaque(),access=opaque(),deviceId='preview-fixture';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let server,agent,client;
try{
 server=await startServer({baseUrl:'http://127.0.0.1:9876',port:0,dataDir:dir,
  ownerPasswordHash:await passwordHash(opaque()),devices:[{id:deviceId,name:'Preview test',tokenHash:hash(token)}]});
 const origin='http://127.0.0.1:'+server.httpServer.address().port;
 server.store.saveGrant(hash(access),'access','test',{clientId:'test',ownerId:'owner',scopes:['desktop']},Date.now()+120000);
 const cfg=path.join(dir,'agent-config.json');
 fs.writeFileSync(cfg,JSON.stringify({serverUrl:origin,deviceId,deviceToken:token,runtimeDir:runtime,mcpEntry:path.join(project,'test','fixture-mcp.mjs'),workingDirectory:dir,cuaDriver:{enabled:true,command:driver}}));
 agent=spawn(process.execPath,[path.join(project,'agent','agent.mjs'),cfg],{cwd:project,stdio:['ignore','ignore','ignore','ipc'],env:{...process.env,DESKTOP_BRIDGE_SUPPRESS_NOTIFICATIONS:'1'}});
 const end=Date.now()+45000;
 while(!server.broker.devices().some(d=>d.id===deviceId&&d.toolsAvailable)){
  assert.equal(agent.exitCode,null);assert.ok(Date.now()<end,'Agent connection timeout');await sleep(100);
 }
 assert.ok(server.store.tools(deviceId,'owner').some(t=>t.name==='cua_get_desktop_state'));
 client=new Client({name:'preview-test',version:'1'},{capabilities:{}});
 await client.connect(new StreamableHTTPClientTransport(new URL(origin+'/mcp'),{requestInit:{headers:{authorization:'Bearer '+access}}}));
 const call=async args=>{const r=await client.callTool({name:'cua_get_desktop_state',arguments:{device_id:deviceId,...args}});assert.ok(!r.isError,JSON.stringify(r.content.filter(c=>c.type==='text')));return r;};
 const fetchImage=async r=>{
  assert.ok(!r.content.some(c=>c.type==='image'));
  const d=r._meta.desktopBridge.screenshot;
  const response=await fetch(d.url.replace('http://127.0.0.1:9876',origin),{headers:{authorization:'Bearer '+d.token}});
  assert.equal(response.status,200);const data=Buffer.from(await response.arrayBuffer());
  const m=await sharp(data).metadata();
  assert.equal(response.headers.get('content-type'),'image/'+m.format);
  assert.equal(m.width,r.structuredContent.screenshot_width);assert.equal(m.height,r.structuredContent.screenshot_height);
  assert.equal(r.structuredContent.screenshot_mime_type,'image/'+m.format);
  return {width:m.width,height:m.height,format:m.format,bytes:data.length};
 };
 const ui=await call({});const preview=await fetchImage(ui);
 assert.ok(Math.max(preview.width,preview.height)<=1920);
 assert.equal(preview.format,'webp');
 assert.equal(server.store.call(ui.structuredContent.desktopBridgeCallId,'owner').result.content.find(c=>c.type==='image').mimeType,'image/webp');
 const originalResult=await client.callTool({name:'cua_get_desktop_state',arguments:{device_id:deviceId,max_image_dimension:0}});
 let original;
 if(originalResult.isError){
   assert.match(originalResult.content[0].text,/exceeded the transfer limit/);
   const nativeFile=path.join(dir,'native.png');
   const saved=await call({max_image_dimension:0,screenshot_out_file:nativeFile});
   const png=fs.readFileSync(nativeFile),meta=await sharp(png).metadata();
   assert.equal(meta.format,'png');assert.equal(meta.width,saved.structuredContent.screen_width);assert.equal(meta.height,saved.structuredContent.screen_height);
   original={format:'png',width:meta.width,height:meta.height,bytes:png.length,transfer:'file-only (existing limit)'};
 }else{original=await fetchImage(originalResult);assert.equal(original.format,'png');}
 const model=await call({image_delivery:'model',max_image_dimension:1920});
 const image=model.content.find(c=>c.type==='image');assert.equal(image.mimeType,'image/png');
 const modelBytes=Buffer.from(image.data,'base64');
 const m=await sharp(modelBytes).metadata();assert.equal(m.width,preview.width);assert.equal(m.height,preview.height);
 console.log(JSON.stringify({result:'PASS',preview,original,model:{format:m.format,bytes:modelBytes.length}}));
}finally{
 if(client)await client.close().catch(()=>{});
 if(agent&&agent.exitCode===null){agent.send?.({type:'stop'});await Promise.race([once(agent,'exit').catch(()=>{}),sleep(6000)]);if(agent.exitCode===null)agent.kill();}
 if(server)await server.close().catch(()=>{});
 fs.rmSync(dir,{recursive:true,force:true,maxRetries:12,retryDelay:100});
}
