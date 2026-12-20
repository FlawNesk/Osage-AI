// Bound bytes before decoding a request, an attachment, or a Discord CDN response.
export const limit = 1024 * 1024;
const extensions = new Map([
  ['image/png','png'], ['image/jpeg','jpg'], ['image/gif','gif'], ['video/mp4','mp4']
]);
export async function readBounded(source, max) {
  const length = Number(source.headers.get('content-length'));
  if (!source.body || !Number.isSafeInteger(length) || length < 0 || length > max) return null;
  const reader = source.body.getReader();
  const bytes = new Uint8Array(max);
  let offset = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) return bytes.slice(0, offset);
    if (value.length > max - offset) {
      await reader.cancel();
      return null;
    }
    bytes.set(value, offset);
    offset += value.length;
  }
}

const tag = (bytes, i, n=4) => String.fromCharCode(...bytes.subarray(i,i+n));
const sizeOK = (w,h) => w > 0 && h > 0 && w <= 8192 && h <= 8192 && w*h <= 16000000;
function gif(bytes, view) {
  if (!['GIF87a','GIF89a'].includes(tag(bytes,0,6))) return false;
  const width = view.getUint16(6,true), height = view.getUint16(8,true);
  if (!sizeOK(width,height)) return false;
  const palette = flags => flags & 128 ? 6 << (flags & 7) : 0;
  let p = 13 + palette(bytes[10]), frames = 0;
  while (p < bytes.length) {
    const block = bytes[p++];
    if (block === 59) return frames > 0 && p === bytes.length;
    if (block === 44) {
      if (++frames > 240 || frames*width*height > 96000000 ||
          view.getUint16(p,true)+view.getUint16(p+4,true) > width ||
          view.getUint16(p+2,true)+view.getUint16(p+6,true) > height) return false;
      p += 10 + palette(bytes[p+8]);
    } else if (block === 33) p++;
    else return false;
    while (p < bytes.length && bytes[p]) p += 1 + bytes[p];
    p++;
  }
  return false;
}

function png(bytes, view) {
  if (view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a ||
      view.getUint32(8) !== 13 || tag(bytes,12) !== 'IHDR' ||
      !sizeOK(view.getUint32(16),view.getUint32(20))) return false;
  let data = false;
  for (let p=33; p+12<=bytes.length;) {
    const type = tag(bytes,p+4), n = view.getUint32(p);
    p += n+12;
    if (type === 'acTL') return false;
    if (type === 'IDAT' && n) data = true;
    if (type === 'IEND') return data && n === 0 && p === bytes.length;
  }
  return false;
}

function jpeg(bytes,view) {
  if (view.getUint16(0) !== 0xffd8 || view.getUint16(bytes.length-2) !== 0xffd9) return false;
  for (let p=2; p+4<=bytes.length;) {
    if (bytes[p++] !== 255) return false;
    while (bytes[p] === 255) p++;
    const marker = bytes[p++], n = view.getUint16(p);
    if (n < 2 || p+n > bytes.length) return false;
    if (marker >= 0xc0 && marker <= 0xc3)
      return n >= 8 && sizeOK(view.getUint16(p+5),view.getUint16(p+3));
    if (marker === 0xda) break;
    p += n;
  }
  return false;
}

// Ordinary standalone MP4 files only. Inspect box boundaries, brands and video track size.
function mp4(bytes,view) {
  if (tag(bytes,4) !== 'ftyp' || view.getUint32(0)<16 ||
      !/^(isom|iso[2-9]|mp4[12]|avc1|M4V |dash)$/.test(tag(bytes,8))) return false;
  let video = false, data = false, count = 0;
  function boxes(start,end,parent) {
    let p = start;
    while (p+8<=end) {
      if (++count > 1024) return false;
      const type=tag(bytes,p+4), size=view.getUint32(p) || end-p;
      if (size<8 || p+size>end) return false;
      if (parent==='' && type==='mdat' && size>8) data=true;
      if ((parent==='' && type==='moov') || (parent==='moov' && type==='trak')) {
        if (!boxes(p+8,p+size,type)) return false;
      }
      if (parent==='trak' && type==='tkhd' && size>=92) {
        const width=view.getUint16(p+size-8), height=view.getUint16(p+size-4);
        if (width || height) {
          if (!sizeOK(width,height)) return false;
          video=true;
        }
      }
      p+=size;
    }
    return p===end;
  }
  return boxes(0,bytes.length,'') && video && data;
}

export function inspect(bytes, mime) {
  if (!bytes?.length || bytes.length>limit || !extensions.has(mime)) return null;
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const ext = extensions.get(mime);
  try {
    return ({png, jpg:jpeg, gif, mp4})[ext](bytes,view) ? {bytes,mime,ext} : null;
  } catch { return null; }
}

export function decode(uri) {
  if (typeof uri!=='string' || uri.length > 4*Math.ceil(limit/3)+32) return null;
  const prefix = /^data:(image\/(?:png|gif|jpeg)|video\/mp4);base64,/.exec(uri);
  if (!prefix) return null;
  const payload=uri.slice(prefix[0].length);
  if (!payload || payload.length%4 || /[^a-zA-Z0-9+/=]/.test(payload)) return null;
  try {
    const raw = atob(payload);
    if (raw.length>limit || btoa(raw)!==payload) return null;
    const bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
    return inspect(bytes,prefix[1]);
  } catch { return null; }
}

export async function download(attachment, channel) {
  const {size,content_type:mime,url,id}=attachment??{};
  if (!Number.isSafeInteger(size) || size<1 || size>limit || !extensions.has(mime) ||
      !/^\d{16,20}$/.test(id) || typeof url!=='string') return null;
  let parsed;
  try { parsed = new URL(url); } catch { return null; }
  const prefix = '/attachments/'+channel+'/'+id+'/';
  if (parsed.origin!=='https://cdn.discordapp.com' || parsed.username || parsed.password ||
      !parsed.pathname.startsWith(prefix) || !/^[^/]+$/.test(parsed.pathname.slice(prefix.length))) return null;
  // No bot header, no redirects and no user-provided links or embed proxies.
  const response = await fetch(parsed.href,{redirect:'manual',signal:AbortSignal.timeout(10000)});
  if (response.status===429 || response.status>=500) throw Error('CDN unavailable');
  if (response.status!==200) return null;
  const type=response.headers.get('content-type')?.split(';')[0].toLowerCase();
  if (type && type!=='application/octet-stream' && type!==mime) return null;
  const bytes=await readBounded(response,size);
  return bytes?.length===size ? inspect(bytes,mime) : null;
}
