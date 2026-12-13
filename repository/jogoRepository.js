
import database from "../database/conexao.js";

export class JogoRepository {

    async criar(senhaHash) {
        const sql = `
            INSERT INTO jogos (status_jogo, vez_atual, senha_hash)
            VALUES (?, ?, ?)
        `;

        const [resultado] = await database.execute(sql, [
            "nao_iniciado",
            null,
            senhaHash
        ]);

        return resultado.insertId;
    }

    async buscarPorId(id) {
        const sql = `
            SELECT *
            FROM jogos
            WHERE id = ?
        `;

        const [resultado] = await database.execute(sql, [id]);

        return resultado[0] || null;
    }

    async adicionarParticipante(
        jogoId,
        nome,
        ordem,
        statusJogador = "aguardando",
        isDealer = false
    ) {
        const sql = `
            INSERT INTO jogadores (
                nome,
                jogo_id,
                ordem,
                status_jogador,
                is_dealer
            )
            VALUES (?, ?, ?, ?, ?)
        `;

        const [resultado] = await database.execute(sql, [
            nome,
            jogoId,
            ordem,
            statusJogador,
            isDealer
        ]);

        return resultado.insertId;
    }

    async buscarParticipantes(jogoId) {
        const sql = `
            SELECT *
            FROM jogadores
            WHERE jogo_id = ?
            ORDER BY ordem ASC
        `;

        const [resultado] = await database.execute(sql, [jogoId]);

        return resultado;
    }

    async buscarParticipante(jogoId, jogadorId) {
        const sql = `
            SELECT id, nome, jogo_id, ordem, status_jogador, is_dealer
            FROM jogadores
            WHERE jogo_id = ?
              AND id = ?
              AND is_dealer = FALSE
        `;

        const [resultado] = await database.execute(sql, [
            jogoId,
            jogadorId
        ]);

        return resultado[0] || null;
    }

    async buscarDealer(jogoId) {
        const sql = `
            SELECT *
            FROM jogadores
            WHERE jogo_id = ?
              AND is_dealer = TRUE
            LIMIT 1
        `;

        const [resultado] = await database.execute(sql, [jogoId]);

        return resultado[0] || null;
    }

    async criarOuBuscarDealer(jogoId) {
        const dealerExistente = await this.buscarDealer(jogoId);

        if (dealerExistente) {
            return dealerExistente.id;
        }

        return this.adicionarParticipante(
            jogoId,
            "Dealer",
            99,
            "jogando",
            true
        );
    }

    async buscarCartas(jogadorId) {
        const sql = `
            SELECT *
            FROM cartas
            WHERE jogador_id = ?
            ORDER BY ordem ASC
        `;

        const [resultado] = await database.execute(sql, [jogadorId]);

        return resultado;
    }

    async adicionarCarta(jogadorId, carta, ordem) {
        const sql = `
            INSERT INTO cartas (jogador_id, valor, naipe, ordem)
            VALUES (?, ?, ?, ?)
        `;

        const [resultado] = await database.execute(sql, [
            jogadorId,
            carta.valor,
            carta.naipe,
            ordem
        ]);

        return resultado.insertId;
    }

    async limparCartasDaSala(jogoId) {
        const sql = `
            DELETE cartas
            FROM cartas
            INNER JOIN jogadores
                ON cartas.jogador_id = jogadores.id
            WHERE jogadores.jogo_id = ?
        `;

        await database.execute(sql, [jogoId]);
    }

    async reiniciarParticipantes(jogoId) {
        const sql = `
            UPDATE jogadores
            SET
                status_jogador = 'jogando',
                resultado = NULL
            WHERE jogo_id = ?
              AND is_dealer = FALSE
        `;

        await database.execute(sql, [jogoId]);

        const sqlDealer = `
            UPDATE jogadores
            SET
                status_jogador = 'jogando',
                resultado = NULL
            WHERE jogo_id = ?
              AND is_dealer = TRUE
        `;

        await database.execute(sqlDealer, [jogoId]);
    }

    async iniciarPartida(jogoId) {
        const sql = `
            UPDATE jogos
            SET status_jogo = 'em_andamento',
                vez_atual = NULL
            WHERE id = ?
              AND status_jogo IN ('nao_iniciado', 'finalizado')
        `;

        const [resultado] = await database.execute(sql, [jogoId]);

        return resultado.affectedRows > 0;
    }

    async atualizarPartida(jogoId, status, vezAtual) {
        const sql = `
            UPDATE jogos
            SET status_jogo = ?,
                vez_atual = ?
            WHERE id = ?
        `;

        const [resultado] = await database.execute(sql, [
            status,
            vezAtual,
            jogoId
        ]);

        return resultado.affectedRows > 0;
    }

    async atualizarParticipante(
        jogadorId,
        status,
        resultadoJogador = null
    ) {
        const sql = `
            UPDATE jogadores
            SET status_jogador = ?,
                resultado = ?
            WHERE id = ?
        `;

        const [resultado] = await database.execute(sql, [
            status,
            resultadoJogador,
            jogadorId
        ]);

        return resultado.affectedRows > 0;
    }

    async excluirFinalizada(jogoId) {
        const sql = `
            DELETE FROM jogos
            WHERE id = ?
              AND status_jogo IN ('finalizado', 'cancelado')
        `;

        const [resultado] = await database.execute(sql, [jogoId]);

        return resultado.affectedRows > 0;
    }
}
