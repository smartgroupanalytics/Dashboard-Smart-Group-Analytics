"use strict";

/* Aba Bancos e painel de detalhes. */

const CHAVE_SALDOS_DISPONIVEIS =
    "smart_financeiro_saldos_disponiveis_v1";

let bancoDetalheAtual = null;
const saldosDisponiveisAtuais = new Map();
const saldosInvestimentosAtuais = new Map();

/*
 * Card independente solicitado para dinheiro em caixa.
 * Ele reutiliza a mesma gravação/histórico dos bancos, mas não pertence à
 * lista de contas bancárias e nunca participa do total consolidado do topo.
 */
const BANCO_SALDO_CAIXA_MANUAL = Object.freeze({
    id: "saldo-caixa-manual",
    nome: "SALDO CAIXA",
    sigla: "CX",
    cor: "#1683ff",
    saldoCaixaIndependente: true,
    totalRecebido: 0,
    totalPago: 0,
    emAberto: 0,
    emAtraso: 0
});

/*
 * Contas patrimoniais que podem ter saldos manuais e investimentos mesmo
 * sem lançamentos no relatório do período. Os IDs abaixo são os IDs antigos
 * usados pelo Firestore/localStorage — NÃO mudar ou recriar históricos.
 * Bradesco mantém seu saldo manual original; o painel de investimento separado
 * do projeto original existe apenas para os dois Sicoob.
 */
/* Contas sempre disponíveis, inclusive sem movimento no relatório. */
const CONTAS_FINANCEIRAS_FIXAS = Object.freeze([
    "Banco do Brasil",
    "Sicoob Vale Sul",
    "Sicoob MaxiCrédito",
    "Itaú",
    "Bradesco"
]);

/* Quatro bancos exibidos automaticamente. Bradesco e saldo caixa
 * permanecem cadastrados e são opcionais pelo filtro Banco / Conta. */
const BANCOS_EXIBICAO_PADRAO = Object.freeze([
    "banco-do-brasil",
    "sicoob-vale-sul",
    "sicoob-maxicredito",
    "itau"
]);

let bancosUltimaGrade = null;

function completarBancosComContasManuais(bancos = []) {
    const mapa = new Map();
    // Consolidar pelo ID estável evita repetir o saldo manual quando o
    // relatório usa grafias distintas para o mesmo banco.
    (Array.isArray(bancos) ? bancos : []).forEach((banco) => {
        const idOriginal = obterChaveBancoSaldo(banco);
        // No cadastro da Smart Group, o local de cobrança "SICOOB" é o
        // Sicoob Vale Sul. Não usar o ID genérico "sicoob" para buscar
        // saldos no Firebase: o histórico correto é "sicoob-vale-sul".
        const id = idOriginal === "sicoob" ? "sicoob-vale-sul" : idOriginal;
        if (!id) return;
        const bancoCanonico = id !== idOriginal
            ? { ...banco, ...identificarLocalCobranca("Sicoob Vale Sul"), id, nome: "Sicoob Vale Sul" }
            : banco;
        const existente = mapa.get(id);
        if (!existente) {
            mapa.set(id, { ...bancoCanonico });
            return;
        }
        ["totalRecebido", "totalPago", "emAberto", "emAtraso"].forEach((chave) => {
            existente[chave] = Number(existente[chave] || 0) + Number(banco[chave] || 0);
        });
        existente.saldo = Number(existente.totalRecebido || 0) - Number(existente.totalPago || 0);
    });

    CONTAS_FINANCEIRAS_FIXAS.forEach((nome) => {
        const identidade = identificarLocalCobranca(nome);
        if (mapa.has(identidade.id)) return;
        mapa.set(identidade.id, {
            id: identidade.id,
            nome,
            logo: identidade.logo,
            sigla: identidade.sigla,
            cor: identidade.cor,
            saldo: 0,
            totalRecebido: 0,
            totalPago: 0,
            emAberto: 0,
            emAtraso: 0
        });
    });

    return [...mapa.values()];
}

/*
 * A aba Bancos possui sua própria exibição padrão. O filtro Banco / Conta
 * continua selecionando todos os lançamentos até que o usuário o altere;
 * isso preserva os KPIs e as demais abas do Financeiro.
 * Os quatro bancos principais permanecem visíveis; outros, incluindo
 * Bradesco e Saldo Caixa, só aparecem após a seleção no filtro.
 */
function bancosVisiveisComContasManuais(bancos = []) {
    const completos = completarBancosComContasManuais(bancos);
    const porId = new Map(completos.map((banco) => [obterChaveBancoSaldo(banco), banco]));
    const principais = BANCOS_EXIBICAO_PADRAO.map((id) => porId.get(id)).filter(Boolean);

    if (typeof filtroBancos === "undefined" || !filtroBancos.exibicaoPersonalizada) {
        return principais;
    }

    const selecionados = filtroBancos.selecionadas;
    const extras = completos.filter((banco) => {
        const id = obterChaveBancoSaldo(banco);
        return !BANCOS_EXIBICAO_PADRAO.includes(id) && selecionados.has(id);
    });
    return [...principais, ...extras];
}

function configurarPainelBanco() {
    configurarModalSaldoCaixa();

    const painel =
        document.getElementById("painelBanco");

    const overlay =
        document.getElementById("bancoOverlay");

    const btnFechar =
        document.getElementById("btnFecharBanco");

    if (!painel || !overlay || !btnFechar) {
        return;
    }

    function fecharPainelBanco() {
        painel.classList.remove("aberto");
        overlay.classList.remove("ativo");

        painel.setAttribute(
            "aria-hidden",
            "true"
        );

        document.body.style.overflow = "";
    }

    btnFechar.addEventListener(
        "click",
        fecharPainelBanco
    );

    overlay.addEventListener(
        "click",
        fecharPainelBanco
    );

    document.addEventListener("keydown", (evento) => {
        if (evento.key === "Escape") {
            fecharPainelBanco();
        }
    });

    const btnSalvar =
        document.getElementById("btnSalvarSaldoDisponivel");

    const btnLimpar =
        document.getElementById("btnLimparSaldoDisponivel");

    const inputSaldo =
        document.getElementById("inputSaldoDisponivel");

    document.getElementById("btnSalvarSaldoInvestimento")
        ?.addEventListener("click", salvarSaldoInvestimentoAtual);
    document.getElementById("btnLimparSaldoInvestimento")
        ?.addEventListener("click", limparSaldoInvestimentoAtual);
    document.getElementById("inputSaldoInvestimento")
        ?.addEventListener("keydown", (evento) => {
            if (evento.key === "Enter") {
                evento.preventDefault();
                salvarSaldoInvestimentoAtual();
            }
        });

    if (btnSalvar) {
        btnSalvar.addEventListener("click", salvarSaldoDisponivelAtual);
    }

    if (btnLimpar) {
        btnLimpar.addEventListener("click", limparSaldoDisponivelAtual);
    }

    if (inputSaldo) {
        inputSaldo.addEventListener("keydown", (evento) => {
            if (evento.key === "Enter") {
                evento.preventDefault();
                salvarSaldoDisponivelAtual();
            }
        });
    }
}

function configurarModalSaldoCaixa() {
    const card = document.querySelector(".kpi-ticket");
    const overlay = document.getElementById("modalSaldoCaixaOverlay");
    const modal = document.getElementById("modalSaldoCaixa");
    const btnFechar = document.getElementById("btnFecharModalSaldoCaixa");

    if (!card || !overlay || !modal || !btnFechar) {
        return;
    }

    let focoAnterior = null;

    const abrir = () => {
        focoAnterior = document.activeElement;
        overlay.classList.add("ativo");
        overlay.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
        btnFechar.focus();
    };

    const fechar = () => {
        if (!overlay.classList.contains("ativo")) {
            return;
        }

        overlay.classList.remove("ativo");
        overlay.setAttribute("aria-hidden", "true");
        document.body.style.overflow = "";

        if (focoAnterior && typeof focoAnterior.focus === "function") {
            focoAnterior.focus();
        }
    };

    card.addEventListener("click", abrir);
    card.addEventListener("keydown", (evento) => {
        if (evento.key !== "Enter" && evento.key !== " ") {
            return;
        }

        evento.preventDefault();
        abrir();
    });

    btnFechar.addEventListener("click", fechar);
    overlay.addEventListener("click", fechar);

    document.addEventListener("keydown", (evento) => {
        if (evento.key === "Escape") {
            fechar();
        }
    });
}

function abrirDetalhesBanco(banco) {
    const painel =
        document.getElementById("painelBanco");

    const overlay =
        document.getElementById("bancoOverlay");

    if (!painel || !overlay) {
        return;
    }

    bancoDetalheAtual = banco;

    preencherTexto(
        "detalheBancoNome",
        banco.nome
    );

    preencherTexto(
        "detalheBancoDescricao",
        banco.saldoCaixaIndependente
            ? "Valor de caixa informado manualmente"
            : "Movimentações consolidadas do banco"
    );


    preencherTexto("detalheBancoSaldo", formatarMoeda(saldosDisponiveisAtuais.get(obterChaveBancoSaldo(banco)) || 0));

    preencherTexto(
        "detalheBancoRecebido",
        formatarMoeda(banco.totalRecebido)
    );

    preencherTexto(
        "detalheBancoPago",
        formatarMoeda(banco.totalPago)
    );

    preencherTexto(
        "detalheBancoAberto",
        formatarMoeda(banco.emAberto)
    );

    preencherTexto(
        "detalheBancoAtraso",
        formatarMoeda(banco.emAtraso)
    );

    const logo =
        document.getElementById("detalheBancoLogo");

    if (logo) {
        logo.innerHTML = criarLogoBanco(banco, "grande");
    }

    atualizarPainelSaldoDisponivel(banco);
    atualizarPainelSaldoInvestimento(banco);

    painel.classList.add("aberto");
    overlay.classList.add("ativo");

    painel.setAttribute(
        "aria-hidden",
        "false"
    );

    document.body.style.overflow = "hidden";
}

function saldoCaixaManualExibidoNoFiltro() {
    return typeof filtroBancos !== "undefined" &&
        filtroBancos.exibicaoPersonalizada === true &&
        filtroBancos.selecionadas.has(BANCO_SALDO_CAIXA_MANUAL.id);
}

function renderizarBancos(listaBancos = bancosFinanceiros) {
    const bancosExibidos = bancosVisiveisComContasManuais(listaBancos);
    bancosUltimaGrade = bancosExibidos;
    const grade =
        document.getElementById("gradeBancos");

    const saldoTotal =
        document.getElementById("saldoBancarioTotal");

    const quantidade =
        document.getElementById("quantidadeContas");

    preencherTexto(
        "descricaoBancosExibicao",
        bancosExibidos.length === BANCOS_EXIBICAO_PADRAO.length && !saldoCaixaManualExibidoNoFiltro()
            ? "Exibindo os 4 bancos principais. Para incluir Bradesco, Saldo Caixa ou outros, use Filtros → Banco / Conta."
            : `Exibindo ${bancosExibidos.length} bancos${saldoCaixaManualExibidoNoFiltro() ? " + Saldo Caixa" : ""}. Para alterar os adicionais, use Filtros → Banco / Conta.`
    );

    if (!grade) {
        return;
    }

    grade.innerHTML = "";

    bancosExibidos.forEach((banco) => {
        const card =
            document.createElement("button");

        card.type = "button";
        card.className = "card-banco";

        card.innerHTML = `
            <div class="card-banco-topo">
                <div class="banco-identidade">
                    <div class="banco-logo">
                        ${criarLogoBanco(banco)}
                    </div>

                    <div>
                        <h3>${escaparHtml(banco.nome)}</h3>
                        <p>Movimentações consolidadas</p>
                    </div>
                </div>

                <i class="fa-solid fa-chevron-right card-banco-seta"></i>
            </div>


            <div class="banco-saldo">
                <span>Saldo caixa</span>
                <strong data-saldo-banco="${escaparHtml(obterChaveBancoSaldo(banco))}">${formatarMoeda(saldosDisponiveisAtuais.get(obterChaveBancoSaldo(banco)) || 0)}</strong>
            </div>

            <div class="banco-rodape">
                <span>
                    <i class="fa-solid fa-arrow-trend-up"></i>
                    Recebido: ${formatarMoeda(banco.totalRecebido)}
                </span>
                ${bancoPossuiInvestimento(banco) ? `
                <span class="banco-rodape-investimento">
                    <i class="fa-solid fa-chart-line"></i>
                    Investimento: <strong data-investimento-banco="${escaparHtml(obterChaveBancoSaldo(banco))}">${formatarMoeda(saldosInvestimentosAtuais.get(obterChaveBancoSaldo(banco)) || 0)}</strong>
                </span>` : ""}
            </div>
        `;

        card.addEventListener("click", () => {
            abrirDetalhesBanco(banco);
        });

        grade.appendChild(card);
    });

    // Conta de caixa permanece disponível, mas não aparece na abertura.
    // O saldo histórico continua salvo no mesmo ID no Firebase.
    if (saldoCaixaManualExibidoNoFiltro()) {
        grade.appendChild(criarCardSaldoCaixaManual());
    }

    const soma =
        bancosExibidos.reduce(
            (total, banco) => {
                const chave = obterChaveBancoSaldo(banco);
                const saldoCaixa = Number(
                    saldosDisponiveisAtuais.get(chave) || 0
                );
                const saldoInvestimento = Number(
                    saldosInvestimentosAtuais.get(chave) || 0
                );

                return total + saldoCaixa + saldoInvestimento;
            },
            0
        );

    if (saldoTotal) {
        saldoTotal.textContent =
            formatarMoeda(soma);
    }

    if (quantidade) {
        quantidade.textContent =
            `${bancosExibidos.length} bancos exibidos`;
    }

    carregarSaldosDisponiveisGerais(bancosExibidos);
}

async function carregarSaldosDisponiveisGerais(listaBancos = bancosFinanceiros) {
    const bancosParaCarregar = [
        ...listaBancos,
        BANCO_SALDO_CAIXA_MANUAL
    ];

    await Promise.all(bancosParaCarregar.map(async (banco) => {
        const chaveBanco = obterChaveBancoSaldo(banco);

        try {
            const registros = await obterSaldosBanco(banco);
            const ultimo = registros[registros.length - 1];
            saldosDisponiveisAtuais.set(
                chaveBanco,
                Number(ultimo?.valor || 0)
            );
        } catch (erro) {
            console.warn("Saldo caixa não carregado:", banco.nome, erro);
        }

        if (
            banco.saldoCaixaIndependente ||
            !bancoPossuiInvestimento(banco)
        ) {
            saldosInvestimentosAtuais.delete(chaveBanco);
            return;
        }

        try {
            const registrosInvestimento =
                await obterSaldosBanco(
                    bancoInvestimentoVirtual(banco)
                );

            const ultimoInvestimento =
                registrosInvestimento[
                    registrosInvestimento.length - 1
                ];

            saldosInvestimentosAtuais.set(
                chaveBanco,
                Number(ultimoInvestimento?.valor || 0)
            );
        } catch (erro) {
            saldosInvestimentosAtuais.set(chaveBanco, 0);
            console.warn(
                "Saldo de investimento não carregado:",
                banco.nome,
                erro
            );
        }
    }));

    bancosParaCarregar.forEach((banco) => {
        document.querySelectorAll(
            `[data-saldo-banco="${obterChaveBancoSaldo(banco)}"]`
        ).forEach((el) => {
            el.textContent = formatarMoeda(
                saldosDisponiveisAtuais.get(
                    obterChaveBancoSaldo(banco)
                ) || 0
            );
        });
    });

    bancosParaCarregar.forEach((banco) => {
        document.querySelectorAll(
            `[data-investimento-banco="${obterChaveBancoSaldo(banco)}"]`
        ).forEach((el) => {
            el.textContent = formatarMoeda(
                saldosInvestimentosAtuais.get(obterChaveBancoSaldo(banco)) || 0
            );
        });
    });

    atualizarSaldoDisponivelGeral(listaBancos);
}

function criarCardSaldoCaixaManual() {
    const banco = BANCO_SALDO_CAIXA_MANUAL;
    const chave = obterChaveBancoSaldo(banco);
    const card = document.createElement("button");

    card.type = "button";
    card.className = "card-banco card-saldo-caixa-manual";
    card.setAttribute(
        "aria-label",
        "Abrir SALDO CAIXA para informar o valor manualmente"
    );

    card.innerHTML = `
        <div class="card-banco-topo">
            <div class="banco-identidade">
                <div class="banco-logo">
                    ${criarLogoBanco(banco)}
                </div>

                <div>
                    <h3>SALDO CAIXA</h3>
                    <p>Valor informado manualmente</p>
                </div>
            </div>

            <i class="fa-solid fa-chevron-right card-banco-seta"></i>
        </div>

        <div class="banco-saldo">
            <span>Saldo caixa</span>
            <strong data-saldo-banco="${escaparHtml(chave)}">${formatarMoeda(
                saldosDisponiveisAtuais.get(chave) || 0
            )}</strong>
        </div>

        <div class="banco-rodape">
            <span>
                <i class="fa-solid fa-pen-to-square"></i>
                Clique para digitar o saldo
            </span>
        </div>
    `;

    card.addEventListener("click", () => {
        abrirDetalhesBanco(banco);
    });

    return card;
}

function obterSaldoCaixaTotalSelecionado(listaBancos) {
    const selecionados =
        typeof bancosSelecionadosNoFiltro === "function"
            ? bancosSelecionadosNoFiltro()
            : null;

    const base = Array.isArray(listaBancos)
        ? listaBancos
        : bancosFinanceiros.filter(
            (banco) =>
                !selecionados ||
                !selecionados.size ||
                selecionados.has(banco.id)
        );

    return base.reduce((soma, banco) => {
        const chave = obterChaveBancoSaldo(banco);
        const saldoCaixa = Number(saldosDisponiveisAtuais.get(chave) || 0);
        const saldoInvestimento = Number(saldosInvestimentosAtuais.get(chave) || 0);
        return soma + saldoCaixa + saldoInvestimento;
    }, 0);
}

function atualizarSaldoDisponivelGeral(listaBancos) {
    const selecionados =
        typeof bancosSelecionadosNoFiltro === "function"
            ? bancosSelecionadosNoFiltro()
            : null;

    const base = Array.isArray(listaBancos)
        ? listaBancos
        : bancosFinanceiros.filter(
            (banco) =>
                !selecionados ||
                selecionados.has(banco.id)
        );

    const totalCaixa = base.reduce(
        (soma, banco) =>
            soma + Number(
                saldosDisponiveisAtuais.get(
                    obterChaveBancoSaldo(banco)
                ) || 0
            ),
        0
    );

    const totalInvestimentos = base.reduce(
        (soma, banco) =>
            soma + Number(
                saldosInvestimentosAtuais.get(
                    obterChaveBancoSaldo(banco)
                ) || 0
            ),
        0
    );

    const total = obterSaldoCaixaTotalSelecionado(base);

    preencherTexto(
        "quantidadeContas",
        `${base.length} banco${base.length === 1 ? "" : "s"} exibido${base.length === 1 ? "" : "s"}${totalInvestimentos > 0 ? " + investimentos" : ""}`
    );

    preencherTexto(
        "tooltipSaldoBancos",
        formatarMoeda(totalCaixa)
    );

    preencherTexto(
        "tooltipSaldoInvestimentos",
        formatarMoeda(totalInvestimentos)
    );

    preencherTexto(
        "tooltipSaldoTotal",
        formatarMoeda(total)
    );

    preencherTexto(
        "modalSaldoBancos",
        formatarMoeda(totalCaixa)
    );

    preencherTexto(
        "modalSaldoInvestimentos",
        formatarMoeda(totalInvestimentos)
    );

    preencherTexto(
        "modalSaldoTotal",
        formatarMoeda(total)
    );

    preencherTexto(
        "kpiSaldoDisponivelGeral",
        formatarMoeda(total)
    );

    preencherTexto(
        "saldoBancarioTotal",
        formatarMoeda(total)
    );

    preencherTexto(
        "legendaSaldoDisponivelGeral",
        totalInvestimentos > 0
            ? `${base.length} banco${base.length === 1 ? "" : "s"} selecionado${base.length === 1 ? "" : "s"} • inclui ${formatarMoeda(totalInvestimentos)} em investimentos`
            : `${base.length} banco${base.length === 1 ? "" : "s"} selecionado${base.length === 1 ? "" : "s"}`
    );
}

function criarLogoBanco(banco, tamanho = "normal") {
    if (banco.saldoCaixaIndependente) {
        return `
            <span class="logo-caixa-manual ${tamanho === "grande" ? "logo-caixa-manual-grande" : ""}">
                <i class="fa-solid fa-cash-register"></i>
            </span>
        `;
    }

    const classe =
        tamanho === "grande"
            ? "logo-banco-imagem logo-banco-imagem-grande"
            : "logo-banco-imagem";

    const sigla =
        escaparHtml(banco.sigla || "BK");

    const cor =
        escaparHtml(banco.cor || "#1683ff");

    const caminho =
        escaparHtml(banco.logo || "");

    return `
        <img
            src="${caminho}"
            alt="Logotipo ${escaparHtml(banco.nome)}"
            class="${classe}"
            onerror="
                this.style.display='none';
                this.nextElementSibling.style.display='flex';
            "
        >

        <span
            class="logo-banco-fallback"
            style="--cor-banco: ${cor};"
        >
            ${sigla}
        </span>
    `;
}

async function salvarSaldoDisponivelAtual() {
    if (!bancoDetalheAtual) {
        return;
    }

    const input =
        document.getElementById("inputSaldoDisponivel");

    if (!input) {
        return;
    }

    const valor =
        converterValorSaldoDisponivel(input.value);

    if (!Number.isFinite(valor)) {
        input.classList.add("saldo-disponivel-erro");
        input.focus();
        return;
    }

    input.classList.remove("saldo-disponivel-erro");

    const chaveBanco =
        obterChaveBancoSaldo(bancoDetalheAtual);

    const semana =
        obterSemanaSaldoDisponivel();

    if (window.financeiroSaldosFirestore?.salvarSaldoDisponivel) {
        await window.financeiroSaldosFirestore.salvarSaldoDisponivel({
            bancoId: chaveBanco,
            bancoNome: bancoDetalheAtual.nome,
            semana: semana.chave,
            rotuloSemana: semana.rotulo,
            valor
        });

        await atualizarPainelSaldoDisponivel(bancoDetalheAtual);
        await carregarSaldosDisponiveisGerais(bancosUltimaGrade ?? bancosVisiveisComContasManuais(bancosFinanceiros));
        return;
    }

    salvarSaldoDisponivelLocal(
        chaveBanco,
        semana,
        valor
    );

    await atualizarPainelSaldoDisponivel(bancoDetalheAtual);
    await carregarSaldosDisponiveisGerais(bancosUltimaGrade ?? bancosVisiveisComContasManuais(bancosFinanceiros));
}

async function limparSaldoDisponivelAtual() {
    if (!bancoDetalheAtual) {
        return;
    }

    const confirmar =
        window.confirm(
            "Deseja limpar o saldo disponível desta semana para este banco?"
        );

    if (!confirmar) {
        return;
    }

    const chaveBanco =
        obterChaveBancoSaldo(bancoDetalheAtual);

    const semana =
        obterSemanaSaldoDisponivel();

    try {
        if (window.financeiroSaldosFirestore?.excluirSaldoDisponivel) {
            await window.financeiroSaldosFirestore.excluirSaldoDisponivel(
                chaveBanco,
                semana.chave
            );
        } else {
            excluirSaldoDisponivelLocal(chaveBanco, semana.chave);
        }

        await atualizarPainelSaldoDisponivel(bancoDetalheAtual);
        await carregarSaldosDisponiveisGerais(bancosUltimaGrade ?? bancosVisiveisComContasManuais(bancosFinanceiros));
    } catch (erro) {
        const comparativo =
            document.getElementById("saldoDisponivelComparativo");

        if (comparativo) {
            comparativo.className = "saldo-disponivel-comparativo negativo";
            comparativo.textContent =
                "Não foi possível limpar o saldo no Firebase.";
        }
    }
}

function salvarSaldoDisponivelLocal(chaveBanco, semana, valor) {
    const saldos =
        carregarSaldosDisponiveisLocais();

    const registrosBanco =
        saldos[chaveBanco] || [];

    const indiceSemana =
        registrosBanco.findIndex((registro) => registro.semana === semana.chave);

    const registro = {
        semana: semana.chave,
        rotuloSemana: semana.rotulo,
        valor,
        dataRegistro: new Date().toISOString()
    };

    if (indiceSemana >= 0) {
        registrosBanco[indiceSemana] = registro;
    } else {
        registrosBanco.push(registro);
    }

    saldos[chaveBanco] =
        registrosBanco
            .sort((a, b) => a.semana.localeCompare(b.semana))
            .slice(-12);

    localStorage.setItem(CHAVE_SALDOS_DISPONIVEIS, JSON.stringify(saldos));
}

function excluirSaldoDisponivelLocal(chaveBanco, semanaChave) {
    const saldos =
        carregarSaldosDisponiveisLocais();

    saldos[chaveBanco] =
        (saldos[chaveBanco] || []).filter((registro) => {
            return registro.semana !== semanaChave;
        });

    localStorage.setItem(CHAVE_SALDOS_DISPONIVEIS, JSON.stringify(saldos));
}

async function atualizarPainelSaldoDisponivel(banco) {
    const input =
        document.getElementById("inputSaldoDisponivel");

    const saldoAtual =
        document.getElementById("saldoDisponivelAtual");

    const semanaAtual =
        document.getElementById("saldoDisponivelSemana");

    const comparativo =
        document.getElementById("saldoDisponivelComparativo");

    const historico =
        document.getElementById("saldoDisponivelHistorico");

    if (!input || !saldoAtual || !semanaAtual || !comparativo || !historico) {
        return;
    }

    const semana =
        obterSemanaSaldoDisponivel();

    let registros = [];

    try {
        registros = await obterSaldosBanco(banco);
    } catch (erro) {
        comparativo.className = "saldo-disponivel-comparativo negativo";
        comparativo.textContent =
            "Não foi possível carregar o saldo compartilhado do Firebase.";
        historico.innerHTML = "";
        return;
    }

    const registroAtual =
        registros.find((registro) => registro.semana === semana.chave);

    const registrosAnteriores =
        registros.filter((registro) => registro.semana < semana.chave);

    const anterior =
        registrosAnteriores[registrosAnteriores.length - 1];

    semanaAtual.textContent = registroAtual
        ? `Registrado em ${formatarDataSaldo(registroAtual)}`
        : semana.rotulo;

    input.value =
        registroAtual
            ? formatarValorParaInputSaldo(registroAtual.valor)
            : "";

    saldoAtual.textContent =
        registroAtual
            ? formatarMoeda(registroAtual.valor)
            : "R$ 0,00";
    saldosDisponiveisAtuais.set(obterChaveBancoSaldo(banco), Number(registroAtual?.valor || registros[registros.length - 1]?.valor || 0));
    preencherTexto("detalheBancoSaldo", formatarMoeda(saldosDisponiveisAtuais.get(obterChaveBancoSaldo(banco)) || 0));

    if (!registroAtual) {
        comparativo.className = "saldo-disponivel-comparativo";
        comparativo.textContent =
            "Salve o saldo desta semana para iniciar o histórico.";
    } else if (!anterior) {
        comparativo.className = "saldo-disponivel-comparativo neutro";
        comparativo.textContent =
            "Saldo salvo. Na próxima semana o painel mostrará a comparação.";
    } else {
        const diferenca =
            registroAtual.valor - anterior.valor;

        const percentual =
            anterior.valor !== 0
                ? (diferenca / Math.abs(anterior.valor)) * 100
                : 0;

        comparativo.className =
            `saldo-disponivel-comparativo ${diferenca >= 0 ? "positivo" : "negativo"}`;

        comparativo.innerHTML = `
            <span>Comparado com ${formatarDataSaldo(anterior)}</span>
            <strong>${formatarMoeda(diferenca)}</strong>
            <small>${diferenca >= 0 ? "+" : ""}${percentual.toFixed(2).replace(".", ",")}%</small>
        `;
    }

    historico.innerHTML =
        registros.length
            ? registros
                .slice()
                .reverse()
                .map((registro) => `
                    <div class="saldo-disponivel-linha">
                        <span>${formatarDataSaldo(registro)}</span>
                        <strong>${formatarMoeda(registro.valor)}</strong>
                    </div>
                `)
                .join("")
            : "";
}

function bancoPossuiInvestimento(banco) {
    return ["sicoob-maxicredito", "sicoob-vale-sul"].includes(obterChaveBancoSaldo(banco));
}

function bancoTemEditorInvestimento(banco) {
    return bancoPossuiInvestimento(banco) || obterChaveBancoSaldo(banco) === "banco-do-brasil";
}

function bancoInvestimentoVirtual(banco) {
    if (obterChaveBancoSaldo(banco) === "banco-do-brasil") {
        return { id: "banco-do-brasil__cdb-di", nome: "Banco do Brasil - CDB DI" };
    }
    return { id: `${obterChaveBancoSaldo(banco)}__investimento`, nome: `${banco.nome} - Investimento` };
}

async function atualizarPainelSaldoInvestimento(banco) {
    const card = document.getElementById("saldoInvestimentoCard");
    if (!card) return;
    card.hidden = !bancoTemEditorInvestimento(banco);
    if (card.hidden) return;
    const virtual = bancoInvestimentoVirtual(banco);
    preencherTexto("afTituloInvestimento", virtual.id === "banco-do-brasil__cdb-di" ? "Investimento · CDB DI" : "Saldo de investimento");
    let registros = [];
    try { registros = await obterSaldosBanco(virtual); } catch (erro) { registros = []; }
    preencherPainelInvestimento(registros);
}

function preencherPainelInvestimento(registros) {
    const semana = obterSemanaSaldoDisponivel();
    const atual = registros.find((r) => r.semana === semana.chave);
    const anteriores = registros.filter((r) => r.semana < semana.chave);
    const anterior = anteriores[anteriores.length - 1];
    const input = document.getElementById("inputSaldoInvestimento");
    if (input) input.value = atual ? formatarValorParaInputSaldo(atual.valor) : "";
    preencherTexto("saldoInvestimentoAtual", formatarMoeda(atual?.valor || 0));
    preencherTexto(
        "saldoInvestimentoSemana",
        atual ? `Registrado em ${formatarDataSaldo(atual)}` : "Sem registro"
    );
    const comparativo = document.getElementById("saldoInvestimentoComparativo");
    if (comparativo) {
        comparativo.className = "saldo-disponivel-comparativo";
        if (!atual) comparativo.textContent = "Salve o saldo desta semana para iniciar o histórico.";
        else if (!anterior) comparativo.textContent = "Saldo salvo. Na próxima semana o painel mostrará a comparação.";
        else {
            const diferenca = atual.valor - anterior.valor;
            comparativo.className += ` ${diferenca >= 0 ? "positivo" : "negativo"}`;
            comparativo.innerHTML = `<span>Comparado com ${formatarDataSaldo(anterior)}</span><strong>${formatarMoeda(diferenca)}</strong>`;
        }
    }
    const historico = document.getElementById("saldoInvestimentoHistorico");
    if (historico) historico.innerHTML = registros.slice().reverse().map((r) => `<div class="saldo-disponivel-linha"><span>${formatarDataSaldo(r)}</span><strong>${formatarMoeda(r.valor)}</strong></div>`).join("");
}

async function salvarSaldoInvestimentoAtual() {
    if (!bancoDetalheAtual || !bancoTemEditorInvestimento(bancoDetalheAtual)) return;
    const input = document.getElementById("inputSaldoInvestimento");
    const valor = converterValorSaldoDisponivel(input?.value);
    if (!Number.isFinite(valor)) { input?.classList.add("saldo-disponivel-erro"); input?.focus(); return; }
    input.classList.remove("saldo-disponivel-erro");
    const virtual = bancoInvestimentoVirtual(bancoDetalheAtual);
    const semana = obterSemanaSaldoDisponivel();
    if (window.financeiroSaldosFirestore?.salvarSaldoDisponivel) {
        await window.financeiroSaldosFirestore.salvarSaldoDisponivel({ bancoId: virtual.id, bancoNome: virtual.nome, semana: semana.chave, rotuloSemana: semana.rotulo, valor });
    } else salvarSaldoDisponivelLocal(virtual.id, semana, valor);
    await atualizarPainelSaldoInvestimento(bancoDetalheAtual);
    await carregarSaldosDisponiveisGerais(bancosUltimaGrade ?? bancosVisiveisComContasManuais(bancosFinanceiros));
}

async function limparSaldoInvestimentoAtual() {
    if (!bancoDetalheAtual || !bancoTemEditorInvestimento(bancoDetalheAtual)) return;
    if (!window.confirm("Deseja limpar o saldo de investimento registrado?")) return;
    const virtual = bancoInvestimentoVirtual(bancoDetalheAtual);
    const semana = obterSemanaSaldoDisponivel();
    if (window.financeiroSaldosFirestore?.excluirSaldoDisponivel) await window.financeiroSaldosFirestore.excluirSaldoDisponivel(virtual.id, semana.chave);
    else excluirSaldoDisponivelLocal(virtual.id, semana.chave);
    await atualizarPainelSaldoInvestimento(bancoDetalheAtual);
    await carregarSaldosDisponiveisGerais(bancosUltimaGrade ?? bancosVisiveisComContasManuais(bancosFinanceiros));
}

function formatarDataSaldo(registro) {
    const data = registro?.dataRegistro;

    if (typeof data === "string" && data) {
        const dataConvertida = new Date(data);

        if (!Number.isNaN(dataConvertida.getTime())) {
            return dataConvertida.toLocaleDateString("pt-BR");
        }
    }

    if (data?.toDate) {
        return data.toDate().toLocaleDateString("pt-BR");
    }

    if (registro?.atualizadoEm?.toDate) {
        return registro.atualizadoEm
            .toDate()
            .toLocaleDateString("pt-BR");
    }

    return registro?.rotuloSemana || "Data não informada";
}

async function obterSaldosBanco(banco) {
    const chaveBanco =
        obterChaveBancoSaldo(banco);

    if (window.financeiroSaldosFirestore?.listarSaldosBanco) {
        return window.financeiroSaldosFirestore.listarSaldosBanco(chaveBanco);
    }

    const saldos =
        carregarSaldosDisponiveisLocais();

    return saldos[chaveBanco] || [];
}

function carregarSaldosDisponiveisLocais() {
    try {
        return JSON.parse(
            localStorage.getItem(CHAVE_SALDOS_DISPONIVEIS) || "{}"
        ) || {};
    } catch (erro) {
        return {};
    }
}

function obterChaveBancoSaldo(banco) {
    return banco.id || gerarIdentificador(banco.nome || "banco");
}

function obterSemanaSaldoDisponivel(dataBase = new Date()) {
    const data =
        new Date(
            dataBase.getFullYear(),
            dataBase.getMonth(),
            dataBase.getDate()
        );

    const diaSemana =
        data.getDay() || 7;

    data.setDate(data.getDate() + 4 - diaSemana);

    const inicioAno =
        new Date(data.getFullYear(), 0, 1);

    const semana =
        Math.ceil((((data - inicioAno) / 86400000) + 1) / 7);

    const ano =
        data.getFullYear();

    return {
        chave: `${ano}-S${String(semana).padStart(2, "0")}`,
        rotulo: `Semana ${String(semana).padStart(2, "0")}/${ano}`
    };
}

function converterValorSaldoDisponivel(valor) {
    const texto =
        String(valor || "")
            .trim()
            .replace(/\s/g, "")
            .replace(/R\$/gi, "");

    if (!texto) {
        return NaN;
    }

    const normalizado =
        texto
            .replace(/\./g, "")
            .replace(",", ".");

    const numero =
        Number(normalizado);

    return Number.isFinite(numero)
        ? numero
        : NaN;
}

function formatarValorParaInputSaldo(valor) {
    return Number(valor || 0).toLocaleString("pt-BR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}
