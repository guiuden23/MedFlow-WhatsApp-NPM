'use strict';
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');

const equal = (a,b) => typeof a === 'string' && typeof b === 'string' &&
  crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());
const validId = x => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(x);
const digits = x => typeof x === 'string' && /^[0-9]{5,30}$/.test(x);
const recipient = x => typeof x === 'string' && /^[1-9][0-9]{7,14}$/.test(x);

function loadConfig(file=path.resolve(__dirname,'../whatsapp.config.json')) {
  if(!fs.existsSync(file)) return {clinics:[]};
  const c=JSON.parse(fs.readFileSync(file,'utf8'));
  if(!/^v\d+\.\d+$/.test(c.apiVersion||'') || !Array.isArray(c.clinics)) throw Error('Configuração do WhatsApp inválida.');
  const ids=new Set(), phones=new Set(), keys=new Set();
  c.clinics=c.clinics.filter(x=>x.phoneNumberId||x.accessToken||x.testRecipient);
  for(const x of c.clinics){
    if(!validId(x.clinicId)||!digits(x.phoneNumberId)||typeof x.accessToken!=='string'||x.accessToken.length<16||
      typeof x.adminKey!=='string'||x.adminKey.length<24||!recipient(x.testRecipient)||
      ids.has(x.clinicId)||phones.has(x.phoneNumberId)||keys.has(x.adminKey)) throw Error('Revise a configuração, IDs, chave exclusiva e números de teste de cada clínica.');
    ids.add(x.clinicId); phones.add(x.phoneNumberId); keys.add(x.adminKey);
  }
  if(c.clinics.length && (typeof c.appSecret!=='string'||c.appSecret.length<16||typeof c.verifyToken!=='string'||c.verifyToken.length<24)) throw Error('Preencha App Secret e Verify Token.');
  return c;
}
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))}
async function raw(req,max=256*1024){let size=0,parts=[];for await(const b of req){size+=b.length;if(size>max)throw Error('Corpo muito grande.');parts.push(b)}return Buffer.concat(parts)}
function createWhatsApp(config, {fetchImpl=globalThis.fetch, now=()=>Date.now()}={}){
  const sessions=new Map(), events=new Map(), attempts=new Map(), sent=new Map();
  const clinics=config.clinics||[];
  const byId=new Map(clinics.map(c=>[c.clinicId,c]));
  const byPhone=new Map(clinics.map(c=>[c.phoneNumberId,c]));
  const cookieName='medflow_wa';
  const findSession=req=>{
    const token=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1);
    const s=sessions.get(token); if(!s||s.expires<now()){sessions.delete(token); return null}return {token,...s};
  };
  const addEvent=(c,e)=>{const a=events.get(c.clinicId)||[];a.unshift({time:new Date(now()).toISOString(),...e});events.set(c.clinicId,a.slice(0,30))};
  async function graph(c,sub='',body){
    const url='https://graph.facebook.com/'+config.apiVersion+'/'+c.phoneNumberId+sub;
    const r=await fetchImpl(url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+c.accessToken,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});
    const data=await r.json().catch(()=>({}));
    if(!r.ok||data.error){const code=Number(data.error?.code)||r.status;throw Error('Meta recusou a operação (código '+code+'). Confira as permissões, o token e o número de teste.')}
    return data;
  }
  const writeCookie=(res,t,maxAge)=>res.setHeader('Set-Cookie',cookieName+'='+t+'; Path=/api/whatsapp; HttpOnly; SameSite=Strict; Max-Age='+maxAge);
  return async(req,res,url)=>{
    const p=url.pathname;
    if(!p.startsWith('/api/whatsapp/'))return false;
    try{
      if(p==='/api/whatsapp/webhook'){
        if(req.method==='GET'){
          const q=url.searchParams;
          if(config.verifyToken&&q.get('hub.mode')==='subscribe'&&equal(q.get('hub.verify_token'),config.verifyToken)){
            res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'});res.end(q.get('hub.challenge')||'');return true
          }
          json(res,403,{error:'Verificação negada.'});return true
        }
        if(req.method==='POST'){
          const b=await raw(req);
          const expected=config.appSecret?'sha256='+crypto.createHmac('sha256',config.appSecret).update(b).digest('hex'):'';
          if(!expected||!equal(req.headers['x-hub-signature-256'],expected)){json(res,403,{error:'Assinatura inválida.'});return true}
          const data=JSON.parse(b);
          if(data.object==='whatsapp_business_account'){
            for(const entry of data.entry||[]) for(const change of entry.changes||[]){
              const value=change.value||{},c=byPhone.get(value.metadata?.phone_number_id);
              if(!c||change.field!=='messages')continue;
              // Somente eventos de entrega para IDs de envios de teste conhecidos. Nenhum texto, paciente ou telefone recebido é armazenado.
              for(const st of value.statuses||[]){
                if(sent.get(c.clinicId)?.id===st.id&&['sent','delivered','read','failed'].includes(st.status)&&!events.get(c.clinicId)?.some(e=>e.id===st.id&&e.status===st.status)){
                  addEvent(c,{type:'Entrega Meta',status:st.status,id:st.id});
                }
              }
            }
          }
          json(res,200,{ok:true});return true
        }
        json(res,405,{error:'Método não permitido.'});return true
      }
      // Esta interface é para execução local no servidor Node.js, nunca para o site estático.
      const expectedOrigin='http://'+req.headers.host;
      if(req.method==='POST' && (req.headers.origin!==expectedOrigin || !/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))){json(res,403,{error:'Origem ou formato inválido.'});return true}
      if(p==='/api/whatsapp/status'&&req.method==='GET'){
        const clinicId=url.searchParams.get('clinicId'),s=findSession(req);
        const ok=s?.clinicId===clinicId;
        json(res,200,{available:true,authenticated:!!ok,configured:ok&&byId.has(clinicId),events:ok?(events.get(clinicId)||[]).map(({type,status,time})=>({type,status,time})):[]});return true
      }
      if(req.method!=='POST'){json(res,405,{error:'Método não permitido.'});return true}
      const data=JSON.parse(await raw(req,8192));
      if(p==='/api/whatsapp/unlock'){
        const id=data.clinicId,key=data.key;
        const ip=req.socket.remoteAddress||'local';
        const a=attempts.get(ip)||{count:0,until:0};
        if(a.until<now()){a.count=0;a.until=now()+60000}if(++a.count>10){attempts.set(ip,a);json(res,429,{error:'Aguarde um minuto e tente novamente.'});return true}attempts.set(ip,a);
        const c=byId.get(id);
        if(!c||!equal(c.adminKey,key)){json(res,401,{error:'Chave incorreta ou clínica ainda não configurada no servidor.'});return true}
        for(const [token,s] of sessions)if(s.expires<now())sessions.delete(token);
        const previous=findSession(req);if(previous)sessions.delete(previous.token);
        const t=crypto.randomBytes(32).toString('hex');sessions.set(t,{clinicId:id,expires:now()+30*60*1000});
        writeCookie(res,t,1800);json(res,200,{ok:true});return true
      }
      const s=findSession(req);
      if(!s||s.clinicId!==data.clinicId||!byId.has(s.clinicId)){json(res,401,{error:'Desbloqueie a integração desta clínica.'});return true}
      const c=byId.get(s.clinicId);
      if(p==='/api/whatsapp/logout'){sessions.delete(s.token);writeCookie(res,'',0);json(res,200,{ok:true});return true}
      if(p==='/api/whatsapp/connect'){
        const result=await graph(c,'?fields=id,display_phone_number,verified_name');
        if(result.id!==c.phoneNumberId)throw Error('A Meta retornou um número diferente.');
        json(res,200,{ok:true,name:result.verified_name||'Conta verificada pela API',phone:result.display_phone_number||'Número configurado'});return true
      }
      if(p==='/api/whatsapp/test'){
        if(data.confirm!==true){json(res,400,{error:'Confirme o envio ao número de teste autorizado.'});return true}
        const prior=sent.get(c.clinicId);
        if(prior&&now()-prior.time<60000){json(res,429,{error:'Aguarde um minuto entre envios de teste.'});return true}
        sent.set(c.clinicId,{time:now(),id:''});
        const result=await graph(c,'/messages',{messaging_product:'whatsapp',to:c.testRecipient,type:'template',template:{name:'hello_world',language:{code:'en_US'}}});
        const id=result.messages?.[0]?.id;if(!id)throw Error('Meta não retornou ID de envio.');
        sent.set(c.clinicId,{time:now(),id});addEvent(c,{type:'Teste hello_world',status:'accepted',id});
        json(res,200,{ok:true,message:'Solicitação aceita pela Meta. A entrega depende do webhook.'});return true
      }
      json(res,404,{error:'Operação não encontrada.'});return true
    }catch(e){json(res,400,{error:/^Meta recusou|^A Meta retornou|^Meta não retornou/.test(e.message)?e.message:'Não foi possível concluir. Verifique a configuração e a conexão com a Meta.'});return true}
  }
}
module.exports={createWhatsApp,loadConfig};
