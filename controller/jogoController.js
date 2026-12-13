
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

import { JogoRepository } from "../repository/jogoRepository.js";
import { Jogador } from "../model/Jogador.js";
import { temJogadorConectado } from "../socket/presencaSalas.js";

const repository = new JogoRepository();
const scryptAsync = promisify(scrypt);

async function gerarHash(senha) {
    const salt = randomBytes(16).toString("hex");
    const hash = await scryptAsync(senha, salt, 64);

    return `${salt}:${hash.toString("hex")}`;
}

async function verificarSenha(senha, senhaHash) {
    const [salt, hashArmazenado] = senhaHash.split(":");
    const hashCalculado = await scryptAsync(senha, salt, 64);

    const hashOriginal = Buffer.from(hashArmazenado, "hex");

    return (
        hashOriginal.length === hashCalculado.length &&
        timingSafeEqual(hashOriginal, hashCalculado)
    );
}

export async function criarPartida(req, res) {
    try {
        const { senha } = req.body;

        if (
            typeof senha !== "string" ||
            senha.trim().length < 4 ||
            senha.length > 100
        ) {
            return res.status(400).json({
                erro: "A senha deve ter pelo menos 4 caracteres."
            });
        }

        const senhaHash = await gerarHash(senha);
        const jogoId = await repository.criar(senhaHash);

        return res.status(201).json({
            mensagem: "Sala criada com sucesso.",
            jogoId
        });

    } catch (erro) {
        console.error(erro);

        return res.status(500).json({
            erro: "Erro ao criar sala."
        });
    }
}

export async function adicionarJogador(req, res) {
    try {
        const jogoId = Number(req.params.id);
        const { nome, senha } = req.body;

        if (!Number.isInteger(jogoId) || jogoId <= 0) {
            return res.status(400).json({
                erro: "ID da sala inválido."
            });
        }

        if (typeof senha !== "string" || senha.length === 0) {
            return res.status(400).json({
                erro: "Informe a senha da sala."
            });
        }

        const jogo = await repository.buscarPorId(jogoId);

        if (!jogo) {
            return res.status(404).json({
                erro: "Sala não encontrada."
            });
        }

        if (jogo.status_jogo !== "nao_iniciado") {
            return res.status(409).json({
                erro: "Esta partida já começou e não aceita novos jogadores."
            });
        }

        if (
            !jogo.senha_hash ||
            !(await verificarSenha(senha, jogo.senha_hash))
        ) {
            return res.status(401).json({
                erro: "Senha incorreta."
            });
        }

        const jogador = new Jogador(null, nome);
        jogador.validar();

        const participantes = await repository.buscarParticipantes(jogoId);

        // Permite o primeiro jogador, que está criando a sala.
        // Depois disso, exige que pelo menos um jogador esteja conectado.
        if (
            participantes.length > 0 &&
            !temJogadorConectado(jogoId)
        ) {
            return res.status(409).json({
                erro: "Esta sala está abandonada. Crie uma nova sala."
            });
        }

        const humanos = participantes.filter(p => !p.is_dealer);

        if (humanos.length >= 4) {
            return res.status(409).json({
                erro: "A sala já está cheia."
            });
        }

        const ordem = participantes.length;

        const jogadorId = await repository.adicionarParticipante(
            jogoId,
            jogador.nome.trim(),
            ordem
        );

        return res.status(201).json({
            mensagem: "Você entrou na sala.",
            jogador: {
                id: jogadorId,
                nome: jogador.nome.trim(),
                ordem
            }
        });

    } catch (erro) {
        if (erro.message.includes("nome do jogador")) {
            return res.status(400).json({
                erro: erro.message
            });
        }

        console.error(erro);

        return res.status(500).json({
            erro: "Erro ao entrar na sala."
        });
    }
}

export async function buscarPartida(req, res) {
    try {
        const jogoId = Number(req.params.id);

        if (!Number.isInteger(jogoId) || jogoId <= 0) {
            return res.status(400).json({
                erro: "ID da sala inválido."
            });
        }

        const jogo = await repository.buscarPorId(jogoId);

        if (!jogo) {
            return res.status(404).json({
                erro: "Sala não encontrada."
            });
        }

        const participantes =
            await repository.buscarParticipantes(jogoId);

        delete jogo.senha_hash;

        return res.status(200).json({
            partida: jogo,
            participantes
        });

    } catch (erro) {
        console.error(erro);

        return res.status(500).json({
            erro: "Erro ao buscar sala."
        });
    }
}
