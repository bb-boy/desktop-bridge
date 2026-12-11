// UI-only screenshot optimization. Keep capture geometry in the driver so
// its coordinate mapping stays consistent with the transmitted image.
export function prepareScreenshotPreview(message,args) {
  if(message.name!=='cua_get_desktop_state'||message.screenshotPreview!==true||
      args.max_image_dimension===0||args.screenshot_out_file!==undefined)return false;
  args.max_image_dimension??=1920;
  return true;
}

export async function compressScreenshotPreview(result,loadSharp,log=()=>{}) {
  if(result?.isError||!Array.isArray(result?.content))return result;
  const pictures=result.content.filter(item=>item.type==='image'&&item.mimeType==='image/png'&&typeof item.data==='string');
  if(!pictures.length)return result;
  try {
    const sharp=loadSharp();
    const content=await Promise.all(result.content.map(async item=>{
      if(!pictures.includes(item))return item;
      const source=Buffer.from(item.data,'base64');
      // No further resize: dimensions and capture_id belong to the driver.
      const encoded=await sharp(source,{limitInputPixels:64*1024*1024})
        .webp({quality:85,effort:3}).toBuffer();
      if(encoded.length>=source.length)return item;
      log('screenshot_preview_compressed',{originalBytes:source.length,bytes:encoded.length});
      return {...item,mimeType:'image/webp',data:encoded.toString('base64')};
    }));
    const changed=content.some((item,index)=>item!==result.content[index]);
    if(!changed)return result;
    const structured=result.structuredContent;
    const image=content.find(item=>item.type==='image');
    return {...result,content,...(structured?.screenshot_mime_type&&image
      ?{structuredContent:{...structured,screenshot_mime_type:image.mimeType}}:{})};
  } catch(error) {
    // Native encoder must never break screenshots or other tools.
    log('screenshot_preview_fallback',{type:error?.name});
    return result;
  }
}
