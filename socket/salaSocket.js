
import { JogoRepository } from "../repository/jogoRepository.js";

import {
    registrarPresenca,
    removerPresenca,
    listarIdsConectados
} from "./presencaSalas.js";

const repository = new JogoRepository();

const partidasAtivas = new Map();
const salasIniciando = new Set();

const TEMPO_TURNO = 20_000;

function embaralharBaralho() {
    const naipes = ["Ouros", "Espadas", "Copas", "Paus"];
    const valores = [
        "A", "2", "3", "4", "5", "6", "7",
        "8", "9", "10", "J", "Q", "K"
    ];

    const cartas = [];

    for (const naipe of naipes) {
        for (const valor of valores) {
            cartas.push({ valor, naipe });
        }
    }

    for (let i = cartas.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cartas[i], cartas[j]] = [cartas[j], cartas[i]];
    }

    return cartas;
}

function pontuacao(cartas) {
    let total = 0;
    let ases = 0;

    for (const carta of cartas) {
        if (carta.valor === "A") {
            total += 11;
            ases++;
        } else if (["J", "Q", "K"].includes(carta.valor)) {
            total += 10;
        } else {
            total += Number(carta.valor);
        }
    }

    while (total > 21 && ases > 0) {
        total -= 10;
        ases--;
    }

    return total;
}

function limparTemporizador(partida) {
    if (partida.timer) {
        clearTimeout(partida.timer);
        partida.timer = null;
    }

    partida.prazoTurno = null;
}

function montarEstado(partida) {
    const dealerRevelado =
        partida.status === "finalizado" ||
        partida.vezAtual === "dealer";

    return {
        jogoId: partida.jogoId,
        status: partida.status,
        vezAtual: partida.vezAtual,
        prazoTurno: partida.prazoTurno,

        jogadores: partida.jogadores.map(jogador => ({
            id: jogador.id,
            nome: jogador.nome,
            ordem: jogador.ordem,
            cartas: jogador.cartas,
            pontuacao: pontuacao(jogador.cartas),
            status: jogador.status,
            resultado: jogador.resultado
        })),

        dealer: {
            nome: "Dealer",

            cartas: partida.dealer.cartas.map((carta, indice) => {
                if (!dealerRevelado && indice === 1) {
                    return { oculta: true };
                }

                return carta;
            }),

            pontuacao: dealerRevelado
                ? pontuacao(partida.dealer.cartas)
                : null
        }
    };
}

function transmitirEstado(io, partida) {
    io.to(`jogo:${partida.jogoId}`).emit(
        "estadoPartida",
        montarEstado(partida)
    );
}

async function comprarCarta(partida, participante) {
    if (partida.baralho.length === 0) {
        throw new Error("O baralho acabou.");
    }

    const carta = partida.baralho.pop();
    participante.cartas.push(carta);

    await repository.adicionarCarta(
        participante.id,
        carta,
        participante.cartas.length - 1
    );

    if (pontuacao(participante.cartas) > 21) {
        participante.status = "estourou";

        await repository.atualizarParticipante(
            participante.id,
            "estourou",
            "derrota"
        );
    }

    return carta;
}

async function finalizarPartida(io, partida) {
    limparTemporizador(partida);

    partida.status = "finalizado";
    partida.vezAtual = null;

    const pontosDealer = pontuacao(partida.dealer.cartas);

    for (const jogador of partida.jogadores) {
        const pontosJogador = pontuacao(jogador.cartas);

        if (jogador.status === "estourou") {
            jogador.resultado = "derrota";
        } else if (
            pontosDealer > 21 ||
            pontosJogador > pontosDealer
        ) {
            jogador.resultado = "vitoria";
        } else if (pontosJogador < pontosDealer) {
            jogador.resultado = "derrota";
        } else {
            jogador.resultado = "empate";
        }

        jogador.status = "finalizado";

        await repository.atualizarParticipante(
            jogador.id,
            "finalizado",
            jogador.resultado
        );
    }

    await repository.atualizarParticipante(
        partida.dealer.id,
        "finalizado",
        null
    );

    await repository.atualizarPartida(
        partida.jogoId,
        "finalizado",
        null
    );

    // Primeiro, atualiza a mesa.
    transmitirEstado(io, partida);

    // Depois, envia os resultados para a tela de vitória.
    io.to(`jogo:${partida.jogoId}`).emit("resultadoPartida", {
        jogoId: partida.jogoId,

        dealer: {
            nome: "Dealer",
            pontuacao: pontosDealer
        },

        jogadores: partida.jogadores.map(jogador => ({
            id: jogador.id,
            nome: jogador.nome,
            pontuacao: pontuacao(jogador.cartas),
            resultado: jogador.resultado
        }))
    });

    console.log(`Partida ${partida.jogoId} finalizada.`);
}

function iniciarTemporizador(io, partida) {
    limparTemporizador(partida);

    if (
        partida.status !== "em_andamento" ||
        partida.vezAtual === "dealer"
    ) {
        return;
    }

    const jogador = partida.jogadores.find(
        p => p.id === partida.vezAtual
    );

    if (!jogador || jogador.status !== "jogando") {
        return;
    }

    partida.prazoTurno = Date.now() + TEMPO_TURNO;

    partida.timer = setTimeout(async () => {
        try {
            if (
                partida.status !== "em_andamento" ||
                partida.vezAtual !== jogador.id ||
                jogador.status !== "jogando"
            ) {
                return;
            }

            jogador.status = "tempo_esgotado";

            partida.timer = null;
            partida.prazoTurno = null;

            await repository.atualizarParticipante(
                jogador.id,
                "tempo_esgotado",
                null
            );

            io.to(`jogo:${partida.jogoId}`).emit(
                "tempoEsgotado",
                { jogadorId: jogador.id }
            );

            await avancarVez(io, partida);

        } catch (erro) {
            console.error("Erro no temporizador:", erro);
        }
    }, TEMPO_TURNO);
}

async function avancarVez(io, partida) {
    limparTemporizador(partida);

    const proximo = partida.jogadores.find(
        jogador => jogador.status === "jogando"
    );

    if (proximo) {
        partida.vezAtual = proximo.id;

        await repository.atualizarPartida(
            partida.jogoId,
            "em_andamento",
            proximo.id
        );

        iniciarTemporizador(io, partida);
        transmitirEstado(io, partida);

        return;
    }

    partida.vezAtual = "dealer";

    transmitirEstado(io, partida);

    while (pontuacao(partida.dealer.cartas) < 17) {
        await comprarCarta(partida, partida.dealer);
    }

    await finalizarPartida(io, partida);
}

async function atualizarLideranca(io, jogoId) {
    const participantes =
        await repository.buscarParticipantes(jogoId);

    const idsConectados = listarIdsConectados(jogoId);

    const conectados = participantes
        .filter(p =>
            !p.is_dealer &&
            idsConectados.includes(Number(p.id))
        )
        .sort((a, b) => a.ordem - b.ordem);

    const lider = conectados[0] || null;

    io.to(`jogo:${jogoId}`).emit("atualizarLideranca", {
        liderId: lider ? Number(lider.id) : null,
        liderNome: lider?.nome ?? null
    });

    io.to(`jogo:${jogoId}`).emit(
        "atualizarJogadores",
        conectados.map(p => ({
            id: Number(p.id),
            nome: p.nome,
            ordem: p.ordem
        }))
    );

    return lider;
}

async function iniciarRodada(io, socket, responder) {
    const jogoId = socket.data.jogoId;
    const jogadorId = socket.data.jogadorId;

    if (!jogoId || !jogadorId) {
        return responder?.({
            sucesso: false,
            erro: "Você não está em uma sala."
        });
    }

    if (salasIniciando.has(jogoId)) {
        return responder?.({
            sucesso: false,
            erro: "A partida está sendo preparada."
        });
    }

    salasIniciando.add(jogoId);

    try {
        const jogo = await repository.buscarPorId(jogoId);

        if (
            !jogo ||
            !["nao_iniciado", "finalizado"].includes(jogo.status_jogo)
        ) {
            return responder?.({
                sucesso: false,
                erro: "Esta partida não pode ser iniciada."
            });
        }

        const partidaAnterior = partidasAtivas.get(jogoId);

        if (
            partidaAnterior &&
            partidaAnterior.status !== "finalizado"
        ) {
            return responder?.({
                sucesso: false,
                erro: "Já existe uma partida em andamento."
            });
        }

        const participantes =
            await repository.buscarParticipantes(jogoId);

        const idsConectados = listarIdsConectados(jogoId);

        const humanos = participantes
            .filter(p =>
                !p.is_dealer &&
                idsConectados.includes(Number(p.id))
            )
            .sort((a, b) => a.ordem - b.ordem);

        if (humanos.length < 1 || humanos.length > 4) {
            return responder?.({
                sucesso: false,
                erro: "É necessário ter de 1 a 4 jogadores conectados."
            });
        }

        const lider = humanos[0];

        if (Number(lider.id) !== Number(jogadorId)) {
            return responder?.({
                sucesso: false,
                erro: "Somente o líder atual pode iniciar a partida."
            });
        }

        // Apaga as cartas da rodada anterior.
        await repository.limparCartasDaSala(jogoId);

        // Reutiliza os jogadores e prepara seus estados.
        await repository.reiniciarParticipantes(jogoId);

        // Reutiliza o Dealer, sem criar outro a cada rodada.
        const dealerId = await repository.criarOuBuscarDealer(jogoId);

        await repository.atualizarParticipante(
            dealerId,
            "jogando",
            null
        );

        const iniciou = await repository.iniciarPartida(jogoId);

        if (!iniciou) {
            return responder?.({
                sucesso: false,
                erro: "Não foi possível iniciar a partida."
            });
        }

        const partida = {
            jogoId,
            status: "em_andamento",
            vezAtual: Number(humanos[0].id),
            baralho: embaralharBaralho(),

            jogadores: humanos.map(jogador => ({
                id: Number(jogador.id),
                nome: jogador.nome,
                ordem: jogador.ordem,
                cartas: [],
                status: "jogando",
                resultado: null
            })),

            dealer: {
                id: Number(dealerId),
                nome: "Dealer",
                cartas: []
            },

            timer: null,
            prazoTurno: null
        };

        partidasAtivas.set(jogoId, partida);

        // Distribuição inicial: duas cartas para cada jogador e Dealer.
        for (let rodada = 0; rodada < 2; rodada++) {
            for (const jogador of partida.jogadores) {
                await comprarCarta(partida, jogador);
            }

            await comprarCarta(partida, partida.dealer);
        }

        await repository.atualizarPartida(
            jogoId,
            "em_andamento",
            partida.vezAtual
        );

        io.to(`jogo:${jogoId}`).emit("partidaIniciada", {
            jogoId,
            jogadores: partida.jogadores.map(j => ({
                id: j.id,
                nome: j.nome,
                ordem: j.ordem
            }))
        });

        iniciarTemporizador(io, partida);
        transmitirEstado(io, partida);

        responder?.({ sucesso: true });

        console.log(`Rodada da sala ${jogoId} iniciada.`);

    } catch (erro) {
        console.error("Erro ao iniciar rodada:", erro);

        responder?.({
            sucesso: false,
            erro: "Erro interno ao iniciar a partida."
        });

    } finally {
        salasIniciando.delete(jogoId);
    }
}

export function configurarSalas(io) {
    io.on("connection", socket => {
        console.log("Navegador conectado:", socket.id);

        // Entrar na sala.
        socket.on("entrarSala", async (dados, responder) => {
            try {
                const jogoId = Number(dados?.jogoId);
                const jogadorId = Number(dados?.jogadorId);

                if (
                    !Number.isInteger(jogoId) || jogoId <= 0 ||
                    !Number.isInteger(jogadorId) || jogadorId <= 0
                ) {
                    return responder?.({
                        sucesso: false,
                        erro: "Dados da sala inválidos."
                    });
                }

                const jogo = await repository.buscarPorId(jogoId);

                // Não permite entrada em partidas já iniciadas.
                if (!jogo || jogo.status_jogo !== "nao_iniciado") {
                    return responder?.({
                        sucesso: false,
                        erro: "Esta sala não aceita novas entradas."
                    });
                }

                const jogador = await repository.buscarParticipante(
                    jogoId,
                    jogadorId
                );

                if (!jogador) {
                    return responder?.({
                        sucesso: false,
                        erro: "Jogador não encontrado nesta sala."
                    });
                }

                await socket.join(`jogo:${jogoId}`);

                socket.data.jogoId = jogoId;
                socket.data.jogadorId = jogadorId;

                registrarPresenca(jogoId, jogadorId, socket.id);

                const lider = await atualizarLideranca(io, jogoId);

                responder?.({
                    sucesso: true,
                    status: jogo.status_jogo,
                    liderId: lider ? Number(lider.id) : null
                });

            } catch (erro) {
                console.error("Erro ao entrar na sala:", erro);

                responder?.({
                    sucesso: false,
                    erro: "Não foi possível entrar na sala."
                });
            }
        });

        // Iniciar primeira partida ou nova rodada.
        socket.on("iniciarPartida", responder => {
            iniciarRodada(io, socket, responder);
        });

        // Botão "Jogar novamente" usa o mesmo processo.
        socket.on("jogarNovamente", responder => {
            iniciarRodada(io, socket, responder);
        });

        // Comprar carta.
        socket.on("comprarCarta", async responder => {
            try {
                const partida = partidasAtivas.get(socket.data.jogoId);
                const jogadorId = Number(socket.data.jogadorId);

                if (!partida || partida.status !== "em_andamento") {
                    return responder?.({
                        sucesso: false,
                        erro: "Não existe uma partida em andamento."
                    });
                }

                const jogador = partida.jogadores.find(
                    p => p.id === jogadorId
                );

                if (
                    !jogador ||
                    partida.vezAtual !== jogadorId ||
                    jogador.status !== "jogando"
                ) {
                    return responder?.({
                        sucesso: false,
                        erro: "Não é a sua vez."
                    });
                }

                if (
                    !partida.prazoTurno ||
                    Date.now() >= partida.prazoTurno
                ) {
                    return responder?.({
                        sucesso: false,
                        erro: "Seu tempo acabou."
                    });
                }

                await comprarCarta(partida, jogador);

                if (jogador.status === "estourou") {
                    await avancarVez(io, partida);
                } else {
                    iniciarTemporizador(io, partida);
                    transmitirEstado(io, partida);
                }

                responder?.({ sucesso: true });

            } catch (erro) {
                console.error("Erro ao comprar carta:", erro);

                responder?.({
                    sucesso: false,
                    erro: erro.message
                });
            }
        });

        // Parar.
        socket.on("parar", async responder => {
            try {
                const partida = partidasAtivas.get(socket.data.jogoId);
                const jogadorId = Number(socket.data.jogadorId);

                if (!partida || partida.status !== "em_andamento") {
                    return responder?.({
                        sucesso: false,
                        erro: "Não existe uma partida em andamento."
                    });
                }

                const jogador = partida.jogadores.find(
                    p => p.id === jogadorId
                );

                if (
                    !jogador ||
                    partida.vezAtual !== jogadorId ||
                    jogador.status !== "jogando"
                ) {
                    return responder?.({
                        sucesso: false,
                        erro: "Não é a sua vez."
                    });
                }

                if (
                    !partida.prazoTurno ||
                    Date.now() >= partida.prazoTurno
                ) {
                    return responder?.({
                        sucesso: false,
                        erro: "Seu tempo acabou."
                    });
                }

                jogador.status = "parou";

                await repository.atualizarParticipante(
                    jogador.id,
                    "parou",
                    null
                );

                await avancarVez(io, partida);

                responder?.({ sucesso: true });

            } catch (erro) {
                console.error("Erro ao parar:", erro);

                responder?.({
                    sucesso: false,
                    erro: "Não foi possível encerrar sua vez."
                });
            }
        });

        // Desconexão e transferência de liderança.
        socket.on("disconnect", async () => {
            const jogoId = socket.data.jogoId;
            const jogadorId = socket.data.jogadorId;

            console.log("Navegador desconectado:", socket.id);

            if (!jogoId || !jogadorId) return;

            removerPresenca(jogoId, jogadorId, socket.id);

            try {
                await atualizarLideranca(io, jogoId);
            } catch (erro) {
                console.error("Erro ao atualizar liderança:", erro);
            }
        });
    });
}
