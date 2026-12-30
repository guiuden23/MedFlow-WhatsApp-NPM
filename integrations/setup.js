'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const filename=path.resolve(__dirname,'../whatsapp.config.json');
const id=process.argv[2]||'demo-clinic';
if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id)){console.error('ID de clínica inválido.');process.exit(1)}
const config=fs.existsSync(filename)?JSON.parse(fs.readFileSync(filename,'utf8')):{apiVersion:'v27.0',appSecret:'',verifyToken:crypto.randomBytes(32).toString('hex'),clinics:[]};
if(config.clinics.some(c=>c.clinicId===id)){console.error('A clínica já está configurada. Edite o arquivo privado sem sobrescrever as credenciais.');process.exit(1)}
config.clinics.push({clinicId:id,adminKey:crypto.randomBytes(32).toString('hex'),phoneNumberId:'',accessToken:'',testRecipient:''});
fs.writeFileSync(filename,JSON.stringify(config,null,2)+'\n',{mode:0o600});
console.log('Configuração privada criada/atualizada: whatsapp.config.json. Preencha App Secret, Phone Number ID, Access Token e número de teste autorizado. Não compartilhe o arquivo.');
