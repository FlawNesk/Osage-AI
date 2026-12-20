export const adminPage = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Osage AI · Mailbox</title><style>
body{max-width:680px;margin:5vh auto;padding:20px;background:#171719;color:#eee;font:16px/1.5 system-ui}
article{border:1px solid #666;border-radius:16px;padding:20px;margin:20px 0}
input,textarea,button{box-sizing:border-box;background:#2a2a2f;color:white;font:inherit;margin:4px 6px 4px 0;border:1px solid #666;padding:9px;border-radius:9px}
p{white-space:pre-wrap;overflow-wrap:anywhere}textarea,img,video{display:block;width:100%}button{cursor:pointer}small{color:#ccc}
</style>
<h1>Osage AI / Mailbox</h1><input id="secret" type="password" autocomplete="off" placeholder="Admin key">
<button id="reload">Inbox</button><output></output><main></main><script>
const el=t=>document.createElement(t), statusLine=document.querySelector('output');
async function call(path,body) {
  const r=await fetch(path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+document.querySelector('#secret').value,'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok)throw Error('HTTP '+r.status);
  return path.startsWith('/admin/media?') ? r.blob() : r.json();
}
async function loadPage(before){
  const main=document.querySelector('main');statusLine.textContent='…';
  try{
    const rows=await call('/admin?before='+before);main.replaceChildren();statusLine.textContent=rows.length?'':'Empty';
    for(const r of rows){
      const card=el('article'),meta=el('small'),p=el('p'),reply=el('textarea'),send=el('button');
      meta.textContent=r.name+' · '+r.category+' · '+new Date(r.created).toLocaleString();p.textContent=r.text;
      card.append(meta,p);main.append(card);
      function preview(src,video){
        const node=el(video?'video':'img');if(video){node.controls=true;node.preload='metadata';}
        node.src=src;card.append(node);
      }
      if(r.image && /^data:(image\\/(png|gif|jpeg)|video\\/mp4);base64,/.test(r.image))
        preview(r.image,r.image.startsWith('data:video/'));
      if(r.media){
        const show=el('button');show.textContent='View reply attachment';card.append(show);
        show.onclick=async()=>{
          try{
            const blob=await call('/admin/media?id='+r.id);
            const reader=new FileReader();
            reader.onload=()=>preview(reader.result,blob.type==='video/mp4');
            reader.readAsDataURL(blob);show.remove();
          }catch(e){show.textContent=e.message}
        };
      }
      reply.value=r.reply;reply.maxLength=1000;reply.placeholder='Reply';card.append(reply);
      for(const emoji of ['❤️','👍','✨','🐾']){const b=el('button');b.textContent=emoji;b.onclick=()=>reply.value+=emoji;card.append(b)}
      send.textContent='Reply';card.append(send);
      send.onclick=async()=>{if(r.media && !confirm('Replace the reply and remove its attachment?'))return;try{await call('/admin',{id:r.id,reply:reply.value});send.textContent='Sent ✓'}catch(e){send.textContent=e.message}};
    }
    if(rows.length===8){const more=el('button');more.textContent='Older →';more.onclick=()=>loadPage(rows[7].created);main.append(more)}
  }catch(e){statusLine.textContent=e.message}
}
document.querySelector('#reload').onclick=()=>loadPage(Number.MAX_SAFE_INTEGER);
</script>`;
