"use strict";
(function(root){
 const EXT=new Set(["162","154","1230","1085","20","909"]), PREV="9000045";
 const centenas=v=>Math.round((Number(v)||0)*100);
 function iso(d){
   if(typeof d==="string"&&/^\d{4}-\d\d-\d\d/.test(d)) return d.slice(0,10);
   if(!d||!Number.isFinite(Number(d))||typeof d.getFullYear!=="function") return "";
   return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
 }
 const faixa=(d,a,b)=>{const x=iso(d);return Boolean(x&&x>=a&&x<=b)};
 const dias=(a,b)=>Math.round((Date.parse(iso(b))-Date.parse(iso(a)))/86400000);
 const somar=(lista,f)=>lista.reduce((n,t)=>n+centenas(f(t)),0)/100;
 const codigo=t=>String(t.codigoPessoa||"").trim().replace(/\.0+$/,"");
 const alter=(d,delta)=>{const x=new Date(d+"T12:00:00");x.setDate(x.getDate()+delta);return iso(x)};
 function posicaoBanco(registros,ref){
   const validos=(Array.isArray(registros)?registros:[]).filter(r=>{const d=iso(r?.dataRegistro);return d&&d<=ref&&r.valor!=null&&String(r.valor).trim()!==""&&Number.isFinite(Number(r.valor))})
     .sort((a,b)=>String(b.dataRegistro).localeCompare(String(a.dataRegistro)));
   const atual=validos[0]||null;
   const anterior=atual?validos.find(r=>iso(r.dataRegistro)<iso(atual.dataRegistro))||null:null;
   return {atual,anterior,diferenca:anterior?(centenas(atual.valor)-centenas(anterior.valor))/100:null};
 }
 function analisar(fonte, filtros){
   const {inicio,fim,unidade="todas",situacao="todas",hoje=iso(new Date())}=filtros;
   if(!inicio||!fim||inicio>fim) throw Error("Selecione datas válidas.");
   const empresa=t=>unidade==="todas"||String(t.empresa||"").trim()===unidade;
   const dados=fonte.titulos.filter(empresa);
   const pago=fonte.estaPago;
   const valido=t=>t.tipoCadastro==="fornecedor"||(t.tipoCadastro==="cliente"&&!fonte.adiantamento(t));
   const normal=dados.filter(t=>valido(t)&&codigo(t)!==PREV);
   const emAberto=normal.filter(t=>!pago(t)&&faixa(t.vencimento,inicio,fim));
   const vencidos=emAberto.filter(t=>iso(t.vencimento)<hoje);
   const feitos=normal.filter(t=>pago(t)&&faixa(t.dataPagamento,inicio,fim));
   const previstos=situacao==="pago"?[]:situacao==="vencido"?vencidos:emAberto;
   const clientes=previstos.filter(t=>t.tipoCadastro==="cliente"), fornecedores=previstos.filter(t=>t.tipoCadastro==="fornecedor");
   const prospectivo=situacao!=="pago", realizado=situacao!=="vencido";
   const semIni=alter(inicio,-((new Date(inicio+"T12:00:00").getDay()+6)%7)), semFim=alter(semIni,6);
   const semPag=feitos.filter(t=>faixa(t.dataPagamento,semIni,semFim));
   // O Exterior é uma posição da carteira em aberto, não um fluxo do período.
   const carteiraExterior=normal.filter(t=>t.tipoCadastro==="fornecedor"&&EXT.has(codigo(t))&&!pago(t));
   const exteriorPagos=feitos.filter(t=>t.tipoCadastro==="fornecedor"&&EXT.has(codigo(t)));
   const exteriorPagoTotal=somar(exteriorPagos,fonte.valorPago);
   const exterior=carteiraExterior.filter(t=>{const d=iso(t.vencimento);return d&&d<hoje});
   const exteriorAVencer=carteiraExterior.filter(t=>iso(t.vencimento)>=hoje);
   const exteriorSemData=carteiraExterior.filter(t=>!iso(t.vencimento));
   const previsoes=dados.filter(t=>codigo(t)===PREV&&!pago(t));
   const agrupar=new Map; for(const t of clientes){
     const id=codigo(t)||t.razaoSocial;
     const g=agrupar.get(id)||{id,nome:t.razaoSocial||id,valor:0};
     g.valor+=centenas(t.valorDocumento);agrupar.set(id,g);
   }
   const ranking=[...agrupar.values()].map(g=>({...g,valor:g.valor/100})).sort((a,b)=>b.valor-a.valor);
   const fretes=fonte.fretes.filter(empresa), fp=Array.isArray(fonte.pagamentosFrete)?fonte.pagamentosFrete.filter(empresa):null;
   const fAbertos=fretes.filter(t=>t.valorAberto>0&&faixa(t.vencimento,inicio,fim));
   const fAtraso=fAbertos.filter(t=>/^(venc|em atraso|atrasado)/i.test(String(t.status).trim())&&iso(t.vencimento)<hoje);
   const media=(li)=>{const ds=li.map(t=>dias(t.dataMovimento,t.dataPagamento)).filter(n=>Number.isFinite(n)&&n>=0);return ds.length?ds.reduce((a,b)=>a+b,0)/ds.length:null};
   return {receber:prospectivo?somar(clientes,t=>t.valorDocumento):null,pagar:prospectivo?somar(fornecedores,t=>t.valorDocumento):null,
     inadimplencia:prospectivo?somar(vencidos.filter(t=>t.tipoCadastro==="cliente"),t=>t.valorDocumento):null,
     recebido:realizado?somar(semPag.filter(t=>t.tipoCadastro==="cliente"),fonte.valorRecebido):null,
     pago:realizado?somar(semPag.filter(t=>t.tipoCadastro==="fornecedor"),fonte.valorPago):null,
     ranking,exterior,exteriorAVencer,exteriorSemData,exteriorPagos,exteriorPagoTotal,
     exteriorAbertoTotal:somar(carteiraExterior,t=>t.valorDocumento),
     exteriorTotal:somar(exterior,t=>t.valorDocumento), previsoes,
     freteReceber:prospectivo&&fonte.fretes.length?somar(situacao==="vencido"?fAtraso:fAbertos,t=>t.valorAberto):null,
     freteAtraso:prospectivo&&fonte.fretes.length?somar(fAtraso,t=>t.valorAberto):null,
     freteRecebido:realizado&&fp?somar(fp.filter(t=>faixa(t.data,inicio,fim)&&faixa(t.data,semIni,semFim)),t=>t.valor):null,
     prazoRecebimento:realizado?media(feitos.filter(t=>t.tipoCadastro==="cliente")):null,
     prazoPagamento:realizado?media(feitos.filter(t=>t.tipoCadastro==="fornecedor")):null,semIni,semFim};
 }
 const api={analisar,iso,alter,EXT,PREV,somar,posicaoBanco}; if(typeof module==="object") module.exports=api; else root.afCalculo=api;
})(typeof window==="undefined"?null:window);
