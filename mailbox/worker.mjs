import {adminPage} from './admin.mjs';
import {decode, download, limit, readBounded} from './media.mjs';

const age=30*86400000;
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
const json=(obj,status=200)=>Response.json(obj,{status,headers});
const hex=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
async function digest(value){
  const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return Array.from(new Uint8Array(h),n=>n.toString(16).padStart(2,'0')).join('');
}
const clean=db=>db.prepare('DELETE FROM tickets WHERE created < ?').bind(Date.now()-age).run();
// Discord credentials and the only allowed recipient are Worker secrets.
function discordOn(env) {
  return !!env.DISCORD_BOT_TOKEN && /^[0-9]{16,20}$/.test(env.DISCORD_OWNER_ID||'');
}
// Read-only diagnostics for the organizer. Never return user records, server IDs or credentials.
async function discordStatus(env){
  if(!discordOn(env))return json({configured:false});
  const auth={Authorization:'Bot '+env.DISCORD_BOT_TOKEN};
  async function check(resource,inspect){
    try{
      const r=await fetch('https://discord.com/api/v10/'+resource,{headers:auth,redirect:'manual'});
      const body=await r.json().catch(()=>null);
      if(!r.ok)return {status:r.status,code:Number.isSafeInteger(body?.code)?body.code:null};
      return {status:r.status,valid:!!inspect(body)};
    }catch{return {status:0}}
  }
  const bot=await check('users/@me',u=>u?.bot===true);
  if(!bot.valid)return json({configured:true,bot});
  const guild=await check('users/@me/guilds?limit=1',list=>Array.isArray(list)&&list.length>0);
  const recipient=await check('users/'+env.DISCORD_OWNER_ID,u=>u?.id===env.DISCORD_OWNER_ID&&!u.bot);
  return json({configured:true,bot,guild,recipient});
}

async function discordFailure(r,step){
  const details=await r.json().catch(()=>null);
  const code=Number.isSafeInteger(details?.code)?details.code:null;
  return Object.assign(Error('Discord request failed'),{step,code,status:r.status});
}
const snow=id=>typeof id==='string'&&/^[0-9]{16,20}$/.test(id);
const discordApi='https://discord.com/api/v10';
async function discordCall(env,path,options={}){
  return fetch(discordApi+path,{...options,redirect:'manual',
    headers:{...options.headers,Authorization:'Bot '+env.DISCORD_BOT_TOKEN}});
}
async function dmChannel(env){
  const r=await discordCall(env,'/users/@me/channels',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({recipient_id:env.DISCORD_OWNER_ID})});
  if(!r.ok)throw await discordFailure(r,'channel');
  const {id,type,recipients}=await r.json();
  if(type!==1||!snow(id)||!Array.isArray(recipients)||recipients.length!==1||
      recipients[0].id!==env.DISCORD_OWNER_ID)throw Error('Invalid DM recipient');
  return id;
}
async function linkMessage(db,ticket,channel,message,bot){
  if(!snow(bot)||!snow(channel)||!snow(message))throw Error('Invalid DM link');
  await db.prepare('INSERT OR IGNORE INTO discord_links(ticket,channel,message,bot) VALUES (?,?,?,?)')
    .bind(ticket,channel,message,bot).run();
}
async function dm(env,ticket) {
  const channel=await dmChannel(env);
  const kind={bug:['Erro',0xe89caa],idea:['Ideia',0x94bbdf],other:['Feedback',0xb6b5c8]}[ticket.category];
  const ref=ticket.id.slice(0,8).toUpperCase();
  const embed={title:kind[0]+'   /   #'+ref,color:kind[1],description:ticket.text || undefined,
    author:{name:'Osage AI   ·   Mailbox'},fields:[
      {name:'De',value:ticket.name,inline:true},
      {name:'Recebido',value:'<t:'+Math.floor(ticket.created/1000)+':f>',inline:true}],
    footer:{text:'Use Responder nesta mensagem  ·  ✅ = resposta salva no app'}};
  const body=new FormData();
  const payload={embeds:[embed],allowed_mentions:{parse:[]},nonce:ticket.id.slice(0,24),enforce_nonce:true};
  if(ticket.image){
    const file=decode(ticket.image);
    if(!file)throw Error('Invalid attachment');
    const filename='feedback.'+file.ext;
    body.set('files[0]',new Blob([file.bytes],{type:file.mime}),filename);
    if(file.ext!=='mp4')embed.image={url:'attachment://'+filename};
  }
  body.set('payload_json',JSON.stringify(payload));
  const r=await discordCall(env,'/channels/'+channel+'/messages',{method:'POST',body});
  if(!r.ok)throw await discordFailure(r,'message');
  const sent=await r.json();
  if(sent.channel_id!==channel||!sent.author?.bot)throw Error('Unexpected message');
  await linkMessage(env.DB,ticket.id,channel,sent.id,sent.author.id);
}

// Only link an old notification if its exact sender, content and timestamp match one ticket.
async function legacyLink(db,m,channel,bot){
  if(!m||m.author?.id!==bot||m.channel_id!==channel||!m.content?.startsWith('OsageIA · ')||!snow(m.id))return;
  const at=Date.parse(m.timestamp);
  if(!Number.isFinite(at))return;
  const rows=await db.prepare("SELECT id FROM tickets WHERE created BETWEEN ? AND ? AND reply='' AND 'OsageIA · '||category||' · '||name||char(10)||text=? LIMIT 2")
    .bind(at-90000,at+5000,m.content).all();
  if(rows.results.length===1)await linkMessage(db,rows.results[0].id,channel,m.id,bot);
}
async function syncDiscord(env){
  if(!discordOn(env))return {configured:false};
  const db=env.DB, owner=env.DISCORD_OWNER_ID;
  const active=await db.prepare('SELECT 1 AS present FROM tickets WHERE created>=? LIMIT 1').bind(Date.now()-age).first();
  if(!active)return {synced:0,marked:0};
  let record=await db.prepare('SELECT * FROM discord_cursor WHERE owner=?').bind(owner).first();
  if(!record){
    const channel=await dmChannel(env);
    const bot=await discordCall(env,'/users/@me');
    if(!bot.ok)throw await discordFailure(bot,'identity');
    const me=await bot.json();
    if(!me.bot||!snow(me.id))throw Error('Bot not identified');
    record={channel,bot:me.id,last_id:'0'};
  }
  const {channel,bot,last_id}=record;
  const query=last_id==='0'?'?limit=80':'?limit=80&after='+last_id;
  const url='/channels/'+channel+'/messages';
  const r=await discordCall(env,url+query);
  if(!r.ok)throw await discordFailure(r,'history');
  const messages=(await r.json()).filter(m=>snow(m.id)&&m.channel_id===channel&&BigInt(m.id)>BigInt(last_id))
    .sort((a,b)=>BigInt(a.id)<BigInt(b.id)?-1:1);
  let cursor=last_id,synced=0,marked=0,downloads=0;
  for(const m of messages){
    if(downloads>=6)break;
    const previous=cursor;
    cursor=m.id;
    const ref=m.message_reference;
    if(m.author?.id!==owner||m.author.bot||m.type!==19||!snow(ref?.message_id)||
       (ref.type??0)!==0||ref.channel_id!==channel||m.guild_id||(!m.content?.trim()&&!m.attachments?.length))continue;
    const target=ref.message_id;
    const find=()=>db.prepare('SELECT ticket,answered FROM discord_links WHERE channel=? AND message=? AND bot=?')
      .bind(channel,target,bot).first();
    let link=await find();
    if(!link&&m.referenced_message?.id===target){
      await legacyLink(db,m.referenced_message,channel,bot);
      link=await find();
    }
    if(!link||(link.answered&&BigInt(link.answered)>=BigInt(m.id)))continue;
    const reply=(m.content||'').trim();
    if(reply.length>4000 || (m.attachments?.length||0)>1)continue;
    let file;
    if(m.attachments?.length){
      downloads++;
      try{file=await download(m.attachments[0],channel);}
      catch{cursor=previous;break;} // Retry a transient CDN failure next tick.
      if(!file)continue;
    }
    // The compare-and-swap and replacement are one D1 transaction, including on concurrent sync.
    const mutate=[
      db.prepare(`UPDATE discord_links SET answered=? WHERE ticket=? AND answered IS ?
        AND EXISTS (SELECT 1 FROM tickets WHERE id=? AND created>=?)
        AND (?=0 OR EXISTS (SELECT 1 FROM reply_media WHERE ticket=?) OR (SELECT count(*) FROM reply_media)<96)`)
        .bind(m.id,link.ticket,link.answered,link.ticket,Date.now()-age,file?1:0,link.ticket),
      db.prepare('UPDATE tickets SET reply=? WHERE id=? AND EXISTS (SELECT 1 FROM discord_links WHERE ticket=? AND answered=?)')
        .bind(reply,link.ticket,link.ticket,m.id),
      db.prepare('DELETE FROM reply_media WHERE ticket=? AND EXISTS (SELECT 1 FROM discord_links WHERE ticket=? AND answered=?)')
        .bind(link.ticket,link.ticket,m.id)
    ];
    if(file)mutate.push(db.prepare('INSERT INTO reply_media(ticket,version,mime,data) SELECT ticket,?,?,? FROM discord_links WHERE ticket=? AND answered=?')
      .bind(crypto.randomUUID(),file.mime,file.bytes.buffer,link.ticket,m.id));
    const [saved]=await db.batch(mutate);
    if(saved.meta.changes)synced++;
    if(synced>=8)break;
  }
  if(cursor!==last_id||last_id==='0'){
    await db.prepare('INSERT INTO discord_cursor(owner,channel,bot,last_id) VALUES (?,?,?,?) ON CONFLICT(owner) DO UPDATE SET last_id=excluded.last_id WHERE discord_cursor.last_id=?')
      .bind(owner,channel,bot,cursor,last_id).run();
  }
  const due=await db.prepare("SELECT l.message FROM discord_links l JOIN tickets t ON l.ticket=t.id WHERE l.marked=0 AND l.channel=? AND l.bot=? AND (t.reply<>'' OR l.answered IS NOT NULL) LIMIT 6")
    .bind(channel,bot).all();
  for(const {message} of due.results){
    const ack=await discordCall(env,url+'/'+message+'/reactions/%E2%9C%85/@me',{method:'PUT'});
    if(ack.ok||ack.status===404){
      await db.prepare('UPDATE discord_links SET marked=? WHERE message=?').bind(ack.ok?1:2,message).run();
      if(ack.ok)marked++;
    }else if(ack.status===429)break;
  }
  return {synced,marked};
}

async function deliver(env,id) {
  const db=env.DB, now=Date.now();
  const lock=await db.prepare('UPDATE discord_queue SET next_try=?, attempts=attempts+1 WHERE id=? AND next_try<=? AND attempts<8')
    .bind(now+600000,id,now).run();
  if(!lock.meta.changes)return {status:'not_due'};
  const row=await db.prepare('SELECT * FROM tickets WHERE id=? AND created>=?').bind(id,now-age).first();
  try{
    if(row)await dm(env,row);
    await db.prepare('DELETE FROM discord_queue WHERE id=?').bind(id).run();
    return {status:row?'delivered':'expired'};
  }catch(e){
    console.warn('Private Discord notification pending. Check bot and DM permissions.');
    if(e.step==='channel'||e.step==='message')return {status:'failed',step:e.step,http:e.status,code:e.code};
    return {status:'failed'};
  }
}
export default {
  async scheduled(_,env){
    await clean(env.DB);
    if(discordOn(env)){
      const due=await env.DB.prepare('SELECT id FROM discord_queue WHERE next_try<=? AND attempts<8 LIMIT 4').bind(Date.now()).all();
      for(const {id} of due.results)await deliver(env,id);
      await syncDiscord(env);
    }
  },
  async fetch(req,env,ctx){
    const url=new URL(req.url), path=url.pathname, method=req.method;
    if(path==='/inbox'&&method==='GET')return new Response(adminPage,{headers:{...headers,'Content-Type':'text/html;charset=utf-8'}});
    if(path==='/version'&&method==='GET')return json({version:env.PLAYTEST_VERSION||''});
    const token=(req.headers.get('Authorization')||'').match(/^Bearer (.+)$/)?.[1];
    if(!token||!env.ADMIN||!env.INVITE)return json({},401);
    if(path==='/admin/discord' && method==='GET')return token===env.ADMIN?discordStatus(env):json({},403);
    // Only a queued, due ticket can be retried. Recipient and payload are never taken from this call.
    if(path==='/admin/discord' && method==='POST'){
      if(token!==env.ADMIN)return json({},403);
      if(!discordOn(env))return json({},409);
      if(Number(req.headers.get('Content-Length')||Infinity)>128)return json({},413);
      const data=await req.json().catch(()=>null);
      if(typeof data?.id!=='string'||!hex(data.id))return json({},400);
      return json(await deliver(env,data.id));
    }
    if(path==='/admin/sync' && method==='POST')return token===env.ADMIN?json(await syncDiscord(env)):json({},403);
    const admin=path==='/admin'||path==='/admin/media';
    if(admin?token!==env.ADMIN:!hex(token))return json({},403);
    const db=env.DB;
    const now=Date.now(), min=now-age;
    if(method==='GET'&&(path==='/admin/media'||path==='/reply/media')){
      const id=admin?url.searchParams.get('id'):await digest(token);
      if(!hex(id))return json({},400);
      const row=await db.prepare(`SELECT m.mime,m.data FROM reply_media m JOIN tickets t ON t.id=m.ticket
        WHERE t.id=? AND t.created>=? AND (?=1 OR m.version=?)`)
        .bind(id,min,admin?1:0,url.searchParams.get('v')||'').first();
      if(!row)return json({},404);
      return new Response(new Uint8Array(row.data),{headers:{...headers,'Content-Type':row.mime}});
    }
    if(method==='GET'&&admin){
      const before=Number(url.searchParams.get('before')||Number.MAX_SAFE_INTEGER);
      const rows=await db.prepare('SELECT t.*,m.mime AS media FROM tickets t LEFT JOIN reply_media m ON t.id=m.ticket WHERE t.created >= ? AND t.created < ? ORDER BY t.created DESC LIMIT 8').bind(min,before).all();
      return json(rows.results);
    }
    if(method==='GET'&&path==='/reply'){
      const row=await db.prepare('SELECT t.name, substr(t.text,1,85) AS subject, t.reply, m.version, m.mime, length(m.data) AS bytes FROM tickets t LEFT JOIN reply_media m ON t.id=m.ticket WHERE t.id=? AND t.created >= ?').bind(await digest(token),min).first();
      if(!row)return json({},404);
      const {name,subject,reply,version,mime,bytes}=row;
      return json({name,subject,reply,media:version?{version,mime,bytes}:undefined});
    }
    if(method!=='POST'||(path!=='/admin'&&path!=='/tickets'))return json({},404);
    if(req.headers.get('Content-Type')?.split(';')[0]!=='application/json')return json({},415);
    const bytes=await readBounded(req,admin?8192:4*Math.ceil(limit/3)+20000);
    if(!bytes)return json({},413);
    let d;
    try{d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{return json({},400);}
    if(!d)return json({},400);
    if(admin){
      if(!hex(d.id)||typeof d.reply!=='string'||!d.reply.trim()||d.reply.length>1000)return json({},400);
      const [res]=await db.batch([
        db.prepare('UPDATE tickets SET reply=? WHERE id=? AND created>=?').bind(d.reply,d.id,min),
        db.prepare('DELETE FROM reply_media WHERE ticket=?').bind(d.id)
      ]);
      return json({},res.meta.changes?200:404);
    }
    if(d.invite!==env.INVITE)return json({},403);
    const name=typeof d.name==='string'?d.name.trim().normalize('NFC'):'';
    if(Array.from(name).length>40 || /[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(name) ||
       !/[\p{L}\p{N}\p{S}\p{P}]/u.test(name.replace(/[\u115f\u1160\u3164\uffa0]/g,'')))return json({},400);
    if(typeof d.text!=='string'||(!d.text.trim()&&!d.image)||Array.from(d.text).length>2400||![ 'bug','idea','other' ].includes(d.category)||
       typeof d.image!=='string'||(d.image&&!decode(d.image)))return json({},400);
    const result=await db.prepare('INSERT OR IGNORE INTO tickets(id,created,name,category,text,image) SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM tickets WHERE created>=?) < 100 AND (?=0 OR (SELECT count(*) FROM tickets WHERE image<>\'\' AND created>=?) < 96)')
      .bind(await digest(token),now,name,d.category,d.text,d.image,now-86400000,d.image?1:0,min).run();
    if(!result.meta.changes)return json({},429);
    if(discordOn(env)){
      const id=await digest(token);
      await db.prepare('INSERT INTO discord_queue(id) VALUES (?)').bind(id).run();
      ctx.waitUntil(deliver(env,id));
    }
    return json({},201);
  }
};
