import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {prepareScreenshotPreview,compressScreenshotPreview} from '../agent/screenshot-preview.mjs';

const message={name:'cua_get_desktop_state',screenshotPreview:true};
test('only relay-authorized UI captures receive the default cap',()=>{
  const args={};
  assert.equal(prepareScreenshotPreview(message,args),true);
  assert.deepEqual(args,{max_image_dimension:1920});
  for(const input of [{max_image_dimension:0},{screenshot_out_file:'screen.png'}]){
    const copy={...input};
    assert.equal(prepareScreenshotPreview(message,copy),false);
    assert.deepEqual(copy,input);
  }
  const explicit={max_image_dimension:1280};
  assert.equal(prepareScreenshotPreview(message,explicit),true);
  assert.deepEqual(explicit,{max_image_dimension:1280});
  for(const m of [{name:message.name},{...message,screenshotPreview:false},{...message,name:'read_file'},{...message,name:'cua_get_window_state'}]){
    const other={};
    assert.equal(prepareScreenshotPreview(m,other),false);
    assert.deepEqual(other,{});
  }
});

const picture={type:'image',mimeType:'image/png',data:Buffer.alloc(100,42).toString('base64')};
const result={content:[{type:'text',text:'capture'},picture],structuredContent:{capture_id:'abc',screenshot_width:1920,screenshot_height:1080,screenshot_original_width:2560,screenshot_original_height:1440}};
const encoder=bytes=>()=>()=>({webp(options){assert.deepEqual(options,{quality:85,effort:3});return {toBuffer:async()=>Buffer.alloc(bytes,9)};}});
test('compresses PNG only, preserves metadata and does not mutate input',async()=>{
  const compressed=await compressScreenshotPreview(result,encoder(20));
  assert.equal(compressed.content[1].mimeType,'image/webp');
  assert.equal(Buffer.from(compressed.content[1].data,'base64').length,20);
  assert.equal(compressed.content[0],result.content[0]);
  assert.equal(compressed.structuredContent,result.structuredContent);
  const metadata={...result,structuredContent:{...result.structuredContent,screenshot_mime_type:'image/png'}};
  const updated=await compressScreenshotPreview(metadata,encoder(20));
  assert.deepEqual(updated.structuredContent,{...metadata.structuredContent,screenshot_mime_type:'image/webp'});
  assert.equal(metadata.structuredContent.screenshot_mime_type,'image/png');
  assert.equal(result.content[1].mimeType,'image/png');
});
test('preserves original on missing encoder, encoder failure or no savings',async()=>{
  assert.equal(await compressScreenshotPreview(result,()=>{throw Error('missing');}),result);
  assert.equal(await compressScreenshotPreview(result,()=>()=>({webp(){throw Error('encode');}})),result);
  assert.equal((await compressScreenshotPreview(result,encoder(100))).content[1],picture);
  const error={...result,isError:true};
  assert.equal(await compressScreenshotPreview(error,()=>{assert.fail();}),error);
  const file={content:[{type:'text',text:'saved'}],structuredContent:{screenshot_file_path:'screen.png'}};
  assert.equal(await compressScreenshotPreview(file,()=>{assert.fail();}),file);
});
test('real Sharp WebP encoder preserves pixel dimensions',async t=>{
  const require=createRequire(new URL('../client/package.json',import.meta.url));
  let sharp;
  try{sharp=require('sharp');}catch{t.skip('runtime encoder not installed');return;}
  const width=1920,height=1080;
  const raw=Buffer.alloc(width*height*3);
  for(let i=0;i<raw.length;i+=3){const x=(i/3)%width,y=Math.floor(i/3/width);raw[i]=x%256;raw[i+1]=y%256;raw[i+2]=(x^y)%256;}
  const png=await sharp(raw,{raw:{width,height,channels:3}}).png().toBuffer();
  const compressed=await compressScreenshotPreview({content:[{type:'image',mimeType:'image/png',data:png.toString('base64')}]},()=>sharp);
  const item=compressed.content[0];
  assert.equal(item.mimeType,'image/webp');
  const webp=Buffer.from(item.data,'base64');
  const meta=await sharp(webp).metadata();
  assert.equal(meta.format,'webp');assert.equal(meta.width,width);assert.equal(meta.height,height);
  assert.ok(webp.length<png.length);
  t.diagnostic('PNG '+png.length+' bytes -> WebP '+webp.length+' bytes');
});
