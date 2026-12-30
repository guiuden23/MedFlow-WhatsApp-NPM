'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), http=require('node:http'), crypto=require('node:crypto');
const {createWhatsApp}=require('../integrations/whatsapp');
test('sessão por clínica, envio restrito, webhook assinado e status de entrega',async t=>{
  const config={apiVersion:'v27.0',appSecret:'secret_mock_only_123456',verifyToken:'verify_mock_only_123456789',clinics:[
    {clinicId:'demo-clinic',adminKey:'test_key_clinic_one_123456',phoneNumberId:'12345678',accessToken:'fake-test-token-one',testRecipient:'5511999999999'},
    {clinicId:'clinic-two',adminKey:'test_key_clinic_two_123456',phoneNumberId:'87654321',accessToken:'fake-test-token-two',testRecipient:'5521999999999'}
  ]};
  let calls=[];
  const handler=createWhatsApp(config,{fetchImpl:async(url,o)=>{
    calls.push({url,...o});return new Response(JSON.stringify(o.method==='POST'?{messages:[{id:'fake-message-id'}]}:{id:'12345678',verified_name:'Teste',display_phone_number:'Número teste'}),{status:200})
  }});
  const server=http.createServer((req,res)=>handler(req,res,new URL(req.url,'http://localhost')));
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.closeAllConnections();server.close()});
  const base='http://127.0.0.1:'+server.address().port,path='/api/whatsapp/';
  const post=(p,data,cookie='',origin=base)=>fetch(base+path+p,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,Cookie:cookie},body:JSON.stringify(data)});
  let resp=await post('unlock',{clinicId:'demo-clinic',key:'wrong'});
  assert.equal(resp.status,401);
  resp=await post('unlock',{clinicId:'demo-clinic',key:config.clinics[0].adminKey});
  assert.equal(resp.status,200);const cookie=resp.headers.get('set-cookie').split(';')[0];
  assert.match(resp.headers.get('set-cookie'),/HttpOnly/);
  const status=await fetch(base+path+'status?clinicId=demo-clinic',{headers:{Cookie:cookie}}).then(r=>r.json());assert.equal(status.authenticated,true);
  assert.equal((await post('connect',{clinicId:'clinic-two'},cookie)).status,401);
  assert.equal((await post('connect',{clinicId:'demo-clinic'},cookie,'http://other.test')).status,403);
  assert.equal((await post('connect',{clinicId:'demo-clinic'},cookie)).status,200);
  assert.equal((await post('test',{clinicId:'demo-clinic',confirm:false},cookie)).status,400);
  assert.equal((await post('test',{clinicId:'demo-clinic',confirm:true,to:'123',message:'ignored'},cookie)).status,200);
  const sent=JSON.parse(calls.at(-1).body);assert.equal(sent.to,config.clinics[0].testRecipient);assert.equal(sent.template.name,'hello_world');
  assert.equal((await post('test',{clinicId:'demo-clinic',confirm:true},cookie)).status,429);
  let verify=await fetch(base+path+'webhook?hub.mode=subscribe&hub.challenge=42&hub.verify_token='+config.verifyToken);assert.equal(await verify.text(),'42');
  const body=JSON.stringify({object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:'12345678'},statuses:[{id:'fake-message-id',status:'delivered'}],messages:[{text:{body:'ignored test text'}}]}}]}]});
  const signature='sha256='+crypto.createHmac('sha256',config.appSecret).update(body).digest('hex');
  const notify=sig=>fetch(base+path+'webhook',{method:'POST',headers:{'Content-Type':'application/json','X-Hub-Signature-256':sig},body});
  assert.equal((await notify('bad')).status,403);assert.equal((await notify(signature)).status,200);await notify(signature);
  const result=await fetch(base+path+'status?clinicId=demo-clinic',{headers:{Cookie:cookie}}).then(r=>r.json());
  assert.equal(result.events.filter(e=>e.status==='delivered').length,1);assert(!JSON.stringify(result).includes('ignored test text'));
  const other=await fetch(base+path+'status?clinicId=clinic-two',{headers:{Cookie:cookie}}).then(r=>r.json());assert.equal(other.authenticated,false);assert.deepEqual(other.events,[]);
  assert.equal((await post('logout',{clinicId:'demo-clinic'},cookie)).status,200);
  assert.equal((await post('connect',{clinicId:'demo-clinic'},cookie)).status,401);
});
