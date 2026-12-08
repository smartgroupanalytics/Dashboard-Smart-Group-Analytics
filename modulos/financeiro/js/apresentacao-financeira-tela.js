"use strict";
(() => {
 const $=id=>document.getElementById(id), C=window.afCalculo;
 const br=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
 const pct=n=>new Intl.NumberFormat("pt-BR",{maximumFractionDigits:1}).format(n)+"%";
 const moeda=n=>Number.isFinite(n)?br.format(n):"—";
 const data=d=>C.iso(d).split("-").reverse().join("/");
 const el=(tag,txt)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;return n};
 const lista=(map,v)=>map.find(t=>t.querySelector("th")?.textContent.trim()===v);
 const linhas=area=>[...document.querySelectorAll('article[data-af="'+area+'"] tbody tr')];
 const mapaFin=linhas("financeiro"),mapaFrete=linhas("frete");
 function linha(mapa,n,v,desc=""){const r=lista(mapa,n);if(!r)return;const td=r.cells[1], a=td.querySelector("a");(a||td).textContent=moeda(v)+(a&&Number.isFinite(v)?" ↗":"");td.title=desc}
 const cores=["#439dff","#54e2b2","#ffd479","#bc98ff","#f597ac","#68d4ed","#f9aa67","#8ded91","#9baeff","#ffbdc5"];
 const cfg={"Itaú":"itau","Banco do Brasil":"banco-do-brasil","BB · CDB DI":"banco-do-brasil__cdb-di","Sicoob Vale Sul":"sicoob-vale-sul","Sicoob Vale Sul · investimento":"sicoob-vale-sul__investimento","Sicoob MaxiCrédito":"sicoob-maxicredito","Sicoob MaxiCrédito · investimento":"sicoob-maxicredito__investimento"};
 const previsao=$("af-resultado").querySelector(".forecast").nextElementSibling;
 const hist=$("atrasos-exterior").querySelector(".ext-body");
 hist.replaceChildren();
 const th=previsao.querySelectorAll("th"); th[0].textContent="Vencimento";th[1].textContent="Previsão em reais";
 previsao.querySelector("tbody").replaceChildren();
 const topo=[...document.querySelectorAll(".stat strong")];
 const sem=["Recebido na semana","Pago na semana"];
 const form=$("filtro-apfin");
 const hoje=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const setPadrao=()=>{$("af-inicio").value=hoje();$("af-fim").value=C.alter(hoje(),27);$("af-unidade").value="todas";$("af-situacao").value="todas";$("af-area").value="todas"};
 let fonte,rawBancos={}, resultado, aplicados, seq=0;
 function prevDatas(){return {inicio:$("af-inicio").value,fim:$("af-fim").value,unidade:$("af-unidade").value,situacao:$("af-situacao").value,area:$("af-area").value,hoje:hoje()}}
 function banco(lista,ref){
   const hist=(lista||[]).filter(r=>{const d=C.iso(r.dataRegistro||"");return d&&d<=ref&&r.valor!==""&&Number.isFinite(Number(r.valor))});
   return hist.sort((a,b)=>String(b.dataRegistro).localeCompare(String(a.dataRegistro)))[0]||null;
 }
 function estadoBancos(r, f){
   const escopo=f.unidade==="todas"&&f.situacao==="todas";
   const ref=f.inicio<f.hoje?f.inicio:f.hoje;
   const reg=Object.entries(cfg).map(([n,id])=>[n,escopo?banco(rawBancos[id],ref):null]);
   const faltam=reg.filter(x=>!x[1]).map(x=>x[0]);
   for(const [n,x] of reg)linha(mapaFin,n,x?Number(x.valor):null,!escopo?"Saldo bancário consolidado não rateado por unidade ou situação.":x?"Registro de "+data(x.dataRegistro):"Sem saldo registrado na data de referência.");
   const tot=faltam.length?null:C.somar(reg,x=>x[1].valor);
   const caixa=Number.isFinite(tot)&&Number.isFinite(r.receber)&&Number.isFinite(r.pagar)?C.somar([tot,r.receber,-r.pagar],x=>x):null;
   linha(mapaFin,"Total em bancos e investimentos",tot,"Usa a posição bancária até "+data(ref)+(faltam.length?". Sem posição válida para: "+faltam.join(", "):""));
   linha(mapaFin,"Saldo de caixa projetado",caixa,"Total em bancos e investimentos + a receber − a pagar.");
   topo.forEach((n,i)=>n.textContent=moeda([caixa,tot,r.receber,r.pagar][i]));
 }
 function ranking(){
   const n=Number($("af-top-limite").value), itens=resultado?.ranking.slice(0,n)||[], total=resultado?.receber,
     soma=C.somar(itens,t=>t.valor), parte=total>0?soma/total*100:null;
   const sel="Top "+n;
   $("af-top-rotulo").textContent=sel;$("af-top-direita").textContent="· "+sel;$("af-top-n").textContent=sel;
   $("af-total-pct").textContent=parte===null?"—":pct(parte);
   $("af-total-top").textContent=Number.isFinite(total)?moeda(soma):"—";
   $("af-top5").querySelectorAll("dd")[0].textContent=moeda(total);
   $("af-total-donut").style.background=parte===null?"#374f6a":`conic-gradient(#3d9cff 0% ${parte}%,#374f6a ${parte}% 100%)`;
   $("af-total-donut").setAttribute("aria-label",parte===null?"Sem dados":sel+": "+pct(parte)+" da carteira");
   let pos=0;
   const coresAtuais=itens.map((p,i)=>{const de=pos;pos+=soma>0?p.valor/soma*100:0;return `${cores[i%cores.length]} ${de}% ${i===itens.length-1?100:pos}%`;});
   $("af-top-donut").style.background=soma>0?`conic-gradient(${coresAtuais.join(",")})`:"#374f6a";
   $("af-top-leg").replaceChildren(...itens.map((p,i)=>{const li=el("li"), d=el("span",p.nome), v=el("b",moeda(p.valor)+" · "+(soma>0?pct(p.valor/soma*100):"—"));d.style.color=cores[i%cores.length];li.title=p.id+" · "+p.nome;li.append(d,v);return li}));
 }
 function detalhe(r,f){
   $("atrasos-exterior").querySelector("summary strong").textContent=moeda(r.exteriorTotal);
   $("atrasos-exterior").querySelector("summary small").textContent=r.exteriorTotal===null?"Não aplicável neste filtro":`${r.exterior.length} títulos vencidos de fornecedores · clique para detalhar`;
   hist.replaceChildren();
   const grupos=new Map;
   for(const t of r.exterior){const chave=String(t.codigoPessoa||"").replace(/\.0+$/,"");if(!grupos.has(chave))grupos.set(chave,[]);grupos.get(chave).push(t)}
   for(const [chave,ts] of [...grupos].sort((a,b)=>C.somar(b[1],x=>x.valorDocumento)-C.somar(a[1],x=>x.valorDocumento))){
      const d=el("details"), sum=el("summary"); d.className="ext-company";
      const nome=el("span");nome.append(el("code",chave),document.createTextNode(" "+ts[0].razaoSocial));
      sum.append(nome,el("strong",moeda(C.somar(ts,t=>t.valorDocumento))));
      const wrap=el("div");wrap.className="table-wrap";
      const tab=el("table"), header=el("thead"), hr=el("tr");
      for(const t of ["Unidade","Documento / parcela","Vencimento","Saldo do título"])hr.append(el("th",t));header.append(hr);
      const body=el("tbody");
      for(const t of ts.slice().sort((a,b)=>C.iso(a.vencimento).localeCompare(C.iso(b.vencimento)))){
        const tr=el("tr");for(const x of [t.empresa,[t.documento,t.parcela].filter(Boolean).join(" / "),data(t.vencimento),moeda(t.valorDocumento)])tr.append(el("td",x||"—"));body.append(tr);
      }
      tab.append(header,body);wrap.append(tab);d.append(sum,wrap);hist.append(d);
   }
   if(!grupos.size)hist.append(el("p",r.exteriorTotal===null?"Selecione um recorte de títulos em aberto.":"Sem títulos de fornecedores vencidos no recorte da base carregada."));
   const tb=previsao.querySelector("tbody");tb.replaceChildren();
   for(const p of r.previsoes){const tr=el("tr");tr.append(el("th",data(p.vencimento)),el("td",moeda(p.valorDocumento)));tb.append(tr)}
   if(!r.previsoes.length){const tr=el("tr"),td=el("td","Nenhum lançamento do cadastro de previsão neste recorte.");td.colSpan=2;tr.append(td);tb.append(tr)}
 }
 function renderizar(f){
   aplicados=f;const r=resultado=C.analisar(fonte,f);
   const rotulo="Fluxo de caixa de "+data(f.inicio)+" a "+data(f.fim);
   $("af-periodo").textContent=rotulo;document.querySelectorAll("[data-af-periodo]").forEach(n=>n.textContent=rotulo);
   for(const n of document.querySelectorAll("[data-af]"))n.hidden=f.area!=="todas"&&f.area!==n.dataset.af;
   $("af-grid").hidden=f.area==="exterior";$("af-grid").classList.toggle("af-uma",f.area!=="todas");
   // Preserve the distinction between a genuine zero and a missing source.
   const pendentes=[];
   if(!fonte.titulos.length) pendentes.push("Financeiro sem base carregada");
   if(!fonte.fretes.length) pendentes.push("Frete sem base carregada");
   if(!fonte.pagamentosFrete) pendentes.push("recebimento do Frete sem o extrato de parcelas");
   const F=fonte.titulos.length?r:{...r,receber:null,pagar:null,inadimplencia:null,exteriorTotal:null,recebido:null,pago:null};
   resultado=F;
   $("af-status").textContent=(pendentes.length?pendentes.join(" · ")+". ":"")+(f.unidade==="todas"?"Consolidado":f.unidade)+" · vencidos até antes de "+data(f.hoje)+" · realizado semanal de "+data(r.semIni)+" a "+data(r.semFim)+", limitado ao recorte.";
   $("af-fontes").textContent=`Financeiro: ${fonte.statusFinanceiro||"sem horário verificado"}. Fretes: ${fonte.statusFrete||"sem horário verificado"}. Diferença aguarda definição da posição de comparação. Campos manuais de Frete são locais e não persistem; Caixa físico e Pessoal são manuais. O total de caixa do Frete aguarda confirmação da fórmula. Prazo médio mostrado da emissão ao pagamento.`;
   for(const [n,v] of [["A receber · 4 semanas",F.receber],["A pagar · 4 semanas",F.pagar],["Inadimplência de clientes",F.inadimplencia],["Atrasos do exterior",F.exteriorTotal],[sem[0],F.recebido],[sem[1],F.pago]])linha(mapaFin,n,v);
   for(const [n,v] of [["A receber",r.freteReceber],["Inadimplência",r.freteAtraso],[sem[0],r.freteRecebido],["Total saldo de caixa",null]])linha(mapaFrete,n,v);
   const pr=[...document.querySelectorAll(".af-prazos>div:last-child strong")];
   pr.forEach((n,i)=>{const v=[r.prazoRecebimento,r.prazoPagamento][i];n.replaceChildren(document.createTextNode(v===null?"—":v.toLocaleString("pt-BR",{maximumFractionDigits:1})+" dias"),el("small",i?"Pagamento":"Recebimento"))});
   estadoBancos(F,f);ranking();detalhe(F,f);
 }
 async function executar(f,recarregar=false){
    const run=++seq;
    if(!f.inicio||!f.fim||f.inicio>f.fim){$("af-status").textContent="A data inicial precisa ser anterior ou igual à data final.";return}
    try{
     if(parent===window||typeof parent.afFontesAtuais!=="function")throw Error("Abra este card pela aba Apresentação Financeira do módulo.");
     fonte=parent.afFontesAtuais();fonte.pagamentosFrete=null;renderizar(f);
     const [b,p]=await Promise.all([parent.afLerBancos(recarregar),parent.afLerPagamentosFrete()]);
     if(run!==seq)return;
     rawBancos=b;fonte=parent.afFontesAtuais();fonte.pagamentosFrete=p;renderizar(f);
    }catch(e){$("af-status").textContent=e.message||"Não foi possível ler as bases."; }
 }
 form.addEventListener("submit",e=>{e.preventDefault();executar(prevDatas(),true)});
 form.addEventListener("reset",()=>queueMicrotask(()=>{setPadrao();executar(prevDatas())}));
 $("af-top-limite").addEventListener("change",ranking);
 $("abrir-exterior").addEventListener("click",()=>$("atrasos-exterior").open=true);
 $("print").addEventListener("click",()=>window.print());
 $("mode").addEventListener("click",()=>{const ativo=document.body.classList.toggle("preview");$("mode").setAttribute("aria-pressed",String(ativo));$("mode").textContent=ativo?"Sair do modo apresentação":"Modo apresentação";document.querySelectorAll(".manual input").forEach(e=>e.readOnly=ativo)});
 const sel=$("af-unidade");while(sel.options.length>1)sel.remove(1);
 setPadrao();
 function preencherUnidades(){
   let f;try{f=parent.afFontesAtuais()}catch{return}
   const atual=sel.value, ids=[...new Set([...f.titulos,...f.fretes].map(x=>String(x.empresa||"").trim()).filter(Boolean))].sort();
   for(const id of ids)if(![...sel.options].some(x=>x.value===id)){const o=el("option",id);o.value=id;sel.append(o)}
   sel.value=atual;
 }
 const atualizarAuto=()=>{preencherUnidades();executar(aplicados||prevDatas())};
 atualizarAuto();
 try{const ob=new MutationObserver(atualizarAuto);for(const id of ["statusAutoFinanceiro","statusAutoFretes","statusImportacao","textoStatusFrete"]){const n=parent.document.getElementById(id);if(n)ob.observe(n,{childList:true,subtree:true,characterData:true})}}catch{}
})();
