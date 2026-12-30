'use strict';
window.medflowWhatsApp=(()=>{
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const btn=(t,a,style='outline')=>'<button type="button" class="btn '+style+'" data-wa="'+a+'">'+esc(t)+'</button>';
  async function api(p,clinicId,data){
    const r=await fetch('/api/whatsapp/'+p+(data?'':'?clinicId='+encodeURIComponent(clinicId)),{credentials:'same-origin',cache:'no-store',...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clinicId,...data})}:{})});
    const j=await r.json().catch(()=>null);
    if(!j||(!r.ok&&!j.error))throw Error('API indisponível. Execute o projeto pelo npm start.');
    if(!r.ok)throw Error(j.error); return j
  }
  function mount(el,clinicId){
    let info=null,verified=null,busy=false,note='',state='loading',error=false;
    const render=()=>{
      if(!el.isConnected)return;
      const auth=info?.authenticated;
      el.innerHTML='<div class="wa-top"><div class="wa-icon" aria-hidden="true">WA</div><div><h2>Conexão WhatsApp Business</h2><p>API oficial Meta · ambiente de teste por clínica</p></div><span class="badge '+(verified?'green':'gray')+'">'+(verified?'Validado pela API':auth?'Desbloqueado':'Não conectado')+'</span></div>'+
        '<div class="wa-meta"><span>Identificador da clínica</span><code>'+esc(clinicId)+'</code></div>'+
        (state==='loading'?'<p>Consultando servidor...</p>':state==='unavailable'?'<p>O servidor Node.js precisa estar rodando. Na versão hospedada estática, a integração não está disponível.</p>':!auth?
        '<p>Configure o arquivo privado <code>whatsapp.config.json</code> no servidor e use a chave exclusiva desta clínica. O token da Meta não é solicitado aqui.</p><form data-wa-form class="wa-login"><label class="field">Chave da integração<input type="password" name="key" autocomplete="off" required minlength="24" placeholder="Chave exclusiva configurada no servidor"></label><button class="btn" type="submit">Desbloquear integração</button></form>':
        '<div class="wa-verify">'+(verified?'<p><strong>'+esc(verified.name)+'</strong> · '+esc(verified.phone)+'</p>':'<p>Valide o número configurado antes de testar a API.</p>')+
        '<div class="actions">'+btn('Validar conexão','connect','')+btn('Bloquear','logout')+btn('Atualizar eventos','refresh')+'</div></div>'+
        (verified?'<div class="wa-test"><h3>Teste oficial</h3><p>Envia somente o modelo hello_world ao número de teste previamente autorizado no servidor. Não envia mensagens da fila de pacientes. A operação pode gerar cobrança da Meta.</p><label class="wa-check"><input type="checkbox" id="wa-confirm"> Confirmo que o número de teste é meu ou autorizado e quero enviar.</label>'+btn('Enviar mensagem de teste','test','')+'</div>':'')+
        '<h3>Eventos do teste</h3>'+((info?.events||[]).length?'<ul class="wa-events">'+info.events.map(e=>'<li>'+esc(e.type)+' · '+esc(({accepted:'Aceito pela API',sent:'Enviado',delivered:'Entregue',read:'Lido',failed:'Falhou'})[e.status]||e.status)+' <small>'+esc(new Date(e.time).toLocaleString('pt-BR'))+'</small></li>').join('')+'</ul>':'<p>Nenhum evento nesta sessão do servidor.</p>'))+
        (note?'<p role="status" class="'+(error?'error':'wa-note')+'">'+esc(note)+'</p>':'')+
        '<p class="muted wa-footer">Configuração manual de teste. Cadastro automático Meta (Embedded Signup) e automações reais de pacientes exigem aprovação, autenticação e backend de produção.</p>';
      el.querySelectorAll('button').forEach(b=>b.disabled=busy);
    };
    async function refresh(){try{info=await api('status',clinicId);state='ready';if(!info.authenticated)verified=null}catch(e){state='unavailable';note=e.message;error=true}}
    const act=async(fn)=>{if(busy)return;busy=true;note='';error=false;el.querySelectorAll('button').forEach(b=>b.disabled=true);try{await fn()}catch(e){note=e.message;error=true}finally{busy=false;render()}};
    el.addEventListener('submit',e=>{
      if(!e.target.matches('[data-wa-form]'))return;e.preventDefault();
      const key=new FormData(e.target).get('key'); e.target.reset();
      act(async()=>{await api('unlock',clinicId,{key});await refresh();note='Integração desbloqueada neste navegador por 30 minutos.'});
    });
    el.addEventListener('click',e=>{
      const a=e.target.closest('[data-wa]')?.dataset.wa;if(!a)return;
      const confirmed=el.querySelector('#wa-confirm')?.checked===true;
      act(async()=>{
        if(a==='refresh')await refresh();
        if(a==='connect'){verified=null;verified=await api('connect',clinicId,{});note='Número validado pela Meta.'}
        if(a==='logout'){await api('logout',clinicId,{});verified=null;await refresh();note='Integração bloqueada.'}
        if(a==='test'){if(!confirmed)throw Error('Marque a autorização de teste.');const r=await api('test',clinicId,{confirm:true});await refresh();note=r.message}
      })
    });
    render();refresh().then(render)
  }
  return {mount,lock: id=>id&&api('logout',id,{}).catch(()=>{})}
})();
