
const socket = io();

const paginas = document.querySelectorAll(".pagina");
const mensagem = document.getElementById("mensagem");

let nomeJogador = "";
let idSalaAtual = null;
let jogadorIdAtual = null;
let jogadoresAtuais = [];
let liderIdAtual = null;
let intervaloTemporizador = null;
let partidaFinalizada = false;

function mostrarPagina(id) {
    paginas.forEach(pagina => pagina.classList.remove("ativa"));
    document.getElementById(id).classList.add("ativa");
    mensagem.textContent = "";
}

function mostrarErro(texto) {
    mensagem.style.color = "#ff7777";
    mensagem.textContent = texto;
}

socket.on("connect", () => {
    console.log("Conectado ao servidor:", socket.id);
});

socket.on("disconnect", () => {
    console.log("Desconectado do servidor.");
});

// NOME
document.getElementById("formNome").addEventListener("submit", event => {
    event.preventDefault();

    nomeJogador = document.getElementById("nome").value.trim();

    if (!nomeJogador) {
        return mostrarErro("Digite seu nome.");
    }

    document.getElementById("nomeJogador").textContent = nomeJogador;
    mostrarPagina("paginaMenu");
});

// MENU
document.getElementById("botaoCriar").addEventListener("click", () => {
    mostrarPagina("paginaCriar");
});

document.getElementById("botaoEntrar").addEventListener("click", () => {
    mostrarPagina("paginaEntrar");
});

document.getElementById("botaoVoltar").addEventListener("click", () => {
    mostrarPagina("paginaNome");
});

document.querySelectorAll(".voltarMenu").forEach(botao => {
    botao.addEventListener("click", () => {
        mostrarPagina("paginaMenu");
    });
});

// CRIAR SALA
document.getElementById("formCriar").addEventListener("submit", async event => {
    event.preventDefault();

    const senha = document.getElementById("senhaCriar").value;

    try {
        const resposta = await fetch("/jogos", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ senha })
        });

        const dados = await resposta.json();

        if (!resposta.ok) {
            throw new Error(dados.erro || "Não foi possível criar a sala.");
        }

        idSalaAtual = dados.jogoId;

        const entrada = await entrarNaSala(idSalaAtual, senha);
        jogadorIdAtual = Number(entrada.jogador.id);

        await conectarNaSala();

        document.getElementById("idSalaCriada").textContent = idSalaAtual;
        document.getElementById("jogadorSala").textContent = nomeJogador;
        document.getElementById("senhaCriar").value = "";

        mostrarPagina("paginaSala");

    } catch (erro) {
        mostrarErro(erro.message);
    }
});

// ENTRAR EM SALA
document.getElementById("formEntrar").addEventListener("submit", async event => {
    event.preventDefault();

    const id = document.getElementById("idSala").value;
    const senha = document.getElementById("senhaEntrar").value;

    try {
        const entrada = await entrarNaSala(id, senha);

        idSalaAtual = Number(id);
        jogadorIdAtual = Number(entrada.jogador.id);

        await conectarNaSala();

        document.getElementById("senhaEntrar").value = "";
        document.getElementById("idSalaCriada").textContent = idSalaAtual;
        document.getElementById("jogadorSala").textContent = nomeJogador;

        mostrarPagina("paginaSala");

    } catch (erro) {
        mostrarErro(erro.message);
    }
});

async function entrarNaSala(id, senha) {
    const resposta = await fetch(`/jogos/${id}/jogadores`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            nome: nomeJogador,
            senha
        })
    });

    const dados = await resposta.json();

    if (!resposta.ok) {
        throw new Error(dados.erro || "Não foi possível entrar na sala.");
    }

    return dados;
}

function conectarNaSala() {
    return new Promise((resolve, reject) => {
        socket.emit("entrarSala", {
            jogoId: idSalaAtual,
            jogadorId: jogadorIdAtual
        }, resposta => {
            if (!resposta || !resposta.sucesso) {
                reject(new Error(
                    resposta?.erro || "Erro ao conectar à sala."
                ));
                return;
            }

            liderIdAtual = resposta.liderId;
            atualizarInterfaceLideranca();

            resolve();
        });
    });
}

// LISTA DE JOGADORES
socket.on("atualizarJogadores", jogadores => {
    jogadoresAtuais = jogadores;

    const lista = document.getElementById("listaJogadores");
    lista.innerHTML = "";

    jogadores.forEach(jogador => {
        const item = document.createElement("li");

        item.textContent =
            jogador.nome +
            (Number(jogador.id) === jogadorIdAtual ? " (Você)" : "");

        lista.appendChild(item);
    });

    if (jogadores.length === 0) {
        lista.innerHTML = "<li>Nenhum jogador conectado.</li>";
    }

    atualizarInterfaceLideranca();
});

// LIDERANÇA
socket.on("atualizarLideranca", dados => {
    liderIdAtual = dados.liderId === null
        ? null
        : Number(dados.liderId);

    atualizarInterfaceLideranca(dados.liderNome);
});

function atualizarInterfaceLideranca(nomeLider = null) {
    const informacao = document.getElementById("informacaoLideranca");
    const botao = document.getElementById("botaoIniciar");

    const souLider = liderIdAtual === jogadorIdAtual;

    if (informacao) {
        if (souLider) {
            informacao.textContent =
                "Você é o líder da sala e pode iniciar a partida.";
        } else if (nomeLider) {
            informacao.textContent =
                `Líder atual: ${nomeLider}. Aguardando ele iniciar.`;
        } else {
            const lider = jogadoresAtuais.find(
                jogador => Number(jogador.id) === liderIdAtual
            );

            informacao.textContent = lider
                ? `Líder atual: ${lider.nome}.`
                : "Aguardando um jogador conectado.";
        }
    }

    if (botao) {
        botao.style.display = souLider ? "block" : "none";
        botao.textContent = partidaFinalizada
            ? "Iniciar nova rodada"
            : "Iniciar partida";
    }

    atualizarBotaoResultado();
}

// INICIAR PARTIDA
document.getElementById("botaoIniciar").addEventListener("click", () => {
    solicitarInicio("iniciarPartida");
});

function solicitarInicio(evento) {
    const botao = document.getElementById("botaoIniciar");
    botao.disabled = true;

    socket.emit(evento, resposta => {
        botao.disabled = false;

        if (!resposta || !resposta.sucesso) {
            mostrarErro(resposta?.erro || "Não foi possível iniciar.");

            botao.textContent = partidaFinalizada
                ? "Iniciar nova rodada"
                : "Iniciar partida";
        }
    });
}

// PARTIDA INICIADA
socket.on("partidaIniciada", dados => {
    idSalaAtual = dados.jogoId;
    jogadoresAtuais = dados.jogadores;

    partidaFinalizada = false;

    document.getElementById("botaoIniciar").textContent =
        "Iniciar partida";

    mostrarPagina("paginaJogo");
});

// ESTADO DA PARTIDA
socket.on("estadoPartida", estado => {
    // O resultado tem sua própria tela.
    if (estado.status === "finalizado") {
        return;
    }

    partidaFinalizada = false;

    mostrarPagina("paginaJogo");
    renderizarPartida(estado);
});

// CARTAS
function criarCartaElemento(carta) {
    const elemento = document.createElement("div");
    elemento.className = "carta";

    if (carta.oculta) {
        elemento.classList.add("cartaOculta");
        elemento.textContent = "?";
        return elemento;
    }

    const simbolos = {
        Ouros: "♦",
        Espadas: "♠",
        Copas: "♥",
        Paus: "♣"
    };

    const simbolo = simbolos[carta.naipe] || carta.naipe;

    if (carta.naipe === "Ouros" || carta.naipe === "Copas") {
        elemento.classList.add("cartaVermelha");
    }

    const valor = document.createElement("span");
    valor.className = "valorCarta";
    valor.textContent = carta.valor;

    const naipe = document.createElement("span");
    naipe.className = "naipeCarta";
    naipe.textContent = simbolo;

    elemento.append(valor, naipe);

    return elemento;
}

function renderizarCartas(container, cartas) {
    container.innerHTML = "";

    cartas.forEach(carta => {
        container.appendChild(criarCartaElemento(carta));
    });
}

// RENDERIZAR MESA
function renderizarPartida(estado) {
    document.getElementById("idSalaJogo").textContent = estado.jogoId;

    // Dealer
    renderizarCartas(
        document.getElementById("cartasDealer"),
        estado.dealer.cartas
    );

    document.getElementById("pontuacaoDealer").textContent =
        estado.dealer.pontuacao === null
            ? "Pontuação: escondida"
            : `Pontuação: ${estado.dealer.pontuacao}`;

    // Jogadores
    const assentos = document.getElementById("assentosJogadores");
    assentos.innerHTML = "";

    estado.jogadores.forEach(jogador => {
        const assento = document.createElement("div");
        assento.className = "assento";

        if (Number(jogador.id) === jogadorIdAtual) {
            assento.classList.add("voce");
        }

        if (Number(estado.vezAtual) === Number(jogador.id)) {
            assento.classList.add("jogadorAtivo");
        }

        const titulo = document.createElement("h3");
        titulo.textContent =
            Number(jogador.id) === jogadorIdAtual
                ? `${jogador.nome} (Você)`
                : jogador.nome;

        const cartas = document.createElement("div");
        cartas.className = "cartasMesa";

        renderizarCartas(cartas, jogador.cartas);

        const pontos = document.createElement("p");
        pontos.className = "pontuacaoJogador";
        pontos.textContent = `Pontos: ${jogador.pontuacao}`;

        const status = document.createElement("p");
        status.className = "statusJogador";

        const resultados = {
            vitoria: "Vitória",
            derrota: "Derrota",
            empate: "Empate"
        };

        const estados = {
            estourou: "Estourou!",
            parou: "Parou",
            tempo_esgotado: "Tempo esgotado",
            jogando: "Jogando",
            finalizado: "Finalizado"
        };

        status.textContent = jogador.resultado
            ? resultados[jogador.resultado]
            : (estados[jogador.status] || jogador.status);

        assento.append(titulo, cartas, pontos, status);
        assentos.appendChild(assento);
    });

    // Controles
    const minhaVez =
        Number(estado.vezAtual) === jogadorIdAtual &&
        estado.status === "em_andamento";

    const botoes = document.getElementById("botoesJogo");
    botoes.style.display = minhaVez ? "flex" : "none";

    const estadoTexto = document.getElementById("estadoPartida");

    if (estado.vezAtual === "dealer") {
        estadoTexto.textContent = "Vez do Dealer...";
    } else if (minhaVez) {
        estadoTexto.textContent = "É a sua vez! Escolha uma ação.";
    } else {
        const jogadorDaVez = estado.jogadores.find(
            jogador => Number(jogador.id) === Number(estado.vezAtual)
        );

        estadoTexto.textContent = jogadorDaVez
            ? `Vez de ${jogadorDaVez.nome}. Aguarde.`
            : "Aguardando...";
    }

    atualizarContagemRegressiva(estado.prazoTurno);
}

// TEMPORIZADOR
function atualizarContagemRegressiva(prazo) {
    const elemento = document.getElementById("temporizadorTurno");

    if (intervaloTemporizador) {
        clearInterval(intervaloTemporizador);
        intervaloTemporizador = null;
    }

    if (!prazo) {
        elemento.textContent = "";
        return;
    }

    function atualizar() {
        const restante = Math.max(
            0,
            Math.ceil((prazo - Date.now()) / 1000)
        );

        elemento.textContent =
            `Tempo para decidir: ${restante} segundos`;

        if (restante <= 0 && intervaloTemporizador) {
            clearInterval(intervaloTemporizador);
            intervaloTemporizador = null;
        }
    }

    atualizar();

    intervaloTemporizador = setInterval(atualizar, 250);
}

// COMPRAR CARTA
document.getElementById("botaoComprar").addEventListener("click", () => {
    socket.emit("comprarCarta", resposta => {
        if (!resposta || !resposta.sucesso) {
            mostrarErro(resposta?.erro || "Não foi possível comprar.");
        }
    });
});

// PARAR
document.getElementById("botaoParar").addEventListener("click", () => {
    socket.emit("parar", resposta => {
        if (!resposta || !resposta.sucesso) {
            mostrarErro(resposta?.erro || "Não foi possível parar.");
        }
    });
});

// RESULTADO DA PARTIDA
socket.on("resultadoPartida", dados => {
    partidaFinalizada = true;

    if (intervaloTemporizador) {
        clearInterval(intervaloTemporizador);
        intervaloTemporizador = null;
    }

    document.getElementById("temporizadorTurno").textContent = "";
    document.getElementById("botoesJogo").style.display = "none";

    mostrarResultado(dados);
    mostrarPagina("paginaResultado");

    atualizarInterfaceLideranca();
});

function mostrarResultado(dados) {
    const titulo = document.getElementById("tituloResultado");
    const mensagemVencedor = document.getElementById("mensagemVencedor");
    const lista = document.getElementById("listaResultados");

    lista.innerHTML = "";

    const meuResultado = dados.jogadores.find(
        jogador => Number(jogador.id) === jogadorIdAtual
    );

    const vencedores = dados.jogadores.filter(
        jogador => jogador.resultado === "vitoria"
    );

    if (meuResultado?.resultado === "vitoria") {
        titulo.textContent = "VOCÊ VENCEU!";
        mensagemVencedor.textContent = "Parabéns! Você ganhou do Dealer!";
    } else if (meuResultado?.resultado === "empate") {
        titulo.textContent = "EMPATE!";
        mensagemVencedor.textContent = "Você empatou com o Dealer.";
    } else {
        titulo.textContent = "FIM DE JOGO";

        if (vencedores.length > 0) {
            const nomes = vencedores.map(j => j.nome).join(", ");
            mensagemVencedor.textContent =
                `Vencedor(es): ${nomes}`;
        } else {
            mensagemVencedor.textContent = "O Dealer venceu esta rodada.";
        }
    }

    // Resultado de cada jogador.
    dados.jogadores.forEach(jogador => {
        const linha = document.createElement("div");
        linha.className = "resultadoJogador";

        if (jogador.resultado === "vitoria") {
            linha.classList.add("vencedor");
        } else if (jogador.resultado === "derrota") {
            linha.classList.add("derrotado");
        }

        const nome = document.createElement("span");
        nome.textContent =
            jogador.nome +
            (Number(jogador.id) === jogadorIdAtual ? " (Você)" : "");

        const resultado = document.createElement("span");

        const nomesResultados = {
            vitoria: "Vitória",
            derrota: "Derrota",
            empate: "Empate"
        };

        resultado.textContent = nomesResultados[jogador.resultado];

        const pontos = document.createElement("span");
        pontos.className = "pontos";
        pontos.textContent = `${jogador.pontuacao} pontos`;

        linha.append(nome, resultado, pontos);
        lista.appendChild(linha);
    });

    // Resultado do Dealer.
    const linhaDealer = document.createElement("div");
    linhaDealer.className = "resultadoJogador";

    const nomeDealer = document.createElement("span");
    nomeDealer.textContent = "Dealer";

    const resultadoDealer = document.createElement("span");
    resultadoDealer.textContent =
        vencedores.length > 0 ? "Derrotado" : "Vencedor";

    const pontosDealer = document.createElement("span");
    pontosDealer.className = "pontos";
    pontosDealer.textContent = `${dados.dealer.pontuacao} pontos`;

    linhaDealer.append(nomeDealer, resultadoDealer, pontosDealer);
    lista.appendChild(linhaDealer);
}

// ATUALIZAR BOTÃO DE REVANCHE CONFORME A LIDERANÇA
function atualizarBotaoResultado() {
    const botao = document.getElementById("botaoJogarNovamente");

    if (!botao) return;

    const souLider = liderIdAtual === jogadorIdAtual;

    botao.disabled = !souLider;
    botao.textContent = souLider
        ? "Jogar novamente"
        : "Aguardando o líder iniciar";
}

// JOGAR NOVAMENTE
document.getElementById("botaoJogarNovamente").addEventListener("click", () => {
    const botao = document.getElementById("botaoJogarNovamente");

    if (liderIdAtual !== jogadorIdAtual) {
        return mostrarErro("Somente o líder pode iniciar a revanche.");
    }

    botao.disabled = true;
    botao.textContent = "Preparando nova rodada...";

    socket.emit("jogarNovamente", resposta => {
        if (!resposta || !resposta.sucesso) {
            mostrarErro(resposta?.erro || "Não foi possível iniciar a revanche.");
            atualizarBotaoResultado();
        }
    });
});

// VOLTAR PARA A SALA
document.getElementById("botaoVoltarSala").addEventListener("click", () => {
    mostrarPagina("paginaSala");
    atualizarInterfaceLideranca();
});

// COPIAR ID
document.getElementById("botaoCopiar").addEventListener("click", async () => {
    try {
        await navigator.clipboard.writeText(String(idSalaAtual));

        mensagem.style.color = "#75d69b";
        mensagem.textContent = "ID copiado!";

    } catch {
        mostrarErro("Não foi possível copiar o ID.");
    }
});
