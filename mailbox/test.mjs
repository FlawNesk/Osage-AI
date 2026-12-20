import {inspect, decode, limit, readBounded} from './media.mjs';
import {adminPage} from './admin.mjs';
import service from './worker.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
const db=new DatabaseSync(':memory:');
const schema=readFileSync(new URL('schema.sql',import.meta.url),'utf8');
db.exec('PRAGMA foreign_keys=ON');
db.exec(schema.split('-- Additive')[0]);
db.prepare('INSERT INTO tickets(id,created,name,category,text,reply) VALUES (?,?,?,?,?,?)').run('old',1,'beta','bug','old text','old reply');
db.exec(schema);
db.exec(schema);
assert.equal(db.prepare('SELECT reply FROM tickets WHERE id=?').get('old').reply,'old reply');
assert.doesNotThrow(()=>new Function(adminPage.split('<script>')[1].split('</script>')[0]));
const jpeg='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAADAAMDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD8qqKKKAP/2Q==';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAMAAAADCAYAAABWKLW/AAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAAMSURBVBhXY2AgCgAAACcAAWCd1pYAAAAASUVORK5CYII=';
const gif='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
// Minimal synthetic ISO BMFF structure for transport tests. No codecs needed.
function box(type,...payload){
  const body=Buffer.concat(payload),header=Buffer.alloc(8);
  header.writeUInt32BE(8+body.length);header.write(type,4);
  return Buffer.concat([header,body]);
}
const header=Buffer.alloc(84);
header.writeUInt16BE(16,76);header.writeUInt16BE(16,80);
const video=Buffer.concat([box('ftyp',Buffer.from('isom0000')),box('moov',box('trak',box('tkhd',header))),box('mdat',Buffer.alloc(32))]);
const mp4='data:video/mp4;base64,'+video.toString('base64');
assert.equal(inspect(video.subarray(0,20),'video/mp4'),null);
assert.equal(inspect(new Uint8Array(limit+1),'image/gif'),null);
assert.equal(decode(png.replace('png','jpeg')),null);
assert.equal(decode(gif.replace('gif','svg+xml')),null);
const huge=decode(gif).bytes;huge[7]=255;
assert.equal(inspect(huge,'image/gif'),null);
assert.equal(await readBounded(new Response('too big'),2),null);
const env={ADMIN:'private test',INVITE:'test',DB:{prepare:sql=>({bind:(...args)=>{
  args=args.map(a=>a instanceof ArrayBuffer?new Uint8Array(a):a);
  const cmd=db.prepare(sql);
  return {first:()=>cmd.get(...args),all:()=>({results:cmd.all(...args)}),run:()=>({meta:cmd.run(...args)})};
}}),batch(commands){db.exec('BEGIN');try{const rows=commands.map(c=>c.run());db.exec('COMMIT');return rows;}catch(e){db.exec('ROLLBACK');throw e;}}}};
const req=(path,key,data)=>{
  const body=JSON.stringify(data);
  return service.fetch(new Request('https://example.invalid/'+path,{headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Content-Length':String(Buffer.byteLength(body||''))},method:data?'POST':'GET',body}),env,{});
};
const a='a'.repeat(64),b='b'.repeat(64),ticket={name:' おさげ 🌧️ ',invite:'test',category:'idea',text:'日本語 · texto',image:jpeg};
assert.equal((await req('tickets',a,{...ticket,invite:'bad'})).status,403);
assert.equal((await req('tickets',a,{...ticket,image:'data:text/html,bad'})).status,400);
for(const name of [undefined,'','   ','\u200b','\u3164','a\nb','x'.repeat(41)]){
  assert.equal((await req('tickets',a,{...ticket,name})).status,400)
}
assert.equal((await req('tickets',a,{...ticket,image:'x'.repeat(1500000)})).status,413);
assert.equal((await req('tickets',a,ticket)).status,201);
assert.equal((await req('admin',a)).status,403);
assert.equal((await req('reply',b)).status,404);
const [row]=await (await req('admin',env.ADMIN)).json();
assert.equal(row.name,ticket.name.trim());assert.equal(row.image,ticket.image); assert.notEqual(row.id,a);
assert.equal((await req('admin',env.ADMIN,{id:row.id,reply:'Thanks ❤️'})).status,200);
assert.deepEqual(await (await req('reply',a)).json(),{name:ticket.name.trim(),reply:'Thanks ❤️',subject:ticket.text});
const calls=[];
let pending;
const originalFetch=globalThis.fetch;
const channelId='987654321098765432',botId='1545320950961152000';
const sent=id=>Response.json({id,channel_id:channelId,author:{bot:true,id:botId}});
globalThis.fetch=async(url,options)=>{
    assert.equal(options.redirect,'manual'); calls.push({url,options});
    return url.endsWith('/users/@me/channels')?
      Response.json({type:1,id:'987654321098765432',recipients:[{id:'123456789012345678'}]}):sent('110000000000000001');
};
try {
    const args={...ticket,text:'@everyone test',recipient_id:'invalid'};
    const bot={...env,DISCORD_OWNER_ID:'123456789012345678',DISCORD_BOT_TOKEN:'test'};
    const request=new Request('https://example.invalid/tickets',{method:'POST',body:JSON.stringify(args),
      headers:{Authorization:'Bearer '+b,'Content-Type':'application/json','Content-Length':'300'}});
    assert.equal((await service.fetch(request,bot,{waitUntil:p=>pending=p})).status,201);
    await pending;
    assert.equal(calls.length,2);
    assert.equal(JSON.parse(calls[0].options.body).recipient_id,bot.DISCORD_OWNER_ID);
    assert.equal(calls[1].url,'https://discord.com/api/v10/channels/987654321098765432/messages');
    const payload=JSON.parse(calls[1].options.body.get('payload_json'));
    assert.deepEqual(payload.allowed_mentions,{parse:[]});
    assert.equal(payload.embeds[0].description,args.text);
    assert.equal(payload.embeds[0].image.url,'attachment://feedback.jpg');
    assert.ok(payload.embeds[0].footer.text.includes('Responder'));
    assert.equal(calls[1].options.body.get('files[0]').type,'image/jpeg');
    assert.equal(db.prepare('select count(*) n from discord_queue').get().n,0);
    Object.assign(env,{DISCORD_BOT_TOKEN:bot.DISCORD_BOT_TOKEN,DISCORD_OWNER_ID:bot.DISCORD_OWNER_ID});
    const id=row.id;
    db.prepare('INSERT INTO discord_queue(id) VALUES (?)').run(id);
    assert.equal((await req('admin/discord',b,{id})).status,403);
    globalThis.fetch=async()=>Response.json({code:50007,message:'redacted'},{status:403});
    const fail=await (await req('admin/discord',env.ADMIN,{id})).json();
    assert.deepEqual(fail,{status:'failed',step:'channel',http:403,code:50007});
    assert.equal((await (await req('admin/discord',env.ADMIN,{id})).json()).status,'not_due');
    db.prepare('UPDATE discord_queue SET next_try=0 WHERE id=?').run(id);
    globalThis.fetch=async(url,options)=>url.endsWith('/users/@me/channels')?
      Response.json({type:1,id:'987654321098765432',recipients:[{id:bot.DISCORD_OWNER_ID}]}):sent('110000000000000002');
    assert.equal((await (await req('admin/discord',env.ADMIN,{id})).json()).status,'delivered');
    assert.equal((await (await req('admin/discord',env.ADMIN,{id})).json()).status,'not_due');
    const reply=(id,ref,text)=>({id,channel_id:channelId,type:19,author:{id:bot.DISCORD_OWNER_ID},
      content:text,message_reference:{message_id:ref,channel_id:channelId}});
    const msg=reply('120000000000000001','110000000000000002','Reply via DM');
    const unexpected=reply('120000000000000003','110000000000000001','wrong ticket');
    const updates=[msg,{...unexpected,author:{id:'000000000000000001'}},{...unexpected,type:0},
      {...unexpected,channel_id:'888888888888888888'},{...unexpected,message_reference:{...unexpected.message_reference,type:1}}];
    let reactions=0;
    globalThis.fetch=async(url,opts)=>{
      if(url.endsWith('/users/@me/channels'))return Response.json({type:1,id:channelId,recipients:[{id:bot.DISCORD_OWNER_ID}]});
      if(url.endsWith('/users/@me'))return Response.json({bot:true,id:botId});
      if(url.includes('/messages?'))return Response.json(updates);
      assert.ok(url.includes('/110000000000000002/reactions/%E2%9C%85/@me'));assert.equal(opts.method,'PUT');
      reactions++;return new Response(null,{status:204});
    };
    assert.equal((await req('admin/sync',b,{})).status,403);
    assert.deepEqual(await (await req('admin/sync',env.ADMIN,{})).json(),{synced:1,marked:1});
    assert.equal((await (await req('reply',a)).json()).reply,'Reply via DM');
    assert.equal((await (await req('reply',b)).json()).reply,'');
    assert.deepEqual(await (await req('admin/sync',env.ADMIN,{})).json(),{synced:0,marked:0});
    assert.equal(reactions,1);
    let seq=130000000000000000n, requests=0;
    const next=()=>String(++seq);
    const channel='https://cdn.discordapp.com/attachments/'+channelId+'/';
    const dmId='140000000000000001';
    let history=[],content,transient=false;
    globalThis.fetch=async(url,opts)=>{
      assert.equal(opts.redirect,'manual');
      if(url.startsWith(channel)){
        requests++;
        assert.equal(opts.headers,undefined);
        if(transient)return new Response(null,{status:503});
        return new Response(content.bytes,{headers:{'Content-Type':content.mime}});
      }
      assert.equal(opts.headers.Authorization,'Bot '+bot.DISCORD_BOT_TOKEN);
      if(url.includes('/messages?'))return Response.json(history);
      if(url.includes('/reactions/'))return new Response(null,{status:204});
      if(url.endsWith('/users/@me/channels'))return Response.json({type:1,id:channelId,recipients:[{id:bot.DISCORD_OWNER_ID}]});
      assert.equal(url.endsWith('/messages'),true);
      const file=opts.body.get('files[0]');
      assert.equal(file.type,content.mime);
      assert.equal(file.name,'feedback.'+content.ext);
      assert.deepEqual(new Uint8Array(await file.arrayBuffer()),content.bytes);
      const embed=JSON.parse(opts.body.get('payload_json')).embeds[0];
      assert.equal(embed.image?.url,content.ext==='mp4'?undefined:'attachment://'+file.name);
      return sent(dmId);
    };
    let previousVersion;
    for(const [index,image] of [gif,png,jpeg,mp4].entries()){
      content=decode(image);assert.ok(content);
      const token=String(index+1).repeat(64);
      const body=JSON.stringify({...ticket,text:'',image});
      const r=await service.fetch(new Request('https://example.invalid/tickets',{method:'POST',body,
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}}),env,{waitUntil:p=>pending=p});
      assert.equal(r.status,201);assert.equal((await pending).status,'delivered');
      const attachment={id:dmId,url:channel+dmId+'/test.'+content.ext+'?signed=abc',size:content.bytes.length,content_type:content.mime};
      const message={...reply(next(),'110000000000000002',index===0?'media reply':''),attachments:[attachment]};
      history=[message];
      if(index===0){
        transient=true;
        assert.equal((await (await req('admin/sync',env.ADMIN,{})).json()).synced,0);
        transient=false;
      }
      const result=await (await req('admin/sync',env.ADMIN,{})).json();
      assert.equal(result.synced,1);
      const item=await (await req('reply',a)).json();
      assert.equal(item.reply,message.content);
      assert.equal(item.media.mime,content.mime);
      assert.equal(item.media.bytes,content.bytes.length);
      assert.ok(!JSON.stringify(item).includes('signed='));
      const path='reply/media?v='+item.media.version;
      assert.equal((await req(path,b)).status,404);
      assert.equal((await req('admin/media?id='+id,b)).status,403);
      if(previousVersion)assert.equal((await req('reply/media?v='+previousVersion,a)).status,404);
      previousVersion=item.media.version;
      for(const response of [await req(path,a),await req('admin/media?id='+id,env.ADMIN)]){
        assert.equal(response.status,200);
        assert.equal(response.headers.get('cache-control'),'no-store');
        assert.equal(response.headers.get('content-type'),content.mime);
        assert.deepEqual(new Uint8Array(await response.arrayBuffer()),content.bytes);
      }
      const before=requests;
      history=[{...message,id:next(),author:{id:'000000000000000001'}},
        {...message,id:next(),attachments:[{...attachment,size:limit+1}]},
        {...message,id:next(),attachments:[{...attachment,url:'https://example.invalid/a'}]},
        {...message,id:next(),attachments:[{...attachment,url:attachment.url.replace(channelId,botId)}]},
        {...message,id:next(),attachments:[attachment,attachment]}];
      assert.equal((await (await req('admin/sync',env.ADMIN,{})).json()).synced,0);
      assert.equal(requests,before);
      assert.equal((await req(path,a)).status,200);
      db.prepare('DELETE FROM discord_links WHERE message=?').run(dmId);
    }
    assert.equal(db.prepare('SELECT count(*) n FROM reply_media').get().n,1);
    history=[reply(next(),'110000000000000002','updated')];
    assert.equal((await (await req('admin/sync',env.ADMIN,{})).json()).synced,1);
    assert.equal((await req('reply/media?v='+previousVersion,a)).status,404);
    db.prepare('INSERT INTO reply_media VALUES (?,?,?,?)').run(id,'old',content.mime,content.bytes);
    assert.equal((await req('admin',env.ADMIN,{id,reply:'text only'})).status,200);
    assert.equal((await req('reply/media?v=old',a)).status,404);
    db.prepare('INSERT INTO reply_media VALUES (?,?,?,?)').run(id,'old',content.mime,content.bytes);
    console.log('All four media types, DM upload, owner reply, CDN bounds, retry, isolation and replacement OK');
    delete env.DISCORD_BOT_TOKEN;
    delete env.DISCORD_OWNER_ID;
}finally{globalThis.fetch=originalFetch;}
db.exec('UPDATE tickets SET created=0');
await service.scheduled(null,env);
assert.equal(db.prepare('select count(*) n from tickets').get().n,0);
assert.equal(db.prepare('select count(*) n from reply_media').get().n,0);
console.log('Inbox, private receipt, reply, image, purge OK');

assert.equal((await req('admin/discord',a)).status,403);
assert.deepEqual(await (await req('admin/discord',env.ADMIN)).json(),{configured:false});
const saved=globalThis.fetch;
try{
  env.DISCORD_BOT_TOKEN='private-bot';env.DISCORD_OWNER_ID='123456789012345678';
  globalThis.fetch=async(url,options)=>{
    assert.equal(options.method??'GET','GET'); assert.equal(options.redirect,'manual');
    if(url.endsWith('/users/@me'))return Response.json({bot:true});
    if(url.includes('/guilds'))return Response.json([]);
    return Response.json({id:env.DISCORD_OWNER_ID,username:'not-exported'});
  };
  const status=await (await req('admin/discord',env.ADMIN)).json();
  assert.deepEqual(status,{configured:true,bot:{status:200,valid:true},guild:{status:200,valid:false},recipient:{status:200,valid:true}});
  globalThis.fetch=async()=>Response.json({code:123,message:'private'},{status:403});
  assert.deepEqual(await (await req('admin/discord',env.ADMIN)).json(),{configured:true,bot:{status:403,code:123}});
}finally{globalThis.fetch=saved;}
console.log('Admin-only Discord diagnostics OK');
