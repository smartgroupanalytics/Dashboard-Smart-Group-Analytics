import { protegerModulo } from "../../../module-guard.js?v=20261019-comex-pj";
import { auth, db } from "../../../firebase-config.js";
import {
  collection, doc, getDocs, deleteDoc, onSnapshot, runTransaction,
  serverTimestamp, writeBatch
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

await protegerModulo("comexPJ");

const COLLECTION = "comex_pj_desenvolvimentos";
const LOCAL_KEY = "smart_comex_pj_local_v1";
const SUPPLIER_STORAGE_KEY = "smart_comex_pj_fornecedores_v1";
const DEFAULT_SUPPLIERS = ["SINORICH", "SIMPLE", "BRIGHT", "LARGE", "WONDERFUL"];
const DAY = 86400000;

const FIELD_DEFS = [
  {key:"diasProcesso", excel:"DIAS  EM PROCESSO", label:"DIAS EM PROCESSO", owner:"GERAL", type:"number", readonly:true},
  {key:"dataRecebimentoMaterial", excel:"DATA RECEBIMENTO CARTELA/ MATERIAL DO CLIENTE", label:"DATE / DATA", owner:"COMERCIAL", type:"date"},
  {key:"encaminhamentoEngenharia", excel:"ENCAMINHAMENTO PARA ENGENHARIA", label:"ENCAMINHAMENTO PARA ENGENHARIA", owner:"COMERCIAL", type:"date"},
  {key:"vencimentoComercial", excel:"VENCIMENTO", label:"VENCIMENTO COMERCIAL", owner:"COMERCIAL", type:"date"},
  {key:"pj", excel:"PJ #", label:"PJ #", owner:"ENGENHARIA", type:"text", required:true},
  {key:"paisDestino", excel:"PAÍS DESTINO", label:"LOCAL", owner:"ENGENHARIA", type:"text"},
  {key:"dataCotacao", excel:"DATA COTAÇÃO", label:"DATA COTAÇÃO", owner:"COMEX", type:"date"},
  {key:"mesSolicitado", excel:"MÊS SOLICITADO", label:"MÊS SOLICITADO", owner:"ENGENHARIA", type:"text"},
  {key:"nomeMaterial", excel:"NOME DO MATERAIL DO PJ", label:"NAME / NOME", owner:"ENGENHARIA", type:"text", required:true},
  {key:"caracteristicaMaterial", excel:"CARACTERÍSTICAMATERIAL", label:"CARACTERÍSTICA / MATERIAL", owner:"ENGENHARIA", type:"text"},
  {key:"cor", excel:"COR", label:"COLOR / COR", owner:"ENGENHARIA", type:"text"},
  {key:"siglaCliente", excel:"SIGLA CLIENTE", label:"CLIENT / CLIENTE", owner:"ENGENHARIA", type:"text"},
  {key:"espessura", excel:"ESPESSURA", label:"THICKNESS / ESPESSURA", owner:"ENGENHARIA", type:"text"},
  {key:"largura", excel:"LARGURA", label:"WIDTH / LARGURA", owner:"ENGENHARIA", type:"text"},
  {key:"gramatura", excel:"GRAMATURA", label:"GRAMMAGE / GRAMATURA", owner:"ENGENHARIA", type:"text"},
  {key:"brilho", excel:"BRILHO", label:"SHINE / BRILHO", owner:"ENGENHARIA", type:"text"},
  {key:"gravacao", excel:"GRAVAÇÃO", label:"EMBOSS / GRAVAÇÃO", owner:"ENGENHARIA", type:"text"},
  {key:"tamboreado", excel:"TAMBLEADO", label:"TUMBLE / TAMBLEADO", owner:"ENGENHARIA", type:"text"},
  {key:"toque", excel:"TOQUE", label:"TOUCH / TOQUE", owner:"ENGENHARIA", type:"text"},
  {key:"observacoesFicha", excel:"OBSERVATIONS / OBSERVAÇÕES FICHA PJ", label:"OBSERVATIONS / OBSERVAÇÕES", owner:"COMERCIAL", type:"textarea"},
  {key:"encaminhamentoComex", excel:"ENCAMINHAMENTO COMEX", label:"ENCAMINHAMENTO COMEX", owner:"ENGENHARIA", type:"date"},
  {key:"vencimentoEngenharia", excel:"VENCIMENTO", label:"VENCIMENTO ENGENHARIA", owner:"ENGENHARIA", type:"date"},
  {key:"aguardarEnvio", excel:"AGUARDAR ENVIO", label:"AGUARDAR ENVIO", owner:"COMERCIAL", type:"select", options:["","SIM","NÃO"]},
  {key:"fedexAwbIda", excel:"FEDEX AWB", label:"FEDEX AWB", owner:"COMEX", type:"text"},
  {key:"dataEnvioDestino", excel:"DATA DE ENVIO PARA DESTINO", label:"DATA DE ENVIO PARA DESTINO", owner:"COMEX", type:"date"},
  {key:"dataRecebimentoDestino", excel:"DATA DE RECEBIMENTO NO DESTINO", label:"DATA DE RECEBIMENTO NO DESTINO", owner:"CHINA", type:"date"},
  {key:"fornecedor", excel:"FORNECEDOR", label:"FORNECEDOR(ES)", owner:"CHINA", type:"supplier"},
  {key:"somenteCotar", excel:"SOMENTE PARA COTAR", label:"SOMENTE PARA COTAR", owner:"CHINA", type:"select", options:["","SIM","NÃO"]},
  {key:"desenvolver", excel:"DESENVOLVER", label:"DESENVOLVER", owner:"CHINA", type:"select", options:["","SIM","NÃO"]},
  {key:"dataInicio", excel:"DATA INICIO", label:"DATA INICIO", owner:"CHINA", type:"date"},
  {key:"dataFim", excel:"DATA FIM", label:"DATA FIM", owner:"CHINA", type:"date"},
  {key:"fedexAwbVolta", excel:"FEDEX AWB", label:"FEDEX AWB", owner:"CHINA", type:"text"},
  {key:"dataEnvioBrasil", excel:"DATA ENVIO PARA O BRASIL", label:"DATA ENVIO PARA O BRASIL", owner:"CHINA", type:"date"},
  {key:"statusDestino", excel:"STATUS DESTINO", label:"STATUS DESTINO", owner:"CHINA", type:"text"},
  {key:"dataPrecoOrigem", excel:"DATA RECEBIMENTO DO PREÇO DA ORIGEM", label:"DATA RECEBIMENTO DO PREÇO DA ORIGEM", owner:"COMEX", type:"date"},
  {key:"dataRecebimentoBrasil", excel:"DATA RECEBIMENTO NO BRASIL", label:"DATA RECEBIMENTO NO BRASIL", owner:"COMEX", type:"date"},
  {key:"dataEncaminhamentoEngenhariaFinal", excel:"DATA ENCAMINHAMENTO PARA ENGENHARIA", label:"DATA ENCAMINHAMENTO PARA ENGENHARIA", owner:"COMEX", type:"date"},
  {key:"dataEntregueComercial", excel:"DATA ENTREGUE PARA COMERCIAL", label:"DATA ENTREGUE PARA COMERCIAL", owner:"ENGENHARIA", type:"date"},
  {key:"retornoComercial", excel:"RETORNO DO COMERCIAL", label:"RETORNO DO COMERCIAL (DECISÃO)", owner:"COMERCIAL", type:"select", options:["","APROVADO","REPROVADO"]},
  {key:"observacoesComercial", excel:"OBSERVAÇÕES", label:"MOTIVOS TÉCNICOS / OBSERVAÇÕES", owner:"COMERCIAL", type:"textarea"},
  {key:"refazerComercial", excel:"REFAZER", label:"REFAZER O DESENVOLVIMENTO?", owner:"COMERCIAL", type:"select", options:["","SIM","NÃO"]},
  {key:"statusFinal", excel:"STATUS FINAL DO PJ", label:"STATUS FINAL DO PJ", owner:"COMERCIAL", type:"select", options:["","APROVADO","ENCERRADO","REPROVADO"]}
];

const SECTIONS = [
  {id:"geral", title:"Controle geral", owner:"GERAL", note:"Cálculo automático", keys:["diasProcesso"]},
  {id:"fichaPJ", title:"1. Ficha PJ · Comercial + Engenharia", owner:"FICHA", note:"Cadastro inicial unificado conforme a ficha do PJ", keys:["pj","siglaCliente","dataRecebimentoMaterial","nomeMaterial","espessura","largura","gramatura","paisDestino","cor","brilho","gravacao","tamboreado","toque","observacoesFicha","encaminhamentoEngenharia","vencimentoComercial","mesSolicitado","caracteristicaMaterial","encaminhamentoComex","vencimentoEngenharia"]},
  {id:"controle", title:"2. Comercial · liberação de envio", owner:"COMERCIAL", note:"Confirmação comercial antes do encaminhamento ao COMEX", keys:["aguardarEnvio"]},
  {id:"comex1", title:"3. COMEX", owner:"COMEX", note:"Rastreio e data de envio", keys:["fedexAwbIda","dataEnvioDestino"]},
  {id:"china", title:"4. China / Fornecedor", owner:"CHINA", note:"Trânsito estimado 10 dias · desenvolvimento estimado 15 dias", keys:["dataRecebimentoDestino","fornecedor","somenteCotar","desenvolver","dataInicio","dataFim","fedexAwbVolta","dataEnvioBrasil","statusDestino"]},
  {id:"comex2", title:"5. COMEX", owner:"COMEX", note:"Retorno ao Brasil estimado em 10 dias", keys:["dataPrecoOrigem","dataRecebimentoBrasil","dataEncaminhamentoEngenhariaFinal"]},
  {id:"engenharia2", title:"6. Engenharia", owner:"ENGENHARIA", note:"Entrega do material ao Comercial", keys:["dataEntregueComercial"]},
  {id:"comercial2", title:"7. Comercial", owner:"COMERCIAL", note:"Retorno e encerramento do PJ", keys:["retornoComercial","observacoesComercial","refazerComercial","statusFinal"]}
];

const TIMELINE = [
  {id:"commercial", label:"Comercial", complete:r=>!!r.encaminhamentoEngenharia, start:r=>r.dataRecebimentoMaterial, due:r=>r.vencimentoComercial || addBusinessDaysString(r.dataRecebimentoMaterial,1)},
  {id:"engineering", label:"Engenharia", complete:r=>!!r.encaminhamentoComex, start:r=>r.encaminhamentoEngenharia, due:r=>r.vencimentoEngenharia || addBusinessDaysString(r.encaminhamentoEngenharia,2)},
  {id:"comex-out", label:"COMEX", complete:r=>!!r.dataEnvioDestino, start:r=>r.encaminhamentoComex, due:r=>addDaysString(r.encaminhamentoComex,10)},
  {id:"china-arrival", label:"China · Recebimento", complete:r=>!!r.dataRecebimentoDestino, start:r=>r.dataEnvioDestino, due:r=>addDaysString(r.dataEnvioDestino,10)},
  {id:"china-development", label:"China · Desenvolvimento", complete:r=>!!r.dataFim || !!r.dataEnvioBrasil, start:r=>r.dataInicio || r.dataRecebimentoDestino, due:r=>addDaysString(r.dataInicio || r.dataRecebimentoDestino,15)},
  {id:"return", label:"Retorno Brasil", complete:r=>!!r.dataRecebimentoBrasil, start:r=>r.dataEnvioBrasil, due:r=>addDaysString(r.dataEnvioBrasil,10)},
  {id:"comex-return", label:"COMEX", complete:r=>!!r.dataEncaminhamentoEngenhariaFinal, start:r=>r.dataRecebimentoBrasil, due:r=>null},
  {id:"engineering-final", label:"Engenharia", complete:r=>!!r.dataEntregueComercial, start:r=>r.dataEncaminhamentoEngenhariaFinal, due:r=>null},
  {id:"commercial-final", label:"Comercial", complete:r=>isCompleted(r), start:r=>r.dataEntregueComercial, due:r=>null}
];

const $ = s => document.querySelector(s);
const state = {records:[], filtered:[], selected:null, mode:"connecting", unsubscribe:null, editBaseline:null};

function splitSupplierNames(value){const values=Array.isArray(value)?value:[value];return [...new Set(values.flatMap(item=>String(item||"").split(/[;\r\n]+/).map(name=>name.trim()).filter(Boolean)))]}
function getSavedSuppliers(){try{const data=JSON.parse(localStorage.getItem(SUPPLIER_STORAGE_KEY)||"[]");return Array.isArray(data)?data.map(name=>String(name).trim()).filter(Boolean):[]}catch{return []}}
function getSupplierOptions(){
 const fromRecords=state.records.flatMap(record=>[...splitSupplierNames(record.fornecedor),...(record.refacoes||[]).flatMap(cycle=>splitSupplierNames(cycle.fornecedor))]);
 const all=[...DEFAULT_SUPPLIERS,...getSavedSuppliers(),...fromRecords],seen=new Set();
 return all.filter(name=>{const key=normalize(name);if(!key||seen.has(key))return false;seen.add(key);return true}).sort((a,b)=>{
  const ai=DEFAULT_SUPPLIERS.findIndex(name=>normalize(name)===normalize(a)),bi=DEFAULT_SUPPLIERS.findIndex(name=>normalize(name)===normalize(b));
  if(ai>=0||bi>=0)return ai<0?1:bi<0?-1:ai-bi;
  return a.localeCompare(b,"pt-BR");
 });
}
function rememberSupplier(name){
 const value=String(name||"").trim();if(!value)return;
 const saved=getSavedSuppliers();if(saved.some(item=>normalize(item)===normalize(value)))return;
 try{localStorage.setItem(SUPPLIER_STORAGE_KEY,JSON.stringify([...saved,value]))}catch(error){console.warn("Não foi possível salvar a lista local de fornecedores.",error)}
}

function normalize(v){return String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase()}
function escapeHtml(v){return String(v??"").replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]))}
function dateObj(s){if(!s)return null;const d=new Date(`${String(s).slice(0,10)}T12:00:00`);return isNaN(d)?null:d}
function today(){const d=new Date();d.setHours(12,0,0,0);return d}
function dateString(d){if(!d)return "";const x=new Date(d);if(isNaN(x))return "";return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}`}
function addDaysString(s,n){const d=dateObj(s);if(!d)return "";d.setDate(d.getDate()+n);return dateString(d)}
function addBusinessDaysString(s,n){const d=dateObj(s);if(!d)return "";let remaining=Math.max(0,Number(n)||0);while(remaining>0){d.setDate(d.getDate()+1);if(d.getDay()!==0&&d.getDay()!==6)remaining--}return dateString(d)}
function diffDays(a,b){const x=dateObj(a),y=dateObj(b);if(!x||!y)return 0;return Math.max(0,Math.floor((y-x)/DAY))}
function formatDate(s){const d=dateObj(s);return d?d.toLocaleDateString("pt-BR"):"—"}
function valueText(v){return v===null||v===undefined||v===""?"—":String(v)}
const COUNTRY_CODE_MAP={
  "china":"cn","china continental":"cn","italia":"it","italy":"it","vietna":"vn","vietnam":"vn",
  "india":"in","turquia":"tr","turkey":"tr","brasil":"br","brazil":"br","paraguai":"py","paraguay":"py",
  "uruguai":"uy","uruguay":"uy","chile":"cl","argentina":"ar","peru":"pe","colombia":"co","equador":"ec","ecuador":"ec",
  "bolivia":"bo","venezuela":"ve","mexico":"mx","estados unidos":"us","eua":"us","usa":"us","canada":"ca",
  "portugal":"pt","espanha":"es","spain":"es","franca":"fr","france":"fr","alemanha":"de","germany":"de",
  "reino unido":"gb","inglaterra":"gb","uk":"gb","holanda":"nl","paises baixos":"nl","belgica":"be","suica":"ch",
  "polonia":"pl","suecia":"se","dinamarca":"dk","noruega":"no","finlandia":"fi","grecia":"gr","romenia":"ro","russia":"ru",
  "japao":"jp","coreia do sul":"kr","coreia":"kr","taiwan":"tw","indonesia":"id","paquistao":"pk","bangladesh":"bd",
  "malasia":"my","singapura":"sg","tailandia":"th","filipinas":"ph","emirados arabes unidos":"ae","emirados arabes":"ae",
  "arabia saudita":"sa","israel":"il","egito":"eg","africa do sul":"za","australia":"au","nova zelandia":"nz"
};
function countryCode(country){return COUNTRY_CODE_MAP[normalize(country)]||""}
const COUNTRY_FLAG_SVG={
  py:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="6.67" fill="#d52b1e"/><rect y="6.67" width="30" height="6.66" fill="#fff"/><rect y="13.33" width="30" height="6.67" fill="#0038a8"/><circle cx="15" cy="10" r="2.1" fill="#f4c542" stroke="#2f6b3b" stroke-width=".8"/></svg>',
  cn:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="20" fill="#de2910"/><text x="4" y="8" font-size="7" fill="#ffde00">★</text></svg>',
  it:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="10" height="20" fill="#009246"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#ce2b37"/></svg>',
  vn:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="20" fill="#da251d"/><text x="10" y="14" font-size="11" fill="#ff0">★</text></svg>',
  in:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="6.67" fill="#ff9933"/><rect y="6.67" width="30" height="6.66" fill="#fff"/><rect y="13.33" width="30" height="6.67" fill="#138808"/><circle cx="15" cy="10" r="2.2" fill="none" stroke="#000080" stroke-width=".8"/></svg>',
  tr:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="20" fill="#e30a17"/><circle cx="12" cy="10" r="5" fill="#fff"/><circle cx="14" cy="10" r="4" fill="#e30a17"/><text x="17" y="13" font-size="6" fill="#fff">★</text></svg>',
  br:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="20" fill="#009b3a"/><path d="M15 2.5 27 10 15 17.5 3 10Z" fill="#ffdf00"/><circle cx="15" cy="10" r="4.2" fill="#002776"/></svg>',
  ar:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="6.67" fill="#74acdf"/><rect y="6.67" width="30" height="6.66" fill="#fff"/><rect y="13.33" width="30" height="6.67" fill="#74acdf"/><circle cx="15" cy="10" r="1.6" fill="#f6b40e"/></svg>',
  uy:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="20" fill="#fff"/><path d="M0 4h30v2H0zm0 4h30v2H0zm0 4h30v2H0zm0 4h30v2H0z" fill="#0038a8"/><rect width="11" height="11" fill="#fff"/><circle cx="5.5" cy="5.5" r="2.1" fill="#f6b40e"/></svg>',
  cl:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="10" fill="#fff"/><rect y="10" width="30" height="10" fill="#d52b1e"/><rect width="10" height="10" fill="#0039a6"/><text x="2" y="8" font-size="7" fill="#fff">★</text></svg>',
  mx:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="10" height="20" fill="#006847"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#ce1126"/><circle cx="15" cy="10" r="1.5" fill="#8a6d3b"/></svg>',
  us:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="20" fill="#fff"/><path d="M0 0h30v2H0zm0 4h30v2H0zm0 8h30v2H0zm0 4h30v2H0z" fill="#b22234"/><rect width="13" height="10" fill="#3c3b6e"/></svg>',
  gb:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="20" fill="#012169"/><path d="M0 0 30 20M30 0 0 20" stroke="#fff" stroke-width="4"/><path d="M15 0v20M0 10h30" stroke="#fff" stroke-width="6"/><path d="M15 0v20M0 10h30" stroke="#c8102e" stroke-width="3"/></svg>',
  de:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="6.67" fill="#000"/><rect y="6.67" width="30" height="6.66" fill="#dd0000"/><rect y="13.33" width="30" height="6.67" fill="#ffce00"/></svg>',
  fr:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="10" height="20" fill="#0055a4"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#ef4135"/></svg>',
  es:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="20" fill="#aa151b"/><rect y="5" width="30" height="10" fill="#f1bf00"/></svg>',
  pt:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="12" height="20" fill="#046a38"/><rect x="12" width="18" height="20" fill="#da291c"/><circle cx="12" cy="10" r="2" fill="#ffcc00"/></svg>',
  jp:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="5" fill="#bc002d"/></svg>',
  kr:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="4" fill="#cd2e3a"/><path d="M11 10a4 4 0 0 0 8 0" fill="#0047a0"/></svg>'
};
function countryFlagHtml(country){const code=countryCode(country);const svg=COUNTRY_FLAG_SVG[code];if(svg){const src=`data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;return `<img class="country-flag-img" src="${src}" alt="Bandeira ${escapeHtml(country)}">`}if(code)return `<span class="country-code-flag">${escapeHtml(code.toUpperCase())}</span>`;return '<span class="country-flag-fallback"><i class="fa-regular fa-flag"></i></span>'}
function countryLabel(country){return valueText(country)}
function countryVisualHtml(country){const txt=valueText(country);if(txt==="—")return txt;return `<span class="country-visual">${countryFlagHtml(country)}<span>${escapeHtml(txt)}</span></span>`}
function updateCountryPreview(){const input=$("[name=paisDestino]");const preview=$("#countryPreview");const value=input?.value?.trim()||"";if(preview){preview.innerHTML=value?countryVisualHtml(value):'<span class="country-preview-placeholder">Bandeira automática</span>';preview.classList.toggle("active",!!value)}document.querySelectorAll(".country-quick-btn").forEach(btn=>btn.classList.toggle("active",normalize(btn.dataset.value)===normalize(value)))}
function displayFieldValue(field, raw){return field?.type==="date"?formatDate(raw):valueText(raw)}
// A refação reinicia na CHINA/FORNECEDOR, mantendo intacto o ciclo original.
const REFACAO_SECTIONS = SECTIONS.filter(section=>["china","comex2","engenharia2","comercial2"].includes(section.id)).map(section=>section.id==="china"
  ? {...section, keys:["fornecedor",...section.keys.filter(k=>k!=="fornecedor")]}
  : section);
const REFACAO_KEYS = REFACAO_SECTIONS.flatMap(s=>s.keys);
const EXCEL_LAYOUT = [
  "diasProcesso","dataRecebimentoMaterial","encaminhamentoEngenharia","vencimentoComercial",
  "pj","paisDestino","dataCotacao","mesSolicitado","nomeMaterial","caracteristicaMaterial","cor","siglaCliente","encaminhamentoComex",null,"vencimentoEngenharia","aguardarEnvio",
  "fedexAwbIda","dataEnvioDestino","dataRecebimentoDestino","fornecedor","somenteCotar","desenvolver","dataInicio","dataFim","fedexAwbVolta","dataEnvioBrasil","statusDestino","dataPrecoOrigem","dataRecebimentoBrasil","dataEncaminhamentoEngenhariaFinal","dataEntregueComercial","retornoComercial","observacoesComercial","statusFinal","refazerComercial",
  "espessura","largura","gramatura","brilho","gravacao","tamboreado","toque","observacoesFicha"
];
function upper(v){return normalize(v).toUpperCase()}
function validEnd(v){return ["APROVADO","ENCERRADO","REPROVADO"].includes(upper(v))}
function shouldRefazer(obj){return (upper(obj.retornoComercial)==="REPROVADO" || upper(obj.statusFinal)==="REPROVADO") && upper(obj.refazerComercial)!=="NAO"}
function activeCycle(r){return Array.isArray(r.refacoes)&&r.refacoes.length?r.refacoes[r.refacoes.length-1]:null}
function currentSupplier(r){const cycle=activeCycle(r);return cycle?cycle.fornecedor||"—":r.fornecedor||"—"}
function cycleEnd(c){return validEnd(c?.statusFinal) && !shouldRefazer(c)}
function isCompleted(r){const c=activeCycle(r);if(c)return cycleEnd(c);if(shouldRefazer(r))return false;const s=normalize(r.statusFinal);return !!s && !["andamento","em andamento","aguardando","pendente"].includes(s)}
function buildCycleTimeline(c){
 const start=c?.abertoEm||dateString(today());
 return [
 {id:"ref-china-fornecedor",label:"China · Fornecedor",sector:"CHINA",complete:!!String(c.fornecedor||"").trim(),start,due:"",date:""},
 {id:"ref-china-arrival",label:"China · Recebimento",sector:"CHINA",complete:!!c.dataRecebimentoDestino,start,due:addDaysString(start,10),date:c.dataRecebimentoDestino},
 {id:"ref-china-development",label:"China · Desenvolvimento",sector:"CHINA",complete:!!c.dataFim||!!c.dataEnvioBrasil,start:c.dataInicio||c.dataRecebimentoDestino||start,due:addDaysString(c.dataInicio||c.dataRecebimentoDestino,15),date:c.dataFim||c.dataEnvioBrasil},
 {id:"ref-comex-return",label:"COMEX · Retorno",sector:"COMEX",complete:!!c.dataRecebimentoBrasil,start:c.dataEnvioBrasil,due:addDaysString(c.dataEnvioBrasil,10),date:c.dataRecebimentoBrasil},
 {id:"ref-comex-eng",label:"COMEX → Engenharia",sector:"COMEX",complete:!!c.dataEncaminhamentoEngenhariaFinal,start:c.dataRecebimentoBrasil,due:"",date:c.dataEncaminhamentoEngenhariaFinal},
 {id:"ref-engineering",label:"Engenharia",sector:"ENGENHARIA",complete:!!c.dataEntregueComercial,start:c.dataEncaminhamentoEngenhariaFinal,due:"",date:c.dataEntregueComercial},
 {id:"ref-commercial",label:"Comercial",sector:"COMERCIAL",complete:cycleEnd(c),start:c.dataEntregueComercial,due:"",date:c.dataEntregueComercial}
 ];
}
function currentStage(r){
 const cycle=activeCycle(r);
 if(cycle&&!cycleEnd(cycle)){
  const stages=buildCycleTimeline(cycle);const index=Math.max(0,stages.findIndex(x=>!x.complete));const stage=stages[index];
  return {index,label:`Refação ${r.refacoes.length} · ${stage.label}`,sector:stage.sector,cycle:true,stages,stage:{start:()=>stage.start,due:()=>stage.due}};
 }
 if(isCompleted(r))return {index:TIMELINE.length-1,label:"Concluído",sector:"COMERCIAL",stage:TIMELINE.at(-1)};
 for(let i=0;i<TIMELINE.length;i++){
  if(!TIMELINE[i].complete(r)){
   const label=TIMELINE[i].label;
   const sector=label.startsWith("China")?"CHINA":label.includes("Retorno Brasil")?"COMEX":label.toUpperCase().includes("ENGENHARIA")?"ENGENHARIA":label.toUpperCase().includes("COMEX")?"COMEX":"COMERCIAL";
   return {index:i,label,sector,stage:TIMELINE[i]};
  }
 }
 return {index:TIMELINE.length-1,label:"Comercial",sector:"COMERCIAL",stage:TIMELINE.at(-1)};
}
const campoData = {
 dataRecebimentoMaterial:"Date / Data da Ficha PJ (recebimento do material)",
 encaminhamentoEngenharia:"Encaminhamento para Engenharia", encaminhamentoComex:"Encaminhamento para COMEX",
 dataEnvioDestino:"Data de envio para destino", dataRecebimentoDestino:"Data de recebimento no destino",
 dataInicio:"Data de início no fornecedor", dataFim:"Data de fim no fornecedor", dataEnvioBrasil:"Data de envio para o Brasil",
 dataRecebimentoBrasil:"Data de recebimento no Brasil", dataEncaminhamentoEngenhariaFinal:"Data de encaminhamento à Engenharia no retorno",
 dataEntregueComercial:"Data de entrega ao Comercial", abertoEm:"Data de abertura da refação"
};
const origemEtapa = {
 commercial:["dataRecebimentoMaterial","encaminhamentoEngenharia"], engineering:["encaminhamentoEngenharia","encaminhamentoComex"],
 "comex-out":["encaminhamentoComex","dataEnvioDestino"], "china-arrival":["dataEnvioDestino","dataRecebimentoDestino"],
 "china-development":[["dataInicio","dataRecebimentoDestino"],["dataFim","dataEnvioBrasil"]],
 return:["dataEnvioBrasil","dataRecebimentoBrasil"], "comex-return":["dataRecebimentoBrasil","dataEncaminhamentoEngenhariaFinal"],
 "engineering-final":["dataEncaminhamentoEngenhariaFinal","dataEntregueComercial"], "commercial-final":["dataEntregueComercial","dataEntregueComercial"],
 "ref-china-fornecedor":["abertoEm",null], "ref-china-arrival":["abertoEm","dataRecebimentoDestino"],
 "ref-china-development":[["dataInicio","dataRecebimentoDestino","abertoEm"],["dataFim","dataEnvioBrasil"]],
 "ref-comex-return":["dataEnvioBrasil","dataRecebimentoBrasil"], "ref-comex-eng":["dataRecebimentoBrasil","dataEncaminhamentoEngenhariaFinal"],
 "ref-engineering":["dataEncaminhamentoEngenhariaFinal","dataEntregueComercial"], "ref-commercial":["dataEntregueComercial","dataEntregueComercial"]
};
function dateSource(record, fields){
 const keys=Array.isArray(fields)?fields:fields?[fields]:[];
 return campoData[keys.find(k=>record?.[k])||keys[0]]||"Data não informada";
}
function timingAttrs(label){return `title="${escapeHtml(label)}"`}
function stageSource(record,current){
 const stage=current.cycle?current.stages[current.index]:current.stage;
 return dateSource(current.cycle?activeCycle(record):record,origemEtapa[stage.id]?.[0]);
}
function processPeriod(r){
 const cycle=activeCycle(r),endRecord=cycle||r;
 const endKey=isCompleted(r)?["dataEntregueComercial","dataRecebimentoBrasil"].find(key=>endRecord[key]):null;
 return {start:r.dataRecebimentoMaterial,end:endKey?endRecord[endKey]:dateString(today()),endLabel:endKey?campoData[endKey]+(cycle?" (refação final)":""):"hoje"};
}
function totalDays(r){const p=processPeriod(r);return diffDays(p.start,p.end)}
function stageDays(r){const c=currentStage(r);const start=c.stage.start(r);return start?diffDays(start,dateString(today())):0}
function timingTooltips(r,c,d){
 const p=processPeriod(r),start=c.stage.start(r);
 let due="A etapa não tem prazo definido.";
 if(d.due){
  const id=c.cycle?c.stages[c.index].id:c.stage.id;
  const explicit=id==="commercial"?r.vencimentoComercial:id==="engineering"?r.vencimentoEngenharia:"";
  const base=id==="ref-china-development"?dateSource(activeCycle(r),["dataInicio","dataRecebimentoDestino"]):stageSource(r,c);
  const days=({commercial:"1 dia útil",engineering:"2 dias úteis","comex-out":"10 dias corridos","china-arrival":"10 dias corridos","china-development":"15 dias corridos",return:"10 dias corridos","ref-china-arrival":"10 dias corridos","ref-china-development":"15 dias corridos","ref-comex-return":"10 dias corridos"})[id];
  due=explicit?(id==="commercial"?"Campo Vencimento Comercial":"Campo Vencimento Engenharia")+" (valor salvo; pode ter sido preenchido automaticamente).":
  days?`Previsão: ${base} + ${days}.${id==="commercial"||id==="engineering"?" Dias úteis excluem sábados e domingos.":""}`:"Previsão calculada para a etapa atual.";
 }else if(d.css==="done")due="PJ concluído: não há prazo ativo.";
 return {stage:start?`Dias corridos de ${stageSource(r,c)} (${formatDate(start)}) até hoje.`:"Sem data de início da etapa: o contador mostra 0.",
 process:p.start?`Dias corridos do recebimento do material (${formatDate(p.start)}) até ${p.endLabel} (${formatDate(p.end)}).`:"Sem data de recebimento do material: o contador mostra 0.",due};
}
function deadlineStatus(r){
 if(isCompleted(r))return {label:"Concluído",css:"done",due:"",days:0};
 const c=currentStage(r);const due=c.stage.due(r);
 if(!due)return {label:"Sem prazo definido",css:"unplanned",due:"",days:0};
 const delta=Math.ceil((dateObj(due)-today())/DAY);
 if(delta<0)return {label:"Atrasado",css:"late",due,days:Math.abs(delta)};
 if(delta<=2)return {label:"Em risco",css:"risk",due,days:delta};
 return {label:"No prazo",css:"ontime",due,days:delta};
}
function availableReworkColors(record){
 const prior=activeCycle(record);
 const raw=Array.isArray(prior?.coresRefacao)&&prior.coresRefacao.length?prior.coresRefacao:parseColorList(record.cor);
 return [...new Map(raw.map(x=>[normalize(x),String(x).trim()]).filter(([k])=>k)).values()];
}
function selectReworkColors(record,requested){
 const allowed=new Set((requested||[]).map(normalize));
 const selected=availableReworkColors(record).filter(x=>allowed.has(normalize(x)));
 if(!selected.length||selected.length!==allowed.size)throw new Error("Selecione as cores que serão refeitas. Confira se elas constam no ciclo atual.");
 return selected;
}
function createRefacao(record,origem,coresRefacao){
 const next=record.refacoes.length+1;
 record.refacoes.push({id:`refacao-${next}`,numero:next,abertoEm:dateString(today()),abertoPor:userLabel(),origem,coresRefacao:[...coresRefacao], ...Object.fromEntries(REFACAO_KEYS.map(k=>[k,""]))});
 return next;
}
function registerRework(record,changes,source,selection){
 const colors=selectReworkColors(record,selection);
 const n=createRefacao(record,source,colors);
 changes.push({campo:`Refação ${n} · Cores a refazer`,antes:"Não existia",depois:colors.join("; ")});
}

function updatedLabel(r){if(r.updatedAt?.toDate)return r.updatedAt.toDate().toLocaleDateString("pt-BR");if(r.updatedAt)return new Date(r.updatedAt).toLocaleDateString("pt-BR");return "—"}
function docIdFor(r){const base=(r.pj||`pj-${Date.now()}`).toString().trim().replace(/[^\w-]+/g,"-");return base||`pj-${Date.now()}`}
function userLabel(){return auth.currentUser?.email||auth.currentUser?.displayName||"Usuário Analytics"}
function showToast(msg){const t=$("#toast");t.textContent=msg;t.classList.add("show");clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>t.classList.remove("show"),2800)}
function setSync(mode){state.mode=mode;const el=$("#syncBadge");if(mode==="online"){el.className="sync-badge online";el.innerHTML='<i class="fa-solid fa-circle"></i> Firestore conectado'}else if(mode==="local"){el.className="sync-badge local";el.innerHTML='<i class="fa-solid fa-circle"></i> Modo local — publicar regra do COMEX PJ'}else{el.className="sync-badge neutral";el.innerHTML='<i class="fa-solid fa-circle"></i> Conectando…'}}
function normalizeRecord(data,id){const r={id,...data};FIELD_DEFS.forEach(f=>{if(r[f.key]===undefined)r[f.key]=""});r.diasProcesso=totalDays(r);r.historico=Array.isArray(r.historico)?r.historico:[];r.refacoes=Array.isArray(r.refacoes)?r.refacoes:[];return r}

async function connectData(){setSync("connecting");try{const ref=collection(db,COLLECTION);await getDocs(ref);state.unsubscribe=onSnapshot(ref,snap=>{state.records=snap.docs.map(d=>normalizeRecord(d.data(),d.id));refresh();setSync("online")},err=>{console.warn(err);loadLocal()});setSync("online")}catch(err){console.warn("COMEX PJ Firestore indisponível; usando modo local.",err);loadLocal()}}
function loadLocal(){setSync("local");try{const raw=JSON.parse(localStorage.getItem(LOCAL_KEY)||"[]");state.records=raw.map(r=>normalizeRecord(r,r.id));refresh()}catch{state.records=[];refresh()}}
function persistLocal(){localStorage.setItem(LOCAL_KEY,JSON.stringify(state.records.map(r=>({...r,updatedAt:r.updatedAt||new Date().toISOString()}))))}
function auditDiff(a,b){
 const edits=[];
 for(const f of FIELD_DEFS){if(f.readonly)continue;if(String(a?.[f.key]??"")!==String(b?.[f.key]??""))edits.push({campo:f.label,antes:a?.[f.key]??"",depois:b?.[f.key]??""});}
 const max=Math.max(a?.refacoes?.length||0,b?.refacoes?.length||0);
 for(let i=0;i<max;i++){
  const before=a?.refacoes?.[i]||{},after=b?.refacoes?.[i]||{};
  for(const key of REFACAO_KEYS){const f=FIELD_DEFS.find(x=>x.key===key);if(String(before[key]??"")!==String(after[key]??""))edits.push({campo:`Refação ${i+1} · ${f?.label||key}`,antes:before[key]??"",depois:after[key]??""});}
 }
 return edits;
}
function mergeUserEdits(latest,submitted,baseline){
 const merged={...latest,refacoes:(latest.refacoes||[]).map(c=>({...c}))};
 // Após abrir a primeira refação, os dados originais viram registro histórico imutável pela tela.
 if(!(latest.refacoes||[]).length){
  for(const f of FIELD_DEFS){if(f.readonly||f.key==="dataCotacao")continue;
   if(!baseline || String(submitted[f.key]??"")!==String(baseline[f.key]??""))merged[f.key]=submitted[f.key]??"";
  }
 }
 // Um ciclo anterior nunca é atualizado ao abrir ou editar o ciclo seguinte.
 const savedCycles=latest.refacoes||[];
 const activeIndex=savedCycles.length-1;
 for(let i=0;i<(submitted.refacoes||[]).length;i++){
  if(i<activeIndex)continue;
  const entry=submitted.refacoes[i],before=baseline?.refacoes?.[i]||{};
  if(!merged.refacoes[i])merged.refacoes[i]={...entry};
  else for(const key of REFACAO_KEYS){if(!baseline||String(entry[key]??"")!==String(before[key]??""))merged.refacoes[i][key]=entry[key]??"";}
 }
 return merged;
}
function finishEdit(latest,submitted,baseline,selection){
 if(baseline&&(latest.refacoes||[]).length!==(baseline.refacoes||[]).length)
  throw new Error("O ciclo deste PJ mudou em outra sessão. Feche e abra o registro novamente.");
 if(!baseline&&latest.pj)throw new Error("Esse número de PJ já existe. Abra o registro na lista para editá-lo.");

 const next=mergeUserEdits(latest,submitted,baseline);
 const previousCount=next.refacoes.length;
 const originalCount=(latest.refacoes||[]).length;
 if(upper(next.retornoComercial)==="REPROVADO"&&!next.statusFinal)next.statusFinal="REPROVADO";
 for(const cycle of next.refacoes)if(upper(cycle.retornoComercial)==="REPROVADO"&&!cycle.statusFinal)cycle.statusFinal="REPROVADO";
 const changes=auditDiff(latest,next);
 const decision=activeCycle(next)||next;
 if(shouldRefazer(decision))
  registerRework(next,changes,previousCount?`Refação ${previousCount} · Comercial`:"7. Comercial",selection);
 if(!changes.length)return {next,changes,newCycle:false};
 next.updatedBy=userLabel();
 const event={data:new Date().toISOString(),usuario:userLabel(),acao:latest.pj?"Desenvolvimento atualizado":"Desenvolvimento criado",alteracoes:changes};
 next.historico=[...(latest.historico||[]),event].slice(-300);
 next.diasProcesso=totalDays(next);
 return {next,changes,newCycle:next.refacoes.length>originalCount};
}
async function saveRecord(record,selection){
 const baseline=state.editBaseline;
 const id=record.id||docIdFor(record);
 let result;
 if(state.mode==="online"){
  await runTransaction(db,async tx=>{
   const ref=doc(db,COLLECTION,id),snapshot=await tx.get(ref);
   const latest=snapshot.exists()?normalizeRecord(snapshot.data(),id):{pj:"",refacoes:[],historico:[]};
   result=finishEdit(latest,record,baseline,selection);
   if(result.changes.length){const payload={...result.next,updatedAt:serverTimestamp()};delete payload.id;tx.set(ref,payload);}
  });
 }else{
  const latest=state.records.find(r=>r.id===id)||{pj:"",refacoes:[],historico:[]};
  result=finishEdit(latest,record,baseline,selection);
  if(result.changes.length){result.next.id=id;result.next.updatedAt=new Date().toISOString();const ix=state.records.findIndex(r=>r.id===id);if(ix>=0)state.records[ix]=normalizeRecord(result.next,id);else state.records.push(normalizeRecord(result.next,id));persistLocal();refresh();}
 }
 showToast(result.newCycle?`Refação ${result.next.refacoes.length} aberta na China / Fornecedor.`:
   result.changes.length?"Desenvolvimento salvo e histórico atualizado.":"Nenhuma alteração identificada.");
 return {...result,id};
}

async function removeRecord(id){if(state.mode==="online")await deleteDoc(doc(db,COLLECTION,id));else{state.records=state.records.filter(r=>r.id!==id);persistLocal();refresh()}showToast("Desenvolvimento excluído.")}

function reworkColorsHtml(){
 return '<fieldset id="reworkColors" class="rework-colors" hidden><legend>Cores reprovadas para refação</legend><p>Marque somente as cores que o fornecedor precisa refazer. As demais não entram neste ciclo.</p><div class="rework-options"></div></fieldset>';
}
function refreshReworkColors(){
 const panel=$("#reworkColors");
 if(!panel)return;
 const record=formRecord(),decision=activeCycle(record)||record;
 panel.hidden=!shouldRefazer(decision);
 if(panel.hidden)return;
 const options=panel.querySelector(".rework-options");
 const selected=new Set([...options.querySelectorAll("input:checked")].map(el=>normalize(el.value)));
 const colors=availableReworkColors(record);
 if(options.dataset.colors===JSON.stringify(colors))return;
 options.dataset.colors=JSON.stringify(colors);
 options.innerHTML=colors.length?colors.map(c=>`<label><input type="checkbox" value="${escapeHtml(c)}" ${selected.has(normalize(c))?"checked":""}> ${escapeHtml(c)}</label>`).join(""):
   '<strong>Nenhuma cor cadastrada. Preencha a cor na Ficha PJ antes de abrir uma refação.</strong>';
}
function cycleColorSummary(cycle){
 return Array.isArray(cycle.coresRefacao)&&cycle.coresRefacao.length?cycle.coresRefacao.join("; "):"Não registradas neste ciclo antigo";
}
function cycleFormHtml(cycle,i,activeIndex){
 const locked=i<activeIndex;
  return `<section class="refacao-block ${locked?"refacao-bloqueada":"refacao-ativa"}" data-refacao="${i}" data-refacao-ativa="${locked?"0":"1"}"><div class="refacao-title"><strong>↻ REFAÇÃO ${i+1} — CHINA / FORNECEDOR</strong><span>${locked?"HISTÓRICO PRESERVADO · SOMENTE CONSULTA":"CICLO ATIVO · COMECE PELO FORNECEDOR"} · Aberta em ${escapeHtml(formatDate(cycle.abertoEm))}</span></div><p class="cycle-colors"><strong>Cores da refação:</strong> ${escapeHtml(cycleColorSummary(cycle))}</p>`+
 REFACAO_SECTIONS.map((section,j)=>`<section class="form-section" data-owner="${escapeHtml(section.owner||"")}"><div class="form-section-head"><h3>${j+8}. ${escapeHtml(section.title.replace(/^\d+\. /,""))} · Refação ${i+1}</h3><span>${escapeHtml(section.note)}</span></div><div class="fields">${section.keys.map(key=>fieldHtml(FIELD_DEFS.find(f=>f.key===key),`refacao_${i}__`,locked)).join("")}</div></section>`).join("")+`${locked?"":reworkColorsHtml()}</section>`;
}
function fichaSectionHtml(locked=false){
 const byKey=Object.fromEntries(FIELD_DEFS.map(f=>[f.key,f]));
  return `<section class="form-section ficha-pj-section ${locked?"secao-historica":""}" data-owner="FICHA"><div class="form-section-head ficha-pj-heading"><h3>1. Ficha PJ · Comercial + Engenharia</h3><span>${locked?"Histórico original · somente consulta":"Cadastro e importação desta ficha"}</span></div><div class="ficha-pj-tools" role="group" aria-label="Importar ou exportar somente a Ficha PJ"><button id="fichaExportButton" type="button" class="ficha-excel-button ficha-export" title="Exportar somente os campos desta ficha para Excel"><i class="fa-solid fa-file-arrow-down"></i> Exportar Ficha Excel</button><button id="fichaPdfButton" type="button" class="ficha-excel-button ficha-pdf" title="Baixar esta Ficha PJ como PDF no modelo Smart Group"><i class="fa-solid fa-file-pdf"></i> Exportar PDF</button><button id="fichaImportButton" type="button" class="ficha-excel-button ficha-import ${locked?"ficha-import-protegido":""}" title="${locked?"Esta ficha original é somente leitura porque o PJ possui refações. A importação fica disponível em Novo Desenvolvimento.":"Preencher somente os campos desta ficha a partir de um Excel"}" aria-label="${locked?"Importar Excel indisponível no histórico original; abra Novo Desenvolvimento":"Importar Excel somente para Ficha PJ"}"><i class="fa-solid ${locked?"fa-lock":"fa-file-arrow-up"}"></i> Importar Excel${locked?" (histórico protegido)":""}</button><input id="fichaExcelInput" type="file" accept=".xlsx,.xls" hidden></div><div class="ficha-pj-hint">${locked?"O botão Importar Excel está visível, mas esta ficha original não pode ser modificada após uma refação. Use Novo Desenvolvimento para importar uma ficha nova.":"Importação da ficha · clique em Salvar Desenvolvimento para confirmar"}</div><div class="pj-ficha-layout"><div class="pj-number-row">${fieldHtml(byKey.pj,"",locked)}<div class="pj-ficha-observation-top">${fieldHtml(byKey.observacoesFicha,"",locked)}</div></div><div class="pj-ficha-card"><div class="pj-ficha-column pj-ficha-left">${fieldHtml(byKey.siglaCliente,"",locked)}${fieldHtml(byKey.dataRecebimentoMaterial,"",locked)}${fieldHtml(byKey.nomeMaterial,"",locked)}${fieldHtml(byKey.espessura,"",locked)}${fieldHtml(byKey.largura,"",locked)}${fieldHtml(byKey.gramatura,"",locked)}</div><div class="pj-ficha-column pj-ficha-right">${fieldHtml(byKey.paisDestino,"",locked)}${fieldHtml(byKey.cor,"",locked)}${fieldHtml(byKey.brilho,"",locked)}${fieldHtml(byKey.gravacao,"",locked)}${fieldHtml(byKey.tamboreado,"",locked)}${fieldHtml(byKey.toque,"",locked)}</div></div><div class="pj-process-grid">${fieldHtml(byKey.encaminhamentoEngenharia,"",locked)}${fieldHtml(byKey.vencimentoComercial,"",locked)}${fieldHtml(byKey.mesSolicitado,"",locked)}${fieldHtml(byKey.caracteristicaMaterial,"",locked)}</div><div class="pj-handoff-grid">${fieldHtml(byKey.vencimentoEngenharia,"",locked)}${fieldHtml(byKey.encaminhamentoComex,"",locked)}</div></div></section>`;
}
function renderForm(record=null){
 const byKey=Object.fromEntries(FIELD_DEFS.map(f=>[f.key,f]));
 const cycles=record?.refacoes||[];
 const notice=cycles.length?`<div class="refacao-aviso" role="note"><strong>Histórico do PJ preservado.</strong> A primeira passagem e as refações anteriores estão bloqueadas para edição. Preencha somente a <b>Refação ${cycles.length}</b>, a partir do campo <b>Fornecedor</b>.</div>`:"";
 const sectionHtml=section=>`<section class="form-section ${cycles.length?"secao-historica":""}" data-owner="${escapeHtml(section.owner||"")}"><div class="form-section-head"><h3>${escapeHtml(section.title)}</h3><span>${cycles.length?"HISTÓRICO ORIGINAL · SOMENTE CONSULTA":escapeHtml(section.note)}</span></div><div class="fields">${section.keys.map(k=>fieldHtml(byKey[k],"",cycles.length>0)).join("")}</div></section>`;
 const generalSection=sectionHtml(SECTIONS.find(section=>section.id==="geral"));
 const otherSections=SECTIONS.filter(section=>!["fichaPJ","geral"].includes(section.id)).map(sectionHtml).join("");
 $("#formSections").innerHTML=notice+generalSection+fichaSectionHtml(cycles.length>0)+otherSections+(cycles.length?"":reworkColorsHtml())+cycles.map((cycle,i)=>cycleFormHtml(cycle,i,cycles.length-1)).join("");
 setupCountryPicker(cycles.length>0, record?.paisDestino||"");
 setupColorField(record?.cor||"", cycles.length>0);
 bindFichaExcelActions(cycles.length>0);
 const b=$("[name=dataRecebimentoMaterial]"),c=$("[name=encaminhamentoEngenharia]");
  b?.addEventListener("change",()=>{const d=$("[name=vencimentoComercial]");if(d&&!d.value)d.value=addBusinessDaysString(b.value,1);const m=$("[name=mesSolicitado]");if(m&&!m.value&&b.value)m.value=String(dateObj(b.value).getMonth()+1);updateLiveDays()});
  c?.addEventListener("change",()=>{const d=$("[name=vencimentoEngenharia]");if(d&&!d.value)d.value=addBusinessDaysString(c.value,2);updateLiveDays()});
 updateCountryPreview();
}
function renderColorRow(value="", locked=false){
 return `<div class="multi-color-row"><input type="text" class="color-item-input" value="${escapeHtml(value)}" ${locked?"disabled":""} placeholder="Informe a cor">${locked?"":'<button type="button" class="remove-color-btn" title="Remover cor"><i class="fa-solid fa-trash"></i></button>'}</div>`;
}
function parseColorList(value){return String(value||"").split(/[;\r\n]+/).map(item=>item.trim()).filter(Boolean)}
function setupColorField(value="", locked=false){
 const list=$("[data-multi-color='root']");
 if(!list)return;
 const colors=parseColorList(value);
 list.innerHTML=(colors.length?colors:[""]).map(color=>renderColorRow(color,locked)).join("");
 const addBtn=document.querySelector(".add-color-btn");
 const bindRemovers=()=>list.querySelectorAll(".remove-color-btn").forEach(btn=>btn.onclick=()=>{const rows=[...list.querySelectorAll('.multi-color-row')];if(rows.length<=1){rows[0].querySelector('input').value='';return;}btn.closest('.multi-color-row')?.remove();});
 bindRemovers();
 if(addBtn&&!locked)addBtn.onclick=()=>{list.insertAdjacentHTML("beforeend",renderColorRow("",false));bindRemovers();};
}
function collectColorField(){
 const list=$("[data-multi-color='root']");
 if(!list)return "";
 return [...list.querySelectorAll('.color-item-input')].map(input=>input.value.trim()).filter(Boolean).join('; ');
}
function setupCountryPicker(locked=false, value=""){
 const input=$("[name=paisDestino]");
 if(!input)return;
 input.value=value||input.value||"";
 document.querySelectorAll(".country-quick-btn").forEach(btn=>{
  btn.disabled=locked;
  btn.onclick=()=>{input.value=btn.dataset.value;updateCountryPreview();};
 });
}
function fieldHtml(f,prefix="",locked=false){
 const name=prefix+f.key,req=f.required&&!prefix&&!locked?"required":"",ro=f.readonly?"readonly":"",disabled=locked?"disabled":"";
 const dateTip=f.type!=="date"?"":timingAttrs(({vencimentoComercial:"Vencimento Comercial: ao preencher o recebimento, sugere +1 dia útil se estiver vazio.",vencimentoEngenharia:"Vencimento Engenharia: ao preencher o encaminhamento à Engenharia, sugere +2 dias úteis se estiver vazio."})[f.key]||"Data registrada neste campo: "+(campoData[f.key]||f.label)+".");
 let control;
 if(f.type==="select")control=`<select name="${name}" ${disabled}>${f.options.map(o=>`<option value="${escapeHtml(o)}">${escapeHtml(o||"Selecione")}</option>`).join("")}</select>`;
  else if(f.type==="supplier")control=`<div class="supplier-picker" data-supplier-picker data-name="${escapeHtml(name)}" data-locked="${locked?"1":"0"}"><input class="supplier-value" name="${name}" type="hidden" ${disabled}><div class="supplier-chip-list"></div><div class="supplier-picker-controls"><select class="supplier-option-select" ${disabled}><option value="">Selecionar fornecedor…</option>${getSupplierOptions().map(option=>`<option value="${escapeHtml(option)}">${escapeHtml(option)}</option>`).join("")}</select>${locked?"":'<button type="button" class="supplier-add-selected" title="Adicionar fornecedor selecionado"><i class="fa-solid fa-plus"></i></button><button type="button" class="supplier-create" title="Cadastrar um novo fornecedor"><i class="fa-solid fa-user-plus"></i> Novo</button>'}</div></div>`;
 else if(f.type==="textarea")control=`<textarea name="${name}" rows="${f.key==="observacoesFicha"?"4":"3"}" ${disabled} placeholder="${f.key==="observacoesFicha"?"Registre aqui as observações técnicas e comerciais desta ficha PJ…":"Descreva os motivos técnicos e as observações…"}"></textarea>`;
 else control=`<input name="${name}" type="${f.type||"text"}" ${req} ${ro} ${disabled} ${dateTip}>`;
 if(f.key==="paisDestino"&&!prefix)control=`<div class="country-field"><div class="country-quick-actions"><button type="button" class="country-quick-btn" data-value="CHINA">CHINA</button><button type="button" class="country-quick-btn" data-value="PARAGUAI">PARAGUAI</button></div><div class="country-entry">${control}<div id="countryPreview" class="country-preview">Bandeira automática</div></div></div>`;
 if(f.key==="cor"&&!prefix)control=`<div class="multi-color-field"><div class="multi-color-list" data-multi-color="root"></div>${locked?"":'<button type="button" class="add-color-btn"><i class="fa-solid fa-plus"></i> Adicionar outra cor</button>'}</div>`;
 return `<div class="field ${["nomeMaterial","caracteristicaMaterial","observacoesComercial"].includes(f.key)?"wide":""} ${["siglaCliente","dataRecebimentoMaterial","nomeMaterial","espessura","largura","gramatura","paisDestino","cor","brilho","gravacao","tamboreado","toque"].includes(f.key)&&!prefix?"ficha-cell":""} ${locked?"field-historico":""}"><label ${dateTip}>${escapeHtml(f.label)}</label>${control}</div>`;
}
function setupSupplierPickers(){
 document.querySelectorAll("[data-supplier-picker]").forEach(wrapper=>{
  const input=wrapper.querySelector(".supplier-value"),select=wrapper.querySelector(".supplier-option-select"),chips=wrapper.querySelector(".supplier-chip-list");
  const locked=wrapper.dataset.locked==="1";let selected=splitSupplierNames(input.value);
  const paint=()=>{
   const options=getSupplierOptions();
   select.innerHTML='<option value="">Selecionar fornecedor…</option>'+options.map(name=>`<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("");
   chips.innerHTML=selected.map((name,index)=>`<span class="supplier-chip">${escapeHtml(name)}${locked?"":`<button type="button" class="supplier-chip-remove" data-index="${index}" title="Remover ${escapeHtml(name)}"><i class="fa-solid fa-xmark"></i></button>`}</span>`).join("")||'<span class="supplier-empty">Nenhum fornecedor selecionado</span>';
   input.value=selected.join("; ");
   chips.querySelectorAll(".supplier-chip-remove").forEach(button=>button.addEventListener("click",()=>{selected.splice(Number(button.dataset.index),1);paint()}));
  };
  const addSelected=name=>{const value=String(name||"").trim();if(!value)return;if(!selected.some(item=>normalize(item)===normalize(value)))selected.push(value);input.value=selected.join("; ");paint();};
  paint();
  if(locked)return;
  wrapper.querySelector(".supplier-add-selected")?.addEventListener("click",()=>{if(!select.value){showToast("Selecione um fornecedor para adicionar.");return}addSelected(select.value);select.value=""});
  wrapper.querySelector(".supplier-create")?.addEventListener("click",()=>{
   const value=prompt("Nome do novo fornecedor:");if(value===null)return;
   const name=value.trim();if(!name){showToast("Informe o nome do fornecedor.");return}
   rememberSupplier(name);
   document.querySelectorAll(".supplier-option-select").forEach(other=>{if(![...other.options].some(option=>normalize(option.value)===normalize(name)))other.add(new Option(name,name))});
   addSelected(name);showToast(`Fornecedor ${name} cadastrado e adicionado.`);
  });
 });
}
function updateLiveDays(){const start=$("[name=dataRecebimentoMaterial]")?.value;const el=$("[name=diasProcesso]");if(el)el.value=start?diffDays(start,dateString(today())):0}
function openModal(record=null){
 state.editBaseline=record?structuredClone(record):null;
 renderForm(record);$("#pjForm").reset();$("#recordId").value=record?.id||"";
 $("#modalTitle").textContent=record?`Editar ${record.pj||"PJ"}`:"Novo Desenvolvimento";
 FIELD_DEFS.forEach(f=>{const el=$(`[name=${f.key}]`);if(el){const val=record?.[f.key]??"";if(f.type==="select"&&val&&![...el.options].some(o=>o.value===val))el.add(new Option(val,val));el.value=val}});
 (record?.refacoes||[]).forEach((cycle,i)=>REFACAO_KEYS.forEach(key=>{const el=$(`[name=refacao_${i}__${key}]`);if(el){const val=cycle?.[key]??"";if(el.tagName==="SELECT"&&val&&![...el.options].some(o=>o.value===val))el.add(new Option(val,val));el.value=val;}}));
  setupSupplierPickers();
 setupCountryPicker((record?.refacoes||[]).length>0, record?.paisDestino||"");
 setupColorField(record?.cor||"", (record?.refacoes||[]).length>0);
 if(record)$("[name=diasProcesso]").value=totalDays(record);refreshReworkColors();updateLiveDays();updateCountryPreview();$("#modal").classList.remove("hidden");
}
function closeModal(){$("#modal").classList.add("hidden");state.editBaseline=null}
function formRecord(){
 const existing=state.editBaseline;
 const r=existing?structuredClone(existing):{historico:[],refacoes:[]};
 FIELD_DEFS.forEach(f=>{const el=$(`[name=${f.key}]`);if(el&&!f.readonly&&!el.disabled)r[f.key]=el.value.trim()});
 r.cor=collectColorField();
 (r.refacoes||[]).forEach((cycle,i)=>REFACAO_KEYS.forEach(key=>{const el=$(`[name=refacao_${i}__${key}]`);if(el&&!el.disabled)cycle[key]=el.value.trim()}));
 r.id=$("#recordId").value||"";r.diasProcesso=totalDays(r);return r;
}


// A Ficha limita a importação aos campos visíveis, sem alterar cotações antigas.
const FICHA_KEYS = SECTIONS.find(section=>section.id==="fichaPJ").keys;
const FICHA_IMPORT_KEYS = [...FICHA_KEYS]; // A cotação antiga não é editada pela importação da ficha.
function fichaCurrentValue(key){
 if(key==="cor")return collectColorField();
 return document.querySelector(`[name="${key}"]`)?.value?.trim()||"";
}
function fichaExcelSafeText(value){
 const text=String(value??"");
 return /^[=+@]/.test(text)?`'${text}`:text;
}
// Posições de entrada na ficha diagramada: manter sincronizadas com parseFichaExcelRows().
// V2 preservada para importar arquivos gerados antes desta atualização.
const FICHA_VISUAL_CELLS_V2 = Object.freeze({
 pj:"B7",
 siglaCliente:"B12",dataRecebimentoMaterial:"B14",nomeMaterial:"B16",espessura:"B18",largura:"B20",gramatura:"B22",
 paisDestino:"G12",cor:"G14",brilho:"G16",gravacao:"G18",tamboreado:"G20",toque:"G22",
 encaminhamentoEngenharia:"B27",vencimentoComercial:"G27",dataCotacao:"B29",mesSolicitado:"G29",
 caracteristicaMaterial:"B31",encaminhamentoComex:"G31",vencimentoEngenharia:"B33"
});
// V3 preservada para importar fichas geradas antes da mudança de DATA COTAÇÃO.
const FICHA_VISUAL_CELLS_V3 = Object.freeze({
 pj:"B7",
 siglaCliente:"B12",dataRecebimentoMaterial:"B14",nomeMaterial:"B16",espessura:"B18",largura:"B20",gramatura:"B22",
 paisDestino:"G12",cor:"G14",brilho:"G16",gravacao:"G18",tamboreado:"G20",toque:"G22",
 observacoesFicha:"B24",encaminhamentoEngenharia:"B29",vencimentoComercial:"G29",dataCotacao:"B31",mesSolicitado:"G31",
 caracteristicaMaterial:"B33",encaminhamentoComex:"G33",vencimentoEngenharia:"B35"
});
// V4 mantém cotação no bloco COMEX e posiciona vencimento de Engenharia à esquerda.
const FICHA_VISUAL_CELLS = Object.freeze({
 pj:"B7",
 siglaCliente:"B12",dataRecebimentoMaterial:"B14",nomeMaterial:"B16",espessura:"B18",largura:"B20",gramatura:"B22",
 paisDestino:"G12",cor:"G14",brilho:"G16",gravacao:"G18",tamboreado:"G20",toque:"G22",
 observacoesFicha:"B24",encaminhamentoEngenharia:"B29",vencimentoComercial:"G29",mesSolicitado:"B31",
 caracteristicaMaterial:"G31",vencimentoEngenharia:"B33",encaminhamentoComex:"G33"
});
const FICHA_VISUAL_VERSION="SMART_FICHA_PJ_V4";
const FICHA_VISUAL_LEGACY="SMART_FICHA_PJ_V2";
const FICHA_VISUAL_V3="SMART_FICHA_PJ_V3";
// Logomarca fornecida para a Ficha PJ. Incorporada para não depender de URL, cache ou CORS.
// PNG com transparência, apropriado ao cabeçalho branco do Excel e do PDF.
const FICHA_LOGO_DATA_URI = "data:image/png;base64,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";
async function fichaLogoBase64() {
 return FICHA_LOGO_DATA_URI;
}

async function exportFichaExcel(){
 if(!window.ExcelJS){showToast("Biblioteca da Ficha Excel indisponível. Atualize a página e tente novamente.");return;}
 try{
  const navy="000000",blue="000000",ink="000000",light="F2F2F2",border="E6E6E6",white="FFFFFF",muted="000000";
  const wb=new ExcelJS.Workbook();wb.creator="Smart Group Analytics";wb.subject="Ficha PJ — Comercial e Engenharia";
  const ws=wb.addWorksheet("Ficha PJ",{views:[{showGridLines:false}]});
  ws.properties.defaultRowHeight=15;
  ws.columns=[{width:3.5},{width:16},{width:16},{width:16},{width:16},{width:3.2},{width:16},{width:16},{width:16},{width:16},{width:2.5,hidden:true}];
  const fill=color=>({type:"pattern",pattern:"solid",fgColor:{argb:`FF${color}`}});
  const type=(color,bold=false,size=10)=>({name:"Aptos",size,bold,color:{argb:`FF${color}`}});
  function area(range,color){
   const [from,to]=range.split(":");
   const first=ws.getCell(from),last=ws.getCell(to||from);
   for(let r=first.row;r<=last.row;r++)for(let c=first.col;c<=last.col;c++)ws.getCell(r,c).fill=fill(color);
  }
  function textCell(range,value,opts={}){
   const [from,to]=range.split(":");if(to)ws.mergeCells(range);
   const cell=ws.getCell(from);cell.value=value;
   cell.font=type(opts.color||ink,opts.bold||false,opts.size||10);
   cell.alignment={vertical:"middle",horizontal:opts.center?"center":"left",wrapText:!!opts.wrap,indent:opts.indent||0};
   if(opts.bg)cell.fill=fill(opts.bg);
   if(opts.border)cell.border={top:{style:"thin",color:{argb:`FF${border}`}},bottom:{style:"thin",color:{argb:`FF${border}`}},left:{style:"thin",color:{argb:`FF${border}`}},right:{style:"thin",color:{argb:`FF${border}`}}};
   return cell;
  }
  ws.getCell("K1").value=FICHA_VISUAL_VERSION; // marcador interno, coluna K oculta
  ws.getColumn("K").hidden=true;
  // Ficha PJ diagramada em A4 retrato (1 folha), sem o quadro TIPO DE DOCUMENTO.
  // Fundo branco, texto preto, valores cinza-claro (#F2F2F2), com logo e observações.
  area("A1:J4",white);[1,2,3,4].forEach(r=>ws.getRow(r).height=r===1?13:18);
  textCell("D2:J3","FICHA DE DESENVOLVIMENTO · PJ",{color:navy,bold:true,size:18});
  textCell("D4:J4","SMART GROUP / COMERCIAL + ENGENHARIA",{color:blue,size:10});
  ws.getRow(5).height=9;
  textCell("B6:J6","NÚMERO DO PJ",{color:muted,bold:true,size:9});
  ws.getRow(6).height=18;ws.getRow(7).height=28;ws.getRow(8).height=9;
  // O número do PJ ocupa toda a largura: nenhum quadro de tipo de documento.
  textCell("B7:J7",fichaExcelSafeText(fichaCurrentValue("pj")),{color:navy,bold:true,size:14,bg:light});
  ws.getRow(9).height=23;
  textCell("B9:J9","01  •  IDENTIFICAÇÃO E CARACTERÍSTICAS DO MATERIAL",{color:ink,bold:true,size:10,bg:white,indent:1});
  const fields=[[11,"siglaCliente","paisDestino"],[13,"dataRecebimentoMaterial","cor"],[15,"nomeMaterial","brilho"],[17,"espessura","gravacao"],[19,"largura","tamboreado"],[21,"gramatura","toque"]];
  function setField(labelRow,key,left){
   const f=FIELD_DEFS.find(item=>item.key===key),head=left?"B":"G",tail=left?"E":"J";
   ws.getRow(labelRow).height=14;ws.getRow(labelRow+1).height=24;
   textCell(`${head}${labelRow}:${tail}${labelRow}`,f.label,{color:muted,bold:true,size:8.5});
   const raw=fichaCurrentValue(key),shown=f.type==="date"&&raw?formatDate(raw):raw;
   const cell=textCell(`${head}${labelRow+1}:${tail}${labelRow+1}`,fichaExcelSafeText(shown),{color:ink,size:10,bg:light,wrap:true});
   cell.alignment={vertical:"middle",horizontal:"left",wrapText:true};
  }
  fields.forEach(([r,left,right])=>{setField(r,left,true);setField(r,right,false)});
  // Área específica para comentários iniciais, distinta do retorno final do Comercial.
  ws.getRow(23).height=16;
  textCell("B23:J23","OBSERVATIONS / OBSERVAÇÕES",{color:muted,bold:true,size:9});
  ws.getRow(24).height=38;ws.getRow(25).height=16;
  textCell("B24:J25",fichaExcelSafeText(fichaCurrentValue("observacoesFicha")),{color:ink,size:10,bg:light,wrap:true});
  ws.getRow(26).height=24;
  textCell("B26:J26","02  •  DATAS E ENCAMINHAMENTOS",{color:ink,bold:true,size:10,bg:white,indent:1});
  ws.getRow(27).height=8;
  const steps=[[28,"encaminhamentoEngenharia","vencimentoComercial"],[30,"mesSolicitado","caracteristicaMaterial"],[32,"vencimentoEngenharia","encaminhamentoComex"]];
  steps.forEach(([r,left,right])=>{setField(r,left,true);if(right)setField(r,right,false)});
  ws.getRow(36).height=12;ws.getRow(37).height=18;
  textCell("B37:J37","SMART GROUP ANALYTICS  •  FICHA PJ  •  Uma ficha por desenvolvimento",{color:muted,size:8,center:true});
  ws.pageSetup={paperSize:9,orientation:"portrait",fitToPage:true,fitToWidth:1,fitToHeight:1,
   margins:{left:.2,right:.2,top:.25,bottom:.25,header:.1,footer:.1},horizontalCentered:true};
  ws.pageSetup.printArea="A1:J37";
  try{
   const logo=await fichaLogoBase64();
   const imageId=wb.addImage({base64:logo,extension:"png"});
   ws.addImage(imageId,{tl:{col:1.1,row:.16},ext:{width:124,height:72}});
  }catch(error){console.warn("Não foi possível inserir a logo no Excel da Ficha PJ:",error);showToast("Não foi possível inserir a logo na Ficha Excel. Consulte o console do navegador.");}
  const bytes=await wb.xlsx.writeBuffer();
  const blob=new Blob([bytes],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
  const downloadUrl=URL.createObjectURL(blob),link=document.createElement("a");
  const ref=fichaCurrentValue("pj").replace(/[^a-zA-Z0-9_-]/g,"_").slice(0,35)||"MODELO";
  link.href=downloadUrl;link.download=`FICHA_PJ_${ref}.xlsx`;document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(downloadUrl),30000);
 }catch(error){console.error("Exportar Ficha PJ:",error);showToast(`Erro ao gerar a Ficha Excel: ${error.message||error}`);}
}
// Exporta apenas a Ficha PJ, inclusive alterações ainda não salvas, para PDF A4.
// O PDF não usa a importação nem altera registros do Firestore.
// Geração de PDF independente de bibliotecas externas (sem jsPDF/CDN).
// Cada página A4 é desenhada em alta resolução no Canvas e embutida num PDF válido.
async function exportFichaPdf(){
 try{
  const PAGE_W=210,PAGE_H=297,SCALE=8; // milímetros, ~203 dpi na impressão
  const L=14,R=108,CW=88,W=182;
  const colors={ink:'#000000',pale:'#F2F2F2',white:'#FFFFFF',line:'#E6E6E6'};
  const makePage=()=>{
   const canvas=document.createElement('canvas');canvas.width=PAGE_W*SCALE;canvas.height=PAGE_H*SCALE;
   const ctx=canvas.getContext('2d',{alpha:false});
   if(!ctx)throw new Error('Seu navegador não disponibilizou a área de desenho para o PDF.');
   ctx.scale(SCALE,SCALE);ctx.fillStyle=colors.white;ctx.fillRect(0,0,PAGE_W,PAGE_H);
   ctx.textBaseline='alphabetic';return {canvas,ctx};
  };
  function rect(ctx,x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
  function write(ctx,content,x,y,size=3.0,bold=false,color=colors.ink){
   ctx.font=`${bold?'bold ':''}${size}px Arial, Helvetica, sans-serif`;
   ctx.fillStyle=color;ctx.fillText(String(content??''),x,y);
  }
  function wrap(ctx,text,maxWidth){
   const result=[];
   for(const paragraph of String(text??'').split(/\r?\n/)){
    if(!paragraph.trim()){result.push('');continue;}
    let current='';
    for(const word of paragraph.trim().split(/\s+/)){
     const candidate=current?`${current} ${word}`:word;
     if(ctx.measureText(candidate).width<=maxWidth){current=candidate;continue;}
     if(current){result.push(current);current=word;}else current=word;
     // O texto excepcionalmente longo não deve ultrapassar o campo.
     while(ctx.measureText(current).width>maxWidth && current.length>1){
      let cut=current.length-1;
      while(cut>1&&ctx.measureText(current.slice(0,cut)).width>maxWidth)cut--;
      result.push(current.slice(0,cut));current=current.slice(cut);
     }
    }
    if(current)result.push(current);
   }
   return result;
  }
  function fitValue(ctx,content,x,y,width,height){
   const str=String(content??'').trim();if(!str)return;
   let size=3.1,lines=[];
   for(;size>=2.35;size-=.15){ctx.font=`${size}px Arial, Helvetica, sans-serif`;lines=wrap(ctx,str,width-5);if(lines.length<=2)break;}
   if(lines.length>2){lines=[lines[0],`${lines[1].slice(0,46)}…`];}
   ctx.fillStyle=colors.ink;ctx.font=`${Math.max(2.35,size)}px Arial, Helvetica, sans-serif`;
   const step=Math.max(3.0,size+.15);
   lines.forEach((line,i)=>ctx.fillText(line,x+2.5,y+height/2+(i-(lines.length-1)/2)*step+size*.32));
  }
  function field(ctx,key,title,x,y){
   write(ctx,title,x,y+3.2,2.55,true);
   rect(ctx,x,y+5,CW,8.6,colors.pale);
   let value=fichaCurrentValue(key);
   if(FIELD_DEFS.find(f=>f.key===key)?.type==='date'&&value)value=formatDate(value);
   fitValue(ctx,value,x,y+5,CW,8.6);
  }
  function separator(ctx,title,y){rect(ctx,L,y,W,7.4,colors.white);write(ctx,title,L+2.5,y+5.1,3.1,true);}
  const pages=[],page=makePage(),c=page.ctx;
  try{
   const logoImage=new Image();
   await new Promise((resolve,reject)=>{logoImage.onload=resolve;logoImage.onerror=()=>reject(new Error('Logomarca inválida'));logoImage.src=FICHA_LOGO_DATA_URI;});
   c.drawImage(logoImage,L,9.7,29,17);
  }catch(error){console.warn('Erro ao desenhar logo da ficha PJ no PDF:',error);write(c,'SMART GROUP',L,21,3.2,true);}
  write(c,'FICHA DE DESENVOLVIMENTO · PJ',53,21,5.2,true);
  write(c,'SMART GROUP / COMERCIAL + ENGENHARIA',53,28.6,2.9);
  rect(c,L,35.7,W,.25,colors.line);
  // Identificação de largura total, sem a caixa vermelha de tipo de documento.
  write(c,'NÚMERO DO PJ',L,42,2.85,true);rect(c,L,45,W,12,colors.pale);
  fitValue(c,fichaCurrentValue('pj'),L,45,W,12);
  separator(c,'01  •  IDENTIFICAÇÃO E CARACTERÍSTICAS DO MATERIAL',63);
  const items=[
   ['siglaCliente','CLIENT / CLIENTE','paisDestino','LOCAL'],
   ['dataRecebimentoMaterial','DATE / DATA','cor','COLOR / COR'],
   ['nomeMaterial','NAME / NOME','brilho','SHINE / BRILHO'],
   ['espessura','THICKNESS / ESPESSURA','gravacao','EMBOSS / GRAVAÇÃO'],
   ['largura','WIDTH / LARGURA','tamboreado','TUMBLE / TAMBOR'],
   ['gramatura','GRAMMAGE / GRAMATURA','toque','TOUCH / TOQUE']
  ];
  items.forEach(([lk,ll,rk,rl],i)=>{const y=74+i*14.6;field(c,lk,ll,L,y);field(c,rk,rl,R,y);});
  write(c,'OBSERVATIONS / OBSERVAÇÕES',L,168.1,2.85,true);
  rect(c,L,171.5,W,34.5,colors.pale);
  const observations=fichaCurrentValue('observacoesFicha');
  c.font='2.9px Arial, Helvetica, sans-serif';
  const wrapped=wrap(c,observations,W-6);
  const firstLines=wrapped.slice(0,8),overflow=wrapped.slice(8);
  firstLines.forEach((line,i)=>write(c,line,L+3,177+i*3.4,2.9));
  if(overflow.length)write(c,'As observações continuam na página seguinte.',L+3,203.4,2.5);
  separator(c,'02  •  DATAS E ENCAMINHAMENTOS',211.2);
   const steps=[
    ['encaminhamentoEngenharia','ENCAMINHAMENTO PARA ENGENHARIA','vencimentoComercial','VENCIMENTO COMERCIAL'],
    ['mesSolicitado','MÊS SOLICITADO','caracteristicaMaterial','CARACTERÍSTICA / MATERIAL'],
    ['vencimentoEngenharia','VENCIMENTO ENGENHARIA','encaminhamentoComex','ENCAMINHAMENTO COMEX']
   ];
   steps.forEach(([lk,ll,rk,rl],i)=>{const y=222+i*18;field(c,lk,ll,L,y);if(rk)field(c,rk,rl,R,y);});
  rect(c,L,284,W,.25,colors.line);
  write(c,'SMART GROUP ANALYTICS  •  FICHA PJ',L,289,2.65);
  write(c,'Documento gerado no COMEX PJ',R,289,2.65);
  pages.push(page.canvas);
  if(overflow.length){
   let rest=[...overflow];
   while(rest.length){
    const next=makePage(),ctx=next.ctx;
    write(ctx,`FICHA PJ ${fichaCurrentValue('pj')} · CONTINUAÇÃO DAS OBSERVAÇÕES`,L,19,4.1,true);
    rect(ctx,L,25,W,.25,colors.line);
    const taken=rest.splice(0,65);
    taken.forEach((line,i)=>write(ctx,line,L,34+i*3.8,3.05));
    pages.push(next.canvas);
   }
  }
  // Empacota JPEG(s) gerados pelo próprio navegador em um PDF A4 sem dependências.
  const jpegImages=[];
  for(const canvas of pages){
   const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Não foi possível gerar a página do PDF.')),'image/jpeg',.94));
   jpegImages.push({bytes:new Uint8Array(await blob.arrayBuffer()),width:canvas.width,height:canvas.height});
  }
  const enc=new TextEncoder(),chunks=[],offsets=[0];let written=0;
  function append(value){const bytes=typeof value==='string'?enc.encode(value):value;chunks.push(bytes);written+=bytes.length;}
  function object(id,body){offsets[id]=written;append(`${id} 0 obj\n${body}\nendobj\n`);}
  append('%PDF-1.4\n% SMART GROUP FICHA PJ\n');
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  const kids=jpegImages.map((_,i)=>`${3+i*3} 0 R`).join(' ');
  object(2,`<< /Type /Pages /Kids [${kids}] /Count ${jpegImages.length} >>`);
  jpegImages.forEach((img,i)=>{
   const pageId=3+i*3,imageId=pageId+1,contentId=pageId+2;
   object(pageId,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.89] /Resources << /XObject << /Im${i} ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`);
   offsets[imageId]=written;
   append(`${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>\nstream\n`);
   append(img.bytes);append('\nendstream\nendobj\n');
   const stream=`q\n595.276 0 0 841.89 0 0 cm\n/Im${i} Do\nQ\n`;
   object(contentId,`<< /Length ${enc.encode(stream).length} >>\nstream\n${stream}endstream`);
  });
  const xrefStart=written,objectCount=2+jpegImages.length*3;
  append(`xref\n0 ${objectCount+1}\n0000000000 65535 f \n`);
  for(let i=1;i<=objectCount;i++)append(`${String(offsets[i]).padStart(10,'0')} 00000 n \n`);
  append(`trailer\n<< /Size ${objectCount+1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);
  const pdfBlob=new Blob(chunks,{type:'application/pdf'});
  const pdfUrl=URL.createObjectURL(pdfBlob),link=document.createElement('a');
  const ref=fichaCurrentValue('pj').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,35)||'MODELO';
  link.href=pdfUrl;link.download=`FICHA_PJ_${ref}.pdf`;document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(pdfUrl),30000);
 }catch(error){console.error('Falha ao gerar PDF da Ficha PJ:',error);showToast(`Erro ao gerar PDF: ${error.message||error}`);}
}

function fichaKeyByLabel(label){
 const term=normalize(label);
 if(!term)return null;
 // A identificação por chave e título da interface é única (inclusive vencimentos duplicados do Excel antigo).
 for(const key of FICHA_KEYS){
  const f=FIELD_DEFS.find(item=>item.key===key);
  if(term===normalize(key)||term===normalize(f.label))return key;
 }
 const aliases={"CLIENTE":"siglaCliente","DATA":"dataRecebimentoMaterial","NOME":"nomeMaterial","ESPESSURA":"espessura","LARGURA":"largura","GRAMATURA":"gramatura","LOCAL":"paisDestino","PAIS DESTINO":"paisDestino","COR":"cor","BRILHO":"brilho","GRAVACAO":"gravacao","TAMBOREADO":"tamboreado","TAMBLEADO":"tamboreado","TOQUE":"toque","PJ #":"pj","DATA RECEBIMENTO CARTELA/ MATERIAL DO CLIENTE":"dataRecebimentoMaterial","NOME DO MATERAIL DO PJ":"nomeMaterial","SIGLA CLIENTE":"siglaCliente","DATA COTACAO":"dataCotacao","MES SOLICITADO":"mesSolicitado","CARACTERISTICAMATERIAL":"caracteristicaMaterial","ENCAMINHAMENTO PARA ENGENHARIA":"encaminhamentoEngenharia","ENCAMINHAMENTO COMEX":"encaminhamentoComex","OBSERVATIONS / OBSERVACOES":"observacoesFicha","OBSERVACOES FICHA PJ":"observacoesFicha","TUMBLE / TAMBOR":"tamboreado"};
 for(const [key,value] of Object.entries(aliases))if(term===normalize(key))return value;
 return null;
}
function fichaExcelValue(f,value){
 if(value==null||value==="")return "";
 if(f.type==="date"){
  const valueDate=excelDate(value);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(valueDate)||!dateObj(valueDate))throw new Error(`Data inválida para ${f.label}: ${String(value)}`);
  return valueDate;
 }
 return String(value).trim();
}
function parseFichaExcelRows(matrix){
 // Aceita V3, V2 e a ficha diagramada pelo Comercial, sem marcador.
 const mark=String(matrix?.[0]?.[10]||"").trim();
 const visualShape=normalize(matrix?.[1]?.[1]||"").includes("ficha de desenvolvimento") &&
  normalize(matrix?.[8]?.[1]||"").includes("identificacao");
 if(mark===FICHA_VISUAL_VERSION || mark===FICHA_VISUAL_LEGACY || visualShape){
  const positions=mark===FICHA_VISUAL_LEGACY?FICHA_VISUAL_CELLS_V2:mark===FICHA_VISUAL_V3||!mark?FICHA_VISUAL_CELLS_V3:FICHA_VISUAL_CELLS;
  const found={};
  for(const [key,cell] of Object.entries(positions)){
   const matched=cell.match(/^([A-Z]+)(\d+)$/);
   if(!matched)continue;
   let col=0;for(const char of matched[1])col=col*26+char.charCodeAt(0)-64;
   const value=matrix[Number(matched[2])-1]?.[col-1];
   if(value!==""&&value!=null)found[key]=value;
  }
  return found;
 }
 // Formato vertical gerado por Exportar Ficha: Campo | Valor.
 const headIndex=matrix.findIndex(row=>normalize(row[0])==="campo"&&normalize(row[1])==="valor");
 const found={};
 if(headIndex>=0){
  for(const row of matrix.slice(headIndex+1)){
   const key=fichaKeyByLabel(row[0]);
   if(key&&row[1]!==""&&row[1]!=null)found[key]=row[1];
  }
  return found;
 }
 // Aceita também uma planilha de uma única ficha com campos na horizontal.
 const i=matrix.findIndex(row=>row.filter(cell=>fichaKeyByLabel(cell)).length>=3);
 if(i<0)throw new Error("Não encontrei os campos da Ficha PJ. Clique em Exportar Ficha para obter o modelo Excel.");
 const header=matrix[i],body=matrix.slice(i+1).filter(row=>row.some(v=>v!==""&&v!=null));
 if(body.length!==1)throw new Error("A planilha deve conter uma única ficha PJ. Utilize um arquivo por desenvolvimento.");
 header.forEach((v,index)=>{const key=fichaKeyByLabel(v);if(key&&body[0][index]!==""&&body[0][index]!=null)found[key]=body[0][index]});
 return found;
}
async function importFichaExcel(file){
 if(!window.XLSX)throw new Error("Biblioteca Excel indisponível.");
 if(state.editBaseline?.refacoes?.length)throw new Error("A ficha original de uma refação é somente leitura.");
 const wb=XLSX.read(await file.arrayBuffer(),{type:"array",cellDates:true});
 const sheet=wb.Sheets["Ficha PJ"]||wb.Sheets[wb.SheetNames[0]];
 if(!sheet)throw new Error("Nenhuma planilha encontrada.");
 const matrix=XLSX.utils.sheet_to_json(sheet,{header:1,raw:true,defval:""});
 const raw=parseFichaExcelRows(matrix);
 const parsed=Object.fromEntries(Object.entries(raw).filter(([key])=>FICHA_IMPORT_KEYS.includes(key)).map(([key,value])=>{
  const f=FIELD_DEFS.find(item=>item.key===key);
  return [key,fichaExcelValue(f,value)];
 }));
 const changes=Object.entries(parsed).filter(([,value])=>value!=="");
 if(!changes.length)throw new Error("A Ficha PJ importada está vazia.");
 const currentPj=fichaCurrentValue("pj"),incomingPj=parsed.pj||"";
 // Impede que importar uma ficha altere o PJ # de um desenvolvimento existente.
 if(state.editBaseline?.id&&incomingPj&&incomingPj!==currentPj)throw new Error(`Este registro é o PJ ${currentPj}. O Excel é do PJ ${incomingPj}. Nada foi alterado.`);
 const overlaps=changes.filter(([key,value])=>fichaCurrentValue(key)&&fichaCurrentValue(key)!==value);
 if(overlaps.length&&!confirm(`${overlaps.length} campo(s) preenchido(s) nesta ficha serão substituídos pelos valores do Excel. Continuar?`))return;
 for(const [key,value] of changes){
  if(key==="cor"){setupColorField(value,false);continue;}
  const el=document.querySelector(`[name="${key}"]`);
  if(el&&!el.disabled&&!el.readOnly)el.value=value;
 }
 // Calcula vencimentos apenas quando estão em branco. Não interfere em outras etapas.
 const received=fichaCurrentValue("dataRecebimentoMaterial"),sent=fichaCurrentValue("encaminhamentoEngenharia");
 const dueC=$("[name=vencimentoComercial]"),dueE=$("[name=vencimentoEngenharia]"),month=$("[name=mesSolicitado]");
  if(received&&dueC&&!dueC.value)dueC.value=addBusinessDaysString(received,1);
  if(sent&&dueE&&!dueE.value)dueE.value=addBusinessDaysString(sent,2);
 if(received&&month&&!month.value)month.value=String(dateObj(received).getMonth()+1);
 refreshReworkColors();updateLiveDays();updateCountryPreview();
 showToast(`Ficha PJ preenchida: ${changes.length} campo(s). Confira e clique em Salvar Desenvolvimento.`);
}
function bindFichaExcelActions(locked){
 const exportBtn=$("#fichaExportButton"),pdfBtn=$("#fichaPdfButton"),importBtn=$("#fichaImportButton"),fileInput=$("#fichaExcelInput");
 if(exportBtn)exportBtn.addEventListener("click",exportFichaExcel);
 if(pdfBtn)pdfBtn.addEventListener("click",exportFichaPdf);
 if(importBtn&&fileInput){
  importBtn.addEventListener("click",()=>{
   if(locked){showToast("PJ com refação: a ficha original está protegida. Abra Novo Desenvolvimento para importar outra ficha.");return;}
   fileInput.click();
  });
  if(!locked)fileInput.addEventListener("change",async()=>{
   const file=fileInput.files?.[0];if(!file)return;
   try{await importFichaExcel(file)}catch(err){console.error("Importação Ficha PJ",err);showToast(err.message||"Não foi possível importar a Ficha PJ.");}
   finally{fileInput.value="";}
  });
 }
}

function filterRecords(){const q=normalize($("#searchInput").value);const stage=$("#stageFilter").value;const deadline=$("#deadlineFilter").value;const country=$("#countryFilter").value;state.filtered=state.records.filter(r=>{const hay=normalize([r.pj,r.nomeMaterial,r.siglaCliente,r.fornecedor,r.cor,r.paisDestino].join(" "));if(q&&!hay.includes(q))return false;if(stage&&currentStage(r).label!==stage)return false;if(deadline&&deadlineStatus(r).label!==deadline)return false;if(country&&r.paisDestino!==country)return false;return true})}
function refreshFilters(){const stages=[...new Set(state.records.map(r=>currentStage(r).label))].sort();const countries=[...new Set(state.records.map(r=>r.paisDestino).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"pt-BR"));const s=$("#stageFilter"),c=$("#countryFilter");const sv=s.value,cv=c.value;s.innerHTML='<option value="">Todas as etapas</option>'+stages.map(x=>`<option>${escapeHtml(x)}</option>`).join("");c.innerHTML='<option value="">Todos os países</option>'+countries.map(x=>`<option value="${escapeHtml(x)}">${escapeHtml(x)}</option>`).join("");s.value=sv;c.value=cv}
function refresh(){refreshFilters();filterRecords();renderKpis();renderCharts();renderTable();if(state.selected){const found=state.records.find(r=>r.id===state.selected.id);if(found){state.selected=found;renderDetail(found)}else closeDetail()}}
function renderKpis(){const rs=state.records;const stats=rs.map(deadlineStatus);const count=l=>stats.filter(s=>s.label===l).length;$("#kpiTotal").textContent=rs.length;$("#kpiLate").textContent=count("Atrasado");$("#kpiRisk").textContent=count("Em risco");$("#kpiOnTime").textContent=count("No prazo");$("#kpiDone").textContent=count("Concluído");$("#kpiLatePct").textContent=`${rs.length?Math.round(count("Atrasado")/rs.length*100):0}% do total`;$("#kpiOnTimePct").textContent=`${rs.length?Math.round(count("No prazo")/rs.length*100):0}% do total`;const avg=rs.length?Math.round(rs.reduce((a,r)=>a+totalDays(r),0)/rs.length):0;$("#kpiAvg").textContent=`${avg} dias`}
function renderCharts(){
  const rs=state.records;
  const deadlineGroups=[["Atrasado","#e43d3d"],["Em risco","#eaa21a"],["No prazo","#14a865"],["Sem prazo definido","#a6b9d2"],["Concluído","#0b76f0"]];
  renderDonut("#deadlineDonut","#deadlineDonutTotal","#deadlineLegend",deadlineGroups,name=>rs.filter(r=>deadlineStatus(r).label===name).length,rs.length);
  const stageItems=countBy(rs,r=>currentStage(r).label);
  renderStageDonut(stageItems,rs.length);
  renderBars("#countryBars",countBy(rs,r=>r.paisDestino||"Sem país"),6,"country");
  renderBars("#materialBars",countBy(rs,r=>r.nomeMaterial||"Sem material"),6,"material");
}
function renderDonut(donutSel,totalSel,legendSel,groups,countFn,total){let acc=0;const stops=[];groups.forEach(([name,color])=>{const n=countFn(name);const pct=total?n/total*100:0;stops.push(`${color} ${acc}% ${acc+pct}%`);acc+=pct});if(acc<100)stops.push(`#d8e2ee ${acc}% 100%`);$(donutSel).style.background=`conic-gradient(${stops.join(",")})`;$(totalSel).textContent=total;$(legendSel).innerHTML=groups.map(([name,color])=>`<div class="legend-row"><span class="legend-dot" style="background:${color}"></span><span>${escapeHtml(name)}</span><strong>${countFn(name)}</strong></div>`).join("")}
function renderStageDonut(items,total){const palette=["#0b76f0","#14a865","#eaa21a","#7257d9","#1d9db6","#e43d3d","#5a7da8","#42a5f5","#8bc34a"];let acc=0;const stops=[];items.forEach(([,n],i)=>{const pct=total?n/total*100:0;stops.push(`${palette[i%palette.length]} ${acc}% ${acc+pct}%`);acc+=pct});if(acc<100)stops.push(`#d8e2ee ${acc}% 100%`);$("#stageDonut").style.background=`conic-gradient(${stops.join(",")})`;$("#stageDonutTotal").textContent=total;$("#stageLegend").innerHTML=items.slice(0,7).map(([name,n],i)=>`<div class="legend-row"><span class="legend-dot" style="background:${palette[i%palette.length]}"></span><span>${escapeHtml(name)}</span><strong>${n}</strong></div>`).join("")}
function countBy(rows,fn){const m=new Map();rows.forEach(r=>{const k=fn(r);m.set(k,(m.get(k)||0)+1)});return [...m.entries()].sort((a,b)=>b[1]-a[1])}
function renderBars(sel,items,limit,type="default"){const el=$(sel);const top=items.slice(0,limit);const max=Math.max(1,...top.map(x=>x[1]));el.innerHTML=top.length?top.map(([name,n])=>{const labelHtml=type==="country"?countryVisualHtml(name):escapeHtml(name);return `<div class="bar-row"><span class="bar-label" title="${escapeHtml(name)}">${labelHtml}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max(5,n/max*100)}%"></div></div><strong>${n}</strong></div>`}).join(""):'<div class="empty-state show" style="padding:30px 10px"><p>Sem dados</p></div>'}
function renderTable(){filterRecords();const body=$("#rows");$("#resultCount").textContent=`${state.filtered.length} registro(s)`;$("#emptyState").classList.toggle("show",state.filtered.length===0);body.innerHTML=state.filtered.map(r=>{const d=deadlineStatus(r),c=currentStage(r),tip=timingTooltips(r,c,d);return `<tr data-id="${escapeHtml(r.id)}"><td><span class="alert-icon ${d.css}"><i class="fa-solid ${d.css==='late'?'fa-exclamation':d.css==='risk'?'fa-clock':d.css==='done'?'fa-flag-checkered':'fa-check'}"></i></span></td><td><span class="status-pill ${d.css}">${d.label}</span></td><td><strong>${escapeHtml(r.pj||"—")}</strong></td><td>${escapeHtml(currentSupplier(r))}</td><td>${countryVisualHtml(r.paisDestino)}</td><td>${escapeHtml(r.nomeMaterial||"—")}</td><td title="${escapeHtml(r.cor||"Sem cor cadastrada")}" style="min-width:90px;max-width:185px;white-space:normal;overflow-wrap:anywhere">${escapeHtml(r.cor||"—")}</td><td>${escapeHtml(r.siglaCliente||"—")}</td><td><strong>${escapeHtml(c.sector)}</strong><br><span class="stage-label">${escapeHtml(c.label)}</span></td><td ${timingAttrs(tip.stage)}>${stageDays(r)}</td><td ${timingAttrs(tip.process)}>${totalDays(r)}</td><td ${timingAttrs(tip.due)}>${d.due?formatDate(d.due):"—"}</td><td title="Data da última gravação deste PJ.">${updatedLabel(r)}</td><td><button class="action-btn edit-row" data-id="${escapeHtml(r.id)}" title="Editar"><i class="fa-solid fa-pen"></i></button><button class="action-btn view-row" data-id="${escapeHtml(r.id)}" title="Detalhar"><i class="fa-regular fa-eye"></i></button></td></tr>`}).join("");body.querySelectorAll("tr").forEach(tr=>tr.addEventListener("click",e=>{if(e.target.closest("button"))return;openDetail(tr.dataset.id)}));body.querySelectorAll(".edit-row").forEach(b=>b.addEventListener("click",()=>openModal(state.records.find(r=>r.id===b.dataset.id))));body.querySelectorAll(".view-row").forEach(b=>b.addEventListener("click",()=>openDetail(b.dataset.id)))}

function openDetail(id){const r=state.records.find(x=>x.id===id);if(!r)return;state.selected=r;renderDetail(r);$("#detailPanel").classList.remove("hidden");$("#detailPanel").scrollIntoView({behavior:"smooth",block:"start"})}
function closeDetail(){state.selected=null;$("#detailPanel").classList.add("hidden")}
function processGroupHtml(s,values){
 return `<div class="process-group"><div class="process-group-head"><span>${escapeHtml(s.title)}</span><span>${escapeHtml(s.note)}</span></div><div class="process-group-body">${s.keys.map(k=>{const f=FIELD_DEFS.find(x=>x.key===k);return `<div class="process-field"><span>${escapeHtml(f.label)}</span><strong>${f.key==="paisDestino"?countryVisualHtml(values[k]):escapeHtml(displayFieldValue(f,values[k]))}</strong></div>`}).join("")}</div></div>`;
}
function renderDetail(r){
 const d=deadlineStatus(r),c=currentStage(r),tip=timingTooltips(r,c,d);
 $("#detailDays").title=tip.process;$("#detailDeadline").title=tip.due;$("#deadlineNotice").title=tip.due;
 $("#detailPj").textContent=r.pj||"Sem PJ";$("#detailMaterial").textContent=r.nomeMaterial||"—";
 $("#detailAlert").className=`alert-dot ${d.css}`;$("#detailStatus").className=`status-pill ${d.css}`;
 $("#detailStatus").textContent=d.label;$("#detailDays").textContent=`${totalDays(r)} dias em processo`;
 $("#detailDeadline").textContent=d.due?`Prazo ${formatDate(d.due)}`:`Etapa ${c.label}`;
 $("#generalInfo").innerHTML=infoDl([['País destino',{html:countryVisualHtml(r.paisDestino)}],['Mês solicitado',r.mesSolicitado],['Cliente',r.siglaCliente],['Cor',r.cor],['Característica',r.caracteristicaMaterial],[r.refacoes?.length?'Fornecedor original':'Fornecedor',r.fornecedor],...(r.refacoes?.length?[[`Fornecedor da refação ${r.refacoes.length}`,currentSupplier(r)]]:[]),['Setor atual',c.sector],['Atualizado por',r.updatedBy],['Ciclos de refação',r.refacoes?.length||0]]);
 renderTimeline(r,d,c);
 $("#processInfo").innerHTML=SECTIONS.filter(s=>s.id!=="geral").map(s=>processGroupHtml(s,r)).join("")+
 (r.refacoes||[]).map((cycle,i)=>`<div class="process-refacao-title">↻ Refação ${i+1} — aberta em ${escapeHtml(formatDate(cycle.abertoEm))} · Cores: ${escapeHtml(cycleColorSummary(cycle))}</div>`+REFACAO_SECTIONS.map((s,j)=>processGroupHtml({...s,title:`${j+8}. ${s.title.replace(/^\d+\. /,"")} · Refação ${i+1}`},cycle)).join("")).join("");
 const hist=[...(r.historico||[])].reverse();
 $("#historyList").innerHTML=hist.length?hist.map(h=>{
  const changes=(h.alteracoes||[]).map(change=>`<div class="audit-diff"><div class="audit-field">${escapeHtml(change.campo||"Campo")}</div><span class="audit-before">${escapeHtml(valueText(change.antes))}</span><span class="audit-arrow">→</span><strong class="audit-after">${escapeHtml(valueText(change.depois))}</strong></div>`).join("");
  return `<div class="history-item"><strong>${escapeHtml(h.acao||"Atualização")}</strong><span>${h.data?new Date(h.data).toLocaleString("pt-BR"):"—"} · ${escapeHtml(h.usuario||"Usuário")}</span>${changes}</div>`;
 }).join(""):'<p class="history-empty">Sem histórico registrado.</p>';
}

function infoDl(items){return items.map(([k,v])=>`<dt>${escapeHtml(k)}</dt><dd>${v&&typeof v==="object"&&v.html?v.html:escapeHtml(valueText(v))}</dd>`).join("")}
function renderTimeline(r,d,current){
  const original=TIMELINE.map(stage=>({...stage,complete:stage.complete(r),start:stage.start(r),due:stage.due(r),date:timelineCompletionDate(r,stage.id)}));
  if(r.refacoes?.length)original[original.length-1].complete=true;
  const originalCurrent=r.refacoes?.length?-1:isCompleted(r)?-1:current.index;
  const groups=[timelineGroupHtml("Desenvolvimento original",original,originalCurrent,d,r)];
  (r.refacoes||[]).forEach((cycle,index)=>{
   const historical=index<r.refacoes.length-1;
   const completed=cycleEnd(cycle);
   const stages=buildCycleTimeline(cycle);
   if(historical&&!completed)stages[stages.length-1].complete=true;
   const activeIndex=!historical&&!completed?current.index:-1;
   const title=`↻ Refação ${index+1}${historical?" · histórico":completed?" · concluída":" · em andamento"} · Cores: ${cycleColorSummary(cycle)}`;
   groups.push(timelineGroupHtml(title,stages,activeIndex,d,cycle));
  });
  $("#timeline").innerHTML=groups.join("");
 const n=$("#deadlineNotice");n.className=`deadline-notice ${d.css==="late"?"late":d.css==="risk"?"risk":""}`;
 if(d.label==="Atrasado")n.textContent=`Este desenvolvimento está ${d.days} dia(s) atrasado na etapa “${current.label}”. Prazo: ${formatDate(d.due)}.`;
 else if(d.label==="Em risco")n.textContent=`A etapa “${current.label}” vence em ${d.days} dia(s), em ${formatDate(d.due)}.`;
 else if(d.label==="Concluído")n.textContent="Desenvolvimento concluído conforme decisão final do Comercial.";
 else n.textContent=d.due?`Etapa “${current.label}” dentro do prazo. Prazo atual: ${formatDate(d.due)}.`:`Etapa “${current.label}” em andamento, sem prazo explícito na planilha.`;
}

function timelineGroupHtml(title,stages,activeIndex,status,record){
 const steps=stages.map((stage,index)=>{
  const complete=!!stage.complete,active=index===activeIndex;
  const cls=complete?"complete":active?(status.css==="late"?"late":"current"):"";
  const date=complete?stage.date:active?stage.start:"";
  const stateText=date?formatDate(date):complete?"Concluído":active?"Em andamento":"Pendente";
  const fields=origemEtapa[stage.id]||[];
  const source=date?`${complete?"Conclusão registrada":"Início da etapa"}: ${dateSource(record,fields[complete?1:0])}.`:
    complete?"Etapa concluída sem data específica neste marco.":active?"Etapa atual, sem data de início informada.":"Etapa ainda pendente.";
  return `<div class="timeline-step ${cls}"><div class="timeline-dot"></div><strong>${escapeHtml(stage.label)}</strong><span tabindex="0" ${timingAttrs(source)}>${escapeHtml(stateText)}</span></div>`;
 }).join("");
 return `<div class="timeline-block"><div class="timeline-cycle-heading">${escapeHtml(title)}</div><div class="timeline">${steps}</div></div>`;
}

function timelineCompletionDate(r,id){return ({commercial:r.encaminhamentoEngenharia,engineering:r.encaminhamentoComex,"comex-out":r.dataEnvioDestino,"china-arrival":r.dataRecebimentoDestino,"china-development":r.dataFim||r.dataEnvioBrasil,return:r.dataRecebimentoBrasil,"comex-return":r.dataEncaminhamentoEngenhariaFinal,"engineering-final":r.dataEntregueComercial,"commercial-final":r.dataEntregueComercial})[id]||""}

function excelDate(value){if(value===""||value==null)return "";if(value instanceof Date&&!isNaN(value))return dateString(value);if(typeof value==="number"&&window.XLSX?.SSF){const p=XLSX.SSF.parse_date_code(value);if(p)return `${p.y}-${String(p.m).padStart(2,"0")}-${String(p.d).padStart(2,"0")}`}const s=String(value).trim();const m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);if(m){let y=Number(m[3]);if(y<100)y+=2000;return `${y}-${String(m[2]).padStart(2,"0")}-${String(m[1]).padStart(2,"0")}`}return s.match(/^\d{4}-\d{2}-\d{2}/)?.[0]||""}
function excelHeaderIndices(headers){
 const seen={};
 return FIELD_DEFS.reduce((result,f)=>{
  if(f.readonly)return result;
  const name=normalize(f.excel);if(!name)return result;
  const occurrence=seen[name]||0;seen[name]=occurrence+1;
  const matches=headers.map((cell,i)=>normalize(cell)===name?i:-1).filter(x=>x>=0);
  if(matches[occurrence]!==undefined)result[f.key]=matches[occurrence];
  return result;
 },{});
}
async function importExcel(file){
 if(state.mode==="connecting")throw new Error("Aguarde a conexão com o banco antes de importar.");
 if(!window.XLSX)throw new Error("Biblioteca Excel não carregada.");
 const wb=XLSX.read(await file.arrayBuffer(),{type:"array",cellDates:true}),ws=wb.Sheets[wb.SheetNames[0]];
 const matrix=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:""});
 const headerIndex=matrix.findIndex(row=>row.some(v=>normalize(v)==="pj #"));
 if(headerIndex<0)throw new Error('Não encontrei a linha de cabeçalho com "PJ #".');
 const headerMap=excelHeaderIndices(matrix[headerIndex]);
 const imported=matrix.slice(headerIndex+1).map(row=>{
  const r={};for(const f of FIELD_DEFS){const idx=headerMap[f.key];if(idx===undefined)continue;const v=row[idx]??"";r[f.key]=f.type==="date"?excelDate(v):String(v).trim();}return r;
 }).filter(r=>r.pj||r.nomeMaterial);
 if(!imported.length)throw new Error("Nenhum desenvolvimento válido foi encontrado.");
 const cycleByPj=new Map(),historyByPj=new Map();
 const cyclesSheet=wb.Sheets["Refacoes"];
 if(cyclesSheet){const entries=XLSX.utils.sheet_to_json(cyclesSheet,{defval:"",raw:false});for(const row of entries){const pj=String(row.PJ||"").trim(),n=Number(row.Ciclo||0);if(!pj||!n)continue;const arr=cycleByPj.get(pj)||[];arr[n-1]={id:`refacao-${n}`,numero:n,abertoEm:excelDate(row["Aberto em"]),abertoPor:row["Aberto por"]||"",...Object.fromEntries(REFACAO_KEYS.map(k=>[k,row[k]||""]))};cycleByPj.set(pj,arr);}}
 const historySheet=wb.Sheets["Historico"];
 if(historySheet){const entries=XLSX.utils.sheet_to_json(historySheet,{defval:"",raw:false});for(const row of entries){const pj=String(row.PJ||"").trim();if(!pj)continue;let diffs=[];try{diffs=JSON.parse(row.Alteracoes||"[]")}catch{}const arr=historyByPj.get(pj)||[];arr.push({data:row.Data||"",usuario:row.Usuario||"",acao:row.Acao||"Importado",alteracoes:diffs});historyByPj.set(pj,arr);}}
 const eventDate=new Date().toISOString(),changed=[];
 let protectedCount=0;
 for(const incoming of imported){
  const id=docIdFor(incoming),existing=state.records.find(r=>r.id===id)||{};
  // Importação comum não pode sobrescrever um PJ já reprovado/refeito.
  // Restauração de backup requer procedimento separado e conferência de ciclos.
  if(existing.id && ((existing.refacoes||[]).length || upper(existing.retornoComercial)==="REPROVADO" || upper(existing.statusFinal)==="REPROVADO")){
   protectedCount++;continue;
  }
  const merged={...existing,...incoming,id};
  if(cycleByPj.has(incoming.pj))merged.refacoes=cycleByPj.get(incoming.pj).filter(Boolean);
  else merged.refacoes=existing.refacoes||[];
  merged.historico=historyByPj.get(incoming.pj)||existing.historico||[];
  const edits=auditDiff(existing,merged);
  if(!edits.length&&existing.id)continue;
  merged.historico=[...merged.historico,{data:eventDate,usuario:userLabel(),acao:`Importado de ${file.name}`,alteracoes:edits}].slice(-300);
  merged.updatedBy=userLabel();merged.diasProcesso=totalDays(merged);
  changed.push(merged);
 }
 if(state.mode==="online"){
  for(let i=0;i<changed.length;i+=400){const batch=writeBatch(db);changed.slice(i,i+400).forEach(r=>{const id=r.id;const data={...r,updatedAt:serverTimestamp()};delete data.id;batch.set(doc(db,COLLECTION,id),data,{merge:true})});await batch.commit();}
 }else{for(const r of changed){r.updatedAt=eventDate;const i=state.records.findIndex(x=>x.id===r.id);if(i>=0)state.records[i]=normalizeRecord(r,r.id);else state.records.push(normalizeRecord(r,r.id));}persistLocal();refresh();}
 showToast(`${imported.length} PJ(s) lidos; ${changed.length} atualizado(s); ${protectedCount} com histórico protegido.`);
}
async function exportExcel(){
 if(!window.ExcelJS){showToast("Biblioteca de exportação indisponível. Atualize a página e tente novamente.");return;}
 try{
 filterRecords();
 const visible=state.filtered;
 const headers=["Alerta","Status","PJ #","Fornecedor(es)","País","Material / Família","Cor","Cliente","Etapa atual","Dias na etapa","Dias em processo","Previsão / Prazo","Últ. atualização"];
 const wb=new ExcelJS.Workbook();
 wb.creator="Smart Group Analytics";wb.subject="Lista de Desenvolvimentos PJ";wb.created=new Date();
 const ws=wb.addWorksheet("Lista de Desenvolvimentos",{views:[{state:"frozen",ySplit:4,showGridLines:false}]});
 ws.properties.tabColor={argb:"FF1474C9"};
 ws.columns=[{width:10},{width:16},{width:17},{width:25},{width:20},{width:28},{width:20},{width:18},{width:32},{width:15},{width:17},{width:18},{width:20}];
 ws.mergeCells("A1:M1");ws.getCell("A1").value="SMART GROUP ANALYTICS  |  LISTA DE DESENVOLVIMENTOS PJ";
 ws.mergeCells("A2:M2");ws.getCell("A2").value="COMEX PJ  •  Relatório da lista de desenvolvimentos";
 ws.mergeCells("A3:M3");ws.getCell("A3").value=`${visible.length} registro(s) exportado(s)  •  ${new Date().toLocaleString("pt-BR")}`;
 for(let column=1;column<=headers.length;column++){
  ws.getCell(1,column).fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF082650"}};
  ws.getCell(2,column).fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF0D3470"}};
  ws.getCell(3,column).fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF17477F"}};
 }
 ws.getRow(1).height=31;ws.getRow(2).height=23;ws.getRow(3).height=22;
 ws.getCell("A1").font={name:"Aptos Display",size:17,bold:true,color:{argb:"FFFFFFFF"}};
 ws.getCell("A2").font={name:"Aptos",size:11,bold:true,color:{argb:"FFEAF3FF"}};
 ws.getCell("A3").font={name:"Aptos",size:10,color:{argb:"FFD0E3FA"}};
 ["A1","A2","A3"].forEach(address=>{ws.getCell(address).alignment={vertical:"middle",horizontal:"left",indent:1}});
 const header=ws.addRow(headers);header.height=28;
 header.eachCell(cell=>{
  cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF1265A8"}};
  cell.font={name:"Aptos",size:10,bold:true,color:{argb:"FFFFFFFF"}};
  cell.alignment={vertical:"middle",horizontal:"center",wrapText:true};
  cell.border={bottom:{style:"medium",color:{argb:"FF4A9BE0"}}};
 });
 const statusStyles={late:{fill:"FFFDE4E4",font:"FFB42323"},risk:{fill:"FFFFF1D1",font:"FF946100"},ontime:{fill:"FFE3F4EA",font:"FF167447"},unplanned:{fill:"FFE7EDF5",font:"FF344863"},done:{fill:"FFE5EEFF",font:"FF1857A4"}};
 visible.forEach((record,index)=>{
  const deadline=deadlineStatus(record),stage=currentStage(record);
  const row=ws.addRow(["●",deadline.label,record.pj||"—",currentSupplier(record),record.paisDestino||"—",record.nomeMaterial||"—",record.cor||"—",record.siglaCliente||"—",`${stage.sector} · ${stage.label}`,stageDays(record),totalDays(record),deadline.due?formatDate(deadline.due):"—",updatedLabel(record)]);
  row.height=27;
  row.eachCell((cell,column)=>{
   cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:index%2?"FFF2F7FC":"FFFFFFFF"}};
   cell.font={name:"Aptos",size:10,color:{argb:"FF18324F"},bold:column===3||column===9};
   cell.alignment={vertical:"middle",horizontal:[1,10,11].includes(column)?"center":"left",wrapText:true};
   cell.border={bottom:{style:"thin",color:{argb:"FFD9E5F0"}}};
  });
  const style=statusStyles[deadline.css]||statusStyles.ontime;
  row.getCell(1).font={name:"Arial",size:15,bold:true,color:{argb:style.font}};
  row.getCell(1).alignment={vertical:"middle",horizontal:"center"};
  row.getCell(2).fill={type:"pattern",pattern:"solid",fgColor:{argb:style.fill}};
  row.getCell(2).font={name:"Aptos",size:10,bold:true,color:{argb:style.font}};
 });
 ws.autoFilter={from:{row:4,column:1},to:{row:Math.max(4,4+visible.length),column:headers.length}};
 ws.pageSetup={paperSize:ws.PaperSize?.A4||9,orientation:"landscape",fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:.25,right:.25,top:.45,bottom:.45,header:.2,footer:.2}};
 ws.headerFooter.oddFooter="&LSmart Group Analytics&R&P de &N";
 const buffer=await wb.xlsx.writeBuffer();
 const blob=new Blob([buffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
 const url=URL.createObjectURL(blob),link=document.createElement("a");
 link.href=url;link.download=`LISTA_DESENVOLVIMENTOS_PJ_${dateString(today()).replaceAll("-","")}.xlsx`;
 document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }catch(error){console.error("Falha ao exportar a Lista de Desenvolvimentos:",error);showToast(`Erro ao exportar a lista: ${error.message||error}`)}
}

function setDashboardView(view){
 const showCharts=view==="charts";
 $("#chartsView").classList.toggle("hidden",!showCharts);
 $("#listPanel").classList.toggle("hidden",showCharts);
 $("#viewChartsButton").classList.toggle("active",showCharts);
 $("#viewChartsButton").setAttribute("aria-pressed",String(showCharts));
 $("#viewListButton").classList.toggle("active",!showCharts);
 $("#viewListButton").setAttribute("aria-pressed",String(!showCharts));
 if(showCharts)closeDetail();
}

$("#pjForm").addEventListener("change",e=>{if(!e.target.closest("#reworkColors"))refreshReworkColors()});
$("#pjForm").addEventListener("click",e=>{if(e.target.closest(".remove-color-btn, .add-color-btn"))refreshReworkColors()});
$("#viewChartsButton").addEventListener("click",()=>setDashboardView("charts"));
$("#viewListButton").addEventListener("click",()=>setDashboardView("list"));

$("#newButton").addEventListener("click",()=>openModal());$("#closeModal").addEventListener("click",closeModal);$("#cancelButton").addEventListener("click",closeModal);$("#modal").addEventListener("click",e=>{if(e.target.id==="modal")closeModal()});$("#pjForm").addEventListener("submit",async e=>{
 e.preventDefault();try{
  const result=await saveRecord(formRecord(),[...document.querySelectorAll("#reworkColors input:checked")].map(el=>el.value));
  if(result.newCycle){
   // Abre imediatamente a nova passagem, sem reaproveitar dados do ciclo anterior.
   openModal({...result.next,id:result.id});
   const section=$("[data-refacao-ativa='1']");
   const supplier=section?.querySelector("[data-supplier-picker] .supplier-option-select");
   section?.scrollIntoView({block:"start",behavior:"smooth"});
   supplier?.focus({preventScroll:true});
  } else closeModal();
 }catch(err){console.error(err);showToast(`Erro ao salvar: ${err.message||err}`)}
});$("#closeDetail").addEventListener("click",closeDetail);$("#editButton").addEventListener("click",()=>state.selected&&openModal(state.selected));$("#deleteButton").addEventListener("click",async()=>{if(!state.selected)return;if(!confirm(`Excluir o desenvolvimento ${state.selected.pj||"selecionado"}?`))return;try{await removeRecord(state.selected.id);closeDetail()}catch(err){showToast(`Erro ao excluir: ${err.message||err}`)}});$("#exportButton").addEventListener("click",exportExcel);["#searchInput","#stageFilter","#deadlineFilter","#countryFilter"].forEach(sel=>$(sel).addEventListener(sel==="#searchInput"?"input":"change",()=>{filterRecords();renderTable()}));

try {
 renderForm();
 await connectData();
} catch (error) {
 console.error("COMEX PJ: falha na inicialização:", error);
 const badge = document.querySelector("#syncBadge");
 if (badge) {badge.className="sync-badge local";badge.textContent="Erro ao iniciar o COMEX PJ — consulte o console";}
 showToast("Falha ao iniciar o COMEX PJ. Informe a TI.");
}
