// Adapt only the input validator of the pinned local DevKit. No changes to
// sign-in, token storage, request destination, or plan permissions.
import {readFileSync,writeFileSync} from 'node:fs';
export function enableVision(file){
  const src=readFileSync(file,'utf8');
  const notice='// Modified by Floor Plan 3D: accept bounded JPEG user inputs. This modified file is distributed under the accompanying OpenAI Sign-in with ChatGPT DevKit Noncommercial License.\n';
  if(src.startsWith(notice)){
    if(src.includes('message.content.length <= 3 &&'))writeFileSync(file,src.replace('message.content.length <= 3 &&','message.content.length <= 8 &&'));
    else if(!src.includes('message.content.length <= 8 &&'))throw Error('Review the existing image adapter');
    return;
  }
  const guard='typeof message.content !== "string"';
  if(src.split(guard).length!==2)throw Error('Review the new SDK message format before enabling images');
  const imageGuard=`(typeof message.content !== "string" && !(message.role === "user" &&
        Array.isArray(message.content) && message.content.length >= 2 && message.content.length <= 8 &&
        message.content.every((part,i)=>isObject(part) && (i===0 ?
            part.type==="input_text" && typeof part.text==="string" && part.text.length<=25000 :
            part.type==="input_image" && typeof part.image_url==="string" &&
            part.image_url.length<=4500000 && part.image_url.startsWith("data:image/jpeg;base64,/9j/")))))`;
  writeFileSync(file,notice+src.replace(guard,imageGuard));
}
