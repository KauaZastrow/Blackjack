
import { JogoRepository } from "./repository/jogoRepository.js";

const repository = new JogoRepository();

async function testar() {
    try {
        // 1. Criar partida
        const jogoId = await repository.criar();
        console.log("Partida criada:", jogoId);

        // 2. Adicionar dois jogadores
        const jogador1 = await repository.adicionarParticipante(
            jogoId,
            "João",
            0
        );

        const jogador2 = await repository.adicionarParticipante(
            jogoId,
            "Maria",
            1
        );

        // 3. Adicionar dealer
        const dealer = await repository.adicionarParticipante(
            jogoId,
            "Dealer",
            2,
            "aguardando",
            true
        );

        console.log("IDs:", jogador1, jogador2, dealer);

        // 4. Buscar partida
        const partida = await repository.buscarPorId(jogoId);
        console.log("Partida:", partida);

        // 5. Buscar participantes
        const participantes = await repository.buscarParticipantes(jogoId);
        console.log("Participantes:", participantes);

        // 6. Adicionar uma carta
        await repository.adicionarCarta(
            jogador1,
            { valor: "A", naipe: "Copas" },
            0
        );

        // 7. Buscar cartas
        const cartas = await repository.buscarCartas(jogador1);
        console.log("Cartas do João:", cartas);

        // 8. Atualizar participante
        await repository.atualizarParticipante(
            jogador1,
            "jogando"
        );

        // 9. Atualizar partida
        await repository.atualizarPartida(
            jogoId,
            "em_andamento",
            0
        );

        // 10. Tentar excluir partida em andamento
        const excluidaEmAndamento =
            await repository.excluirFinalizada(jogoId);

        console.log(
            "Excluída enquanto estava em andamento?",
            excluidaEmAndamento
        );

        // 11. Finalizar partida e excluir
        await repository.atualizarPartida(
            jogoId,
            "finalizado",
            null
        );

        const excluida =
            await repository.excluirFinalizada(jogoId);

        console.log("Partida excluída?", excluida);

    } catch (erro) {
        console.error("Erro no teste:", erro);
    } finally {
        process.exit();
    }
}

testar();
