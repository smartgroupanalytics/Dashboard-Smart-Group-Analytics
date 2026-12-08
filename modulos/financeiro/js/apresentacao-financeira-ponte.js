"use strict";
(() => {
 const frame=document.getElementById("frameApresentacaoFinanceira");
 document.querySelector('[data-pagina="apresentacao-financeira"]')?.addEventListener("click",()=>{
   if(frame&&!frame.hasAttribute("src")) frame.src=frame.dataset.src;
 });
 const texto=id=>document.getElementById(id)?.textContent?.trim()||"";
 let freteWorkbook, chaveFrete;
 const bancosIds=["itau","banco-do-brasil","banco-do-brasil__cdb-di","sicoob-vale-sul","sicoob-vale-sul__investimento","sicoob-maxicredito","sicoob-maxicredito__investimento"];
 window.afFontesAtuais=()=>({
   titulos:lancamentosFinanceiros,
   fretes:typeof freteTodos==="undefined"?[]:freteTodos,
   statusFinanceiro:texto("statusAutoFinanceiro"),
   statusFrete:texto("statusAutoFretes"),
   estaPago:financeiroEstaPago,
   adiantamento:financeiroEhAdiantamentoCliente,
   valorRecebido:financeiroValorRecebidoCliente,
   valorPago:financeiroValorPagoFornecedor
 });
 let bancos;
 window.afLerBancos=async (recarregar=false)=>{
   if(!bancos||recarregar) bancos=Promise.all(bancosIds.map(async id=>{
     try {const lista=await obterSaldosBanco({id,nome:id});return [id,lista];}
     catch {return [id,null];}
   })).then(Object.fromEntries);
   return bancos;
 };
 window.afLerPagamentosFrete=async()=>{
   const status=texto("statusAutoFretes");
   if(!freteWorkbook||chaveFrete!==status){
    chaveFrete=status;
    freteWorkbook=(async()=>{
     const r=await buscarRecursoFinanceiro(AUTOMACAO_FINANCEIRO.fretes);
     const wb=XLSX.read(await r.arrayBuffer(),{type:"array",cellDates:true});
     const nome=wb.SheetNames.find(n=>normalizarCabFrete(n)==="base");
     if(!nome) return null;
     const rows=XLSX.utils.sheet_to_json(wb.Sheets[nome],{header:1,raw:true,defval:""});
     const h=rows.slice(0,30).findIndex(l=>normalizarCabFrete(l[13])==="data de pagamento 1"&&normalizarCabFrete(l[14])==="valor pago 1"&&normalizarCabFrete(l[15])==="valor em aberto"&&normalizarCabFrete(l[24])==="status");
     if(h<0) return null;
     return rows.slice(h+1).flatMap(l=>[ [13,14],[16,17],[18,19],[20,21],[22,23] ].flatMap(([d,v])=>{
       const data=dataFrete(l[d]), valor=numeroFrete(l[v]);
       return data&&valor>0?[{data,valor,empresa:String(l[2]||"").trim()}]:[];
     }));
    })().catch(()=>null);
   }
   return freteWorkbook;
 };
 if(frame&&typeof ResizeObserver==="function"){
   frame.addEventListener("load",()=>{try{
     const corpo=frame.contentDocument?.getElementById("apresentacao-financeira");
     if(!corpo) return;
     const redimensionar=()=>{frame.style.height=Math.max(650,Math.ceil(corpo.getBoundingClientRect().height)+12)+"px";};
     new ResizeObserver(redimensionar).observe(corpo);redimensionar();
   }catch{}});
 }
})();
