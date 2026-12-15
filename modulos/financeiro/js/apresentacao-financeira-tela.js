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
 const th=previsao.querySelectorAll("th"); th[0].textContent="Vencimento";th[1].textContent="Previsão em reais";
 previsao.querySelector("tbody").replaceChildren();
 const topo=[...document.querySelectorAll(".stat strong")];
 const sem=["Recebido na semana","Pago na semana"];
 const form=$("filtro-apfin");
 const hoje=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const setPadrao=()=>{$("af-inicio").value=hoje();$("af-fim").value=C.alter(hoje(),27);$("af-unidade").value="todas";$("af-situacao").value="todas";$("af-area").value="todas"};
 let fonte,rawBancos={}, resultado, aplicados, seq=0;
 function prevDatas(){return {inicio:$("af-inicio").value,fim:$("af-fim").value,unidade:$("af-unidade").value,situacao:$("af-situacao").value,area:$("af-area").value,hoje:hoje()}}
 function estadoBancos(r, f){
   const escopo=f.unidade==="todas"&&f.situacao==="todas";
   const ref=f.inicio<f.hoje?f.inicio:f.hoje;
   const regs=Object.entries(cfg).map(([n,id])=>[n,C.posicaoBanco(escopo?rawBancos[id]:null,ref)]);
   const disponiveis=regs.filter(([,x])=>x.atual);
   const faltam=regs.filter(([,x])=>!x.atual).map(([n])=>n);
   function diferenca(n,v,nota){
     const td=lista(mapaFin,n).cells[2];
     td.textContent=Number.isFinite(v)?(v>0?"+":"")+moeda(v):"—";
     td.title=nota;
   }
   for(const [n,x] of regs){
     linha(mapaFin,n,x.atual?Number(x.atual.valor):null,!escopo?"Saldo bancário consolidado não rateado por unidade ou situação.":x.atual?"Registro de "+data(x.atual.dataRegistro):"Sem saldo registrado na data de referência.");
     diferenca(n,x.diferenca,x.anterior?"Saldo de "+data(x.atual.dataRegistro)+" menos saldo de "+data(x.anterior.dataRegistro):"Sem dois saldos em datas distintas para comparar.");
   }
   const tot=disponiveis.length?C.somar(disponiveis,(x)=>x[1].atual.valor):null;
   const caixa=Number.isFinite(tot)&&Number.isFinite(r.receber)&&Number.isFinite(r.pagar)?C.somar([tot,r.receber,-r.pagar],x=>x):null;
   const parcial=disponiveis.length>0&&faltam.length>0;
   const nota=parcial?"Parcial · sem "+faltam.join(", "):"";
   const totalLinha="Total em bancos e investimentos", caixaLinha="Saldo de caixa projetado";
   linha(mapaFin,totalLinha,tot,"Posição bancária até "+data(ref)+(faltam.length?". Sem registro: "+faltam.join(", "):""));
   linha(mapaFin,caixaLinha,caixa,"Total em bancos e investimentos + a receber − a pagar."+(nota?" "+nota:""));
   for(const n of [totalLinha,caixaLinha]){
     const cel=lista(mapaFin,n).cells[1]; if(nota&&cel.textContent!=="—")cel.append(el("small"," • Parcial"));
   }
   const comparaveis=disponiveis.filter(([,x])=>Number.isFinite(x.diferenca));
   diferenca(totalLinha,comparaveis.length?C.somar(comparaveis,x=>x[1].diferenca):null,"Soma da diferença de "+comparaveis.length+" de "+regs.length+" posições bancárias com histórico comparável.");
   if(comparaveis.length&&comparaveis.length<regs.length)lista(mapaFin,totalLinha).cells[2].append(el("small"," • Parcial"));
   $("af-banco-cobertura").textContent=nota||"Inclui investimentos";
   $("af-caixa-cobertura").textContent=nota||"Bancos e investimentos + a receber − a pagar";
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
 function detalheGrupo(id,titulos,disponivel,{pagamentos=false,valor=t=>t.valorDocumento,rotulo=""}={}){
   const dataTitulo=t=>pagamentos?t.dataPagamento:t.vencimento;
   const painel=$(id), hist=painel.querySelector(".ext-body");
   painel.querySelector("summary strong").textContent=moeda(disponivel?C.somar(titulos,valor):null);
   painel.querySelector("summary small").textContent=disponivel?`${titulos.length} títulos${rotulo} · clique para detalhar`:"Base financeira não carregada";
   hist.replaceChildren();
   const grupos=new Map;
   for(const t of titulos){const chave=String(t.codigoPessoa||"").replace(/\.0+$/,"");if(!grupos.has(chave))grupos.set(chave,[]);grupos.get(chave).push(t)}
   for(const [chave,ts] of [...grupos].sort((a,b)=>C.somar(b[1],valor)-C.somar(a[1],valor))){
      const d=el("details"), sum=el("summary"); d.className="ext-company";
      const nome=el("span");nome.append(el("code",chave),document.createTextNode(" "+ts[0].razaoSocial));
      sum.append(nome,el("strong",moeda(C.somar(ts,valor))));
      const wrap=el("div");wrap.className="table-wrap";
      const tab=el("table"), header=el("thead"), hr=el("tr");
      for(const t of ["Unidade","Documento / parcela",pagamentos?"Data do pagamento":"Vencimento",pagamentos?"Valor pago":"Saldo do título"])hr.append(el("th",t));header.append(hr);
      const body=el("tbody");
      for(const t of ts.slice().sort((a,b)=>C.iso(dataTitulo(a)).localeCompare(C.iso(dataTitulo(b))))){
        const tr=el("tr");for(const x of [t.empresa,[t.documento,t.parcela].filter(Boolean).join(" / "),data(dataTitulo(t)),moeda(valor(t))])tr.append(el("td",x||"—"));body.append(tr);
      }
      tab.append(header,body);wrap.append(tab);d.append(sum,wrap);hist.append(d);
   }
   if(!grupos.size)hist.append(el("p",disponivel?"Nenhum título deste grupo na unidade selecionada.":"O relatório financeiro ainda não carregou."));
 }
 function detalhe(r,f){
   const disponivel=r.exteriorTotal!==null;
   const aberto=$("aberto-exterior");
   aberto.querySelector("summary strong").textContent=moeda(disponivel?r.exteriorAbertoTotal:null);
   aberto.querySelector("summary small").textContent=disponivel?`${r.exterior.length+r.exteriorAVencer.length+r.exteriorSemData.length} títulos em aberto · todas as datas`:"Base financeira não carregada";
   detalheGrupo("pago-exterior",r.exteriorPagos,disponivel,{pagamentos:true,valor:fonte.valorPago,rotulo:" de "+data(f.inicio)+" a "+data(f.fim)});
   detalheGrupo("atrasos-exterior",r.exterior,disponivel);
   detalheGrupo("a-vencer-exterior",r.exteriorAVencer,disponivel);
   detalheGrupo("sem-data-exterior",r.exteriorSemData,disponivel);
   const tb=previsao.querySelector("tbody");tb.replaceChildren();
   for(const p of r.previsoes){const tr=el("tr");tr.append(el("th",data(p.vencimento)||"—"),el("td",moeda(p.valorDocumento)));tb.append(tr)}
   if(!r.previsoes.length){const tr=el("tr"),td=el("td",disponivel?"Nenhuma previsão em aberto na unidade selecionada.":"O relatório financeiro ainda não carregou.");td.colSpan=2;tr.append(td);tb.append(tr)}
 }
 function renderizar(f){
   aplicados=f;const r=resultado=C.analisar(fonte,f);
   window.afFreteEscopo={unidade:f.unidade,de:f.inicio>r.semIni?f.inicio:r.semIni,ate:f.fim<r.semFim?f.fim:r.semFim};
   window.dispatchEvent(new CustomEvent("af-frete-escopo",{detail:window.afFreteEscopo}));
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
   $("af-fontes").textContent=`Financeiro: ${fonte.statusFinanceiro||"sem horário verificado"}. Fretes: ${fonte.statusFrete||"sem horário verificado"}. Diferença dos bancos compara os dois últimos registros em datas distintas de cada conta até a data de referência. Os campos manuais de Frete são separados por unidade. O pago na semana fica no recorte indicado. O total de caixa do Frete aguarda confirmação da fórmula. Prazo médio mostrado da emissão ao pagamento.`;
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
 function iniciarCotacao(){
   const campo=$("af-caixa-dolar"), botao=$("af-salvar-cotacao"), status=$("af-status-cotacao");
   const chave="smart-group.analytics.financeiro.exterior.cotacao.brl-usd.v1";
   const exibir=n=>new Intl.NumberFormat("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:6,useGrouping:false}).format(n);
   const lerValor=v=>{const t=v.trim();return /^\d{1,6}(?:[,.]\d{1,6})?$/.test(t)?Number(t.replace(",",".")):NaN};
   try{
     const salvo=lerValor(localStorage.getItem(chave)||"");
     if(Number.isFinite(salvo)&&salvo>0){campo.value=exibir(salvo);status.textContent="Cotação recuperada deste navegador.";}
   }catch{status.textContent="Este navegador não permitiu recuperar a cotação.";}
   campo.addEventListener("input",()=>{status.textContent="Alteração ainda não salva.";});
   botao.addEventListener("click",()=>{
     if(campo.readOnly)return;
     const n=lerValor(campo.value);
     if(!Number.isFinite(n)||n<=0){status.textContent="Informe uma cotação maior que zero, por exemplo 5,50.";campo.focus();return;}
     try{localStorage.setItem(chave,n.toFixed(6));campo.value=exibir(n);status.textContent="Cotação salva neste navegador.";}
     catch{status.textContent="Não foi possível salvar a cotação neste navegador.";}
   });
   campo.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();botao.click();}});
 }
 iniciarCotacao();
 form.addEventListener("submit",e=>{e.preventDefault();executar(prevDatas(),true)});
 form.addEventListener("reset",()=>queueMicrotask(()=>{setPadrao();executar(prevDatas())}));
 $("af-top-limite").addEventListener("change",ranking);
 $("abrir-exterior").addEventListener("click",()=>{$("aberto-exterior").open=true;$("atrasos-exterior").open=true;});
 $("print").addEventListener("click",()=>window.print());
 $("mode").addEventListener("click",()=>{const ativo=document.body.classList.toggle("preview");$("mode").setAttribute("aria-pressed",String(ativo));$("mode").textContent=ativo?"Sair do modo apresentação":"Modo apresentação";document.querySelectorAll(".manual input").forEach(e=>e.readOnly=ativo);$("af-salvar-cotacao").disabled=ativo});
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
