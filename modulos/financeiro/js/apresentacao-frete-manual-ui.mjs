import {CAMPOS,formatar,moeda,centavos,escopo,criarStore} from "./apresentacao-frete-manual-store.mjs?v=1";
const root=document.querySelector('article[data-af="frete"]');
const status=document.getElementById("af-frete-status"), contexto=document.getElementById("af-frete-contexto");
const modal=document.getElementById("af-frete-historico"), corpo=modal.querySelector("tbody");
const msgHist=modal.querySelector('[role="status"]'), mais=modal.querySelector('[data-mais]');
const el=(tag,t)=>Object.assign(document.createElement(tag),{textContent:t});
const estados={}, regs={}, alterados=new Set();
let acesso=null, uidAtual=null, chave=null, filtros=null, versao=0, carregado=false, ocupado=false, trilha=null, seqHist=0;
const dataBR=d=>d.split("-").reverse().join("/");
const botao=(nome,fn)=>{
  const b=el("button",nome);b.type="button";b.addEventListener("click",fn);return b;
};
function mensagem(e) {
  if (e?.code==="permission-denied") return "Acesso negado. Confira as permissões do Financeiro.";
  if (e?.code==="unavailable") return "Sem conexão com o armazenamento do Financeiro.";
  if (e?.code==="frete-conflito") return e.message;
  return "Não foi possível concluir a operação. Confira a sessão e tente novamente.";
}
function atualizarBotoes() {
 const preview=document.body.classList.contains("preview");
 for(const [id,e] of Object.entries(estados)){
   const off=!carregado||ocupado||!chave?.[id==="pago_semana"?"semana":"id"]||preview;
   e.input.disabled=off;
   e.salvar.disabled=off||!alterados.has(id);
   e.excluir.disabled=off||!Number.isSafeInteger(regs[id]?.valor);
   e.hist.disabled=off;
 }
}
for(const r of root.querySelectorAll("tr.manual")){
 const i=r.querySelector("input"), nome=i.getAttribute("aria-label");
 const id=Object.keys(CAMPOS).find(k=>CAMPOS[k]===nome);
 if(!id)continue;
 const wrap=el("div",""); wrap.className="af-frete-acoes";
 const salvar=botao("Salvar",()=>mutar(id,false)); salvar.setAttribute("aria-label","Salvar "+nome);
 const hist=botao("Histórico",()=>abrirHistorico(id)); hist.setAttribute("aria-label","Histórico de "+nome);
 const excluir=botao("Excluir",()=>mutar(id,true)); excluir.setAttribute("aria-label","Excluir "+nome);
 wrap.append(salvar,hist,excluir);r.cells[1].append(wrap);
 i.autocomplete="off";i.maxLength=24;i.addEventListener("input",()=>{alterados.add(id);atualizarBotoes();status.textContent="Valor editado, ainda não salvo.";});
 i.addEventListener("keydown",ev=>{if(ev.key==="Enter"){ev.preventDefault();salvar.click();}});
 estados[id]={input:i,salvar,hist,excluir,dif:r.cells[2]};
}
function preencher(id) {
 const e=estados[id], d=regs[id];
 if(!alterados.has(id))e.input.value=formatar(d?.valor);
 e.dif.textContent=Number.isSafeInteger(d?.valor)&&Number.isSafeInteger(d?.anterior) ?
   (d.valor>d.anterior?"+":"")+moeda(d.valor-d.anterior) : "—";
 e.dif.title="Valor atual menos o valor anterior.";
}
async function carregar({forcar=false}={}) {
 if(!acesso||!filtros)return;
 const f=filtros; let nova;
 try {nova=escopo(f.unidade,f.de,f.ate);} catch(e){chave=null;carregado=false;atualizarBotoes();status.textContent=e.message;return;}
 if(!forcar && chave?.id===nova.id && chave?.semana===nova.semana)return;
 const muda=chave?.id!==nova.id || chave?.semana!==nova.semana;
 if(muda){
   if(modal.open)modal.close();
   alterados.clear();
   Object.keys(regs).forEach(k=>delete regs[k]);
   Object.keys(estados).forEach(preencher);
 }
 chave=nova;
 contexto.textContent=(f.unidade==="todas"?"Consolidado":f.unidade)+" · saldos atuais. "+
   (nova.semana?"Pago na semana: "+dataBR(f.de)+" a "+dataBR(f.ate)+".":"Sem dias de pagamento neste recorte.");
 const run=++versao;
 carregado=false;atualizarBotoes();status.textContent="Carregando valores manuais…";
 try{
   const [s,p]=await Promise.all([acesso.listar(nova.id),nova.semana?acesso.listar(nova.semana):{}]);
   if(run!==versao)return;
   for(const id of Object.keys(estados)){regs[id]=id==="pago_semana"?p[id]:s[id];preencher(id);}
   carregado=true;status.textContent=alterados.size?"Há campos ainda não salvos.":"Valores manuais sincronizados no portal.";
 }catch(e){if(run===versao)status.textContent=mensagem(e);}
 finally{atualizarBotoes();}
}
async function mutar(id,excluir) {
 const s=chave?.[id==="pago_semana"?"semana":"id"],e=estados[id];
 if(!s||!carregado||ocupado||document.body.classList.contains("preview"))return;
 const atual=regs[id];
 const valor=excluir?null:centavos(e.input.value);
 if(!excluir&&valor===null){status.textContent="Informe um valor, por exemplo 1.250,50 ou 0,00. Para limpar, use Excluir.";e.input.focus();return;}
 if(excluir && (!Number.isSafeInteger(atual?.valor)||!window.confirm("Excluir "+CAMPOS[id]+" ("+moeda(atual.valor)+")? A exclusão fica no histórico.")))return;
 ocupado=true;atualizarBotoes();const run=versao;
 status.textContent=excluir?"Registrando exclusão…":"Salvando no portal…";
 try{
   const gravou=await acesso.gravar(s,id,valor,atual?.revisao??0);
   if(run===versao){
     alterados.delete(id);
     await carregar({forcar:true});
     if(carregado)status.textContent=(gravou?(excluir?"Valor excluído. A exclusão consta no histórico.":"Valor salvo no portal."):"O valor já estava salvo.")+(alterados.size?" Há outros campos ainda não salvos.":"");
     else if(gravou)status.textContent="Alteração gravada, mas não foi possível recarregar a tela.";
   }
 }catch(err){if(run===versao)status.textContent=mensagem(err);}
 finally{ocupado=false;atualizarBotoes();}
}
function abrirHistorico(id) {
 const scope=chave?.[id==="pago_semana"?"semana":"id"]; if(!scope)return;
 trilha={scope,id,proximo:null};
 modal.querySelector("h3").textContent="Histórico · "+CAMPOS[id];
 modal.querySelector("[data-contexto]").textContent=contexto.textContent;
 corpo.replaceChildren();modal.showModal();paginaHistorico();
}
async function paginaHistorico() {
 if(!trilha)return;
 const sel=trilha, seq=++seqHist;
 mais.hidden=true;msgHist.textContent="Carregando histórico…";
 try{
   const h=await acesso.historico(sel.scope,sel.id,sel.proximo);
   if(seq!==seqHist)return;
   const marco=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"});
   for(const d of h.itens){
      const row=el("tr","");
      const data=d.alteradoEm?.toDate?.();
      for(const texto of [data?marco.format(data):"—",{incluir:"Inclusão",alterar:"Alteração",excluir:"Exclusão"}[d.acao]||"—",moeda(d.anterior),moeda(d.valor),d.autorEmail||d.autorUid||"—"]) row.append(el("td",texto));
      corpo.append(row);
   }
   sel.proximo=h.proximo;mais.hidden=!sel.proximo;
   msgHist.textContent=corpo.children.length?"":"Nenhum lançamento para este campo.";
 }catch(e){if(seq===seqHist){msgHist.textContent=mensagem(e);mais.hidden=false;mais.textContent="Tentar novamente";}}
}
mais.addEventListener("click",()=>{mais.textContent="Ver anteriores";paginaHistorico();});
modal.addEventListener("close",()=>{trilha=null;seqHist++;});
window.addEventListener("af-frete-escopo",ev=>{filtros=ev.detail;carregar();});
document.getElementById("af-frete-recarregar").addEventListener("click",()=>carregar({forcar:true}));
document.getElementById("mode").addEventListener("click",atualizarBotoes);
atualizarBotoes();
try{
 const [{auth,db},F,A]=await Promise.all([
   import("../../../firebase-config.js"),
   import("https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js"),
   import("https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js")
 ]);
 await auth.authStateReady();
 A.onAuthStateChanged(auth,user=>{
   if(uidAtual!==user?.uid || !user){
     acesso=null;chave=null;versao++;carregado=false;alterados.clear();
     if(modal.open)modal.close();
     Object.keys(regs).forEach(k=>delete regs[k]);Object.keys(estados).forEach(preencher);
     atualizarBotoes();
   }
   uidAtual=user?.uid||null;
   if(!user){status.textContent="Entre no portal para acessar os valores manuais.";return;}
   acesso=criarStore(F,db,auth);
   filtros=window.afFreteEscopo||filtros;
   carregar({forcar:true});
 });
}catch{status.textContent="Não foi possível iniciar os valores manuais. Reabra o portal para tentar novamente.";}
