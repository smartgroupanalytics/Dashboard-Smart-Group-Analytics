export const CAMPOS = Object.freeze({
  conta_corrente: "Saldo em conta corrente",
  caixa_fisico: "Caixa físico",
  a_pagar: "A pagar",
  pessoal: "Pessoal",
  rdc_automatico: "Investimento · RDC Automático",
  rdc_flexivel: "Investimento · RDC Flexível",
  rdc_progressivo: "Investimento · RDC Progressivo",
  rdc_di_30: "Investimento · RDC DI 30",
  pago_semana: "Pago na semana"
});
const LIMITE = 999999999999;
const fmt = new Intl.NumberFormat("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
const money = new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
export const formatar = n => Number.isSafeInteger(n) ? fmt.format(n/100) : "";
export const moeda = n => Number.isSafeInteger(n) ? money.format(n/100) : "Não informado";
export function centavos(txt) {
  const s = String(txt).trim();
  if (!/^-?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(s)) return null;
  const [a,b=""] = s.replace(/^-/,"").replaceAll(".","").split(",");
  const n = Number(a)*100 + Number(b.padEnd(2,"0"));
  return Number.isSafeInteger(n) && n <= LIMITE ? (s.startsWith("-") && n ? -n : n) : null;
}
const dia = /^\d{4}-\d{2}-\d{2}$/;
export function escopo(unidade, de, ate) {
  const nome = String(unidade || "").trim();
  const id = nome === "todas" ? "consolidado" : "unidade-" +
    [...new TextEncoder().encode(nome)].map(x=>x.toString(16).padStart(2,"0")).join("");
  if (!nome || id.length > 136 || !dia.test(de) || !dia.test(ate)) throw Error("Escopo do Frete inválido.");
  return {id, semana: de <= ate ? id + "__" + de + "_" + ate : null};
}
export function criarStore(F,db,auth) {
  const coll = "financeiro_frete_manual_v1";
  const ref = (scope,campo) => {
    if (!Object.hasOwn(CAMPOS,campo) || !scope) throw Error("Campo de Frete inválido.");
    return F.doc(db,coll,scope,"campos",campo);
  };
  const docs = scope => F.collection(db,coll,scope,"campos");
  const audit = (scope,campo) => F.collection(ref(scope,campo),"historico");
  return {
    async listar(scope) {
      const result = await F.getDocsFromServer(docs(scope));
      return Object.fromEntries(result.docs.filter(d=>Object.hasOwn(CAMPOS,d.id)).map(d=>[d.id,d.data()]));
    },
    async historico(scope,campo,apos=null) {
      const parts = [F.orderBy("revisao","desc"),F.limit(25)];
      if (apos) parts.splice(1,0,F.startAfter(apos));
      const result = await F.getDocsFromServer(F.query(audit(scope,campo), ...parts));
      return {itens:result.docs.map(d=>d.data()),proximo:result.size===25?result.docs.at(-1):null};
    },
    async gravar(scope,campo,valor,esperada) {
      const user=auth.currentUser;
      if (!user) throw Error("Entre no portal para salvar.");
      if (!(valor===null || (Number.isSafeInteger(valor)&& Math.abs(valor)<=LIMITE))) throw Error("Valor inválido.");
      const campoRef=ref(scope,campo), evento=F.doc(audit(scope,campo));
      return F.runTransaction(db,async tx=>{
        const atual=await tx.get(campoRef), dados=atual.exists()?atual.data():null;
        const revisao=(dados?.revisao??0), anterior=dados?.valor??null;
        if(revisao!==esperada) throw Object.assign(Error("O valor mudou em outra sessão. Recarregue este card antes de editar."),{code:"frete-conflito"});
        if(anterior===valor) return false;
        const nova={revisao:revisao+1,anterior,valor,
          acao:valor===null?"excluir":anterior===null?"incluir":"alterar",
          alteradoEm:F.serverTimestamp(),autorUid:user.uid,autorEmail:user.email||"",eventoId:evento.id};
        tx.set(campoRef,nova);
        tx.set(evento,nova);
        return true;
      });
    }
  };
}
