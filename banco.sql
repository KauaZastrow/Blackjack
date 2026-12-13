
DROP DATABASE IF EXISTS BlackJack;

CREATE DATABASE BlackJack;

USE BlackJack;

-- =====================================
-- TABELA: JOGOS
-- =====================================

CREATE TABLE jogos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    status_jogo VARCHAR(30) NOT NULL DEFAULT 'nao_iniciado',
    vez_atual INT DEFAULT NULL,
    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- =====================================
-- TABELA: JOGADORES
-- =====================================

CREATE TABLE jogadores (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(20) NOT NULL,
    jogo_id INT NOT NULL,
    ordem INT NOT NULL,
    status_jogador VARCHAR(30) NOT NULL,
    resultado VARCHAR(30) DEFAULT NULL,
    is_dealer BOOLEAN DEFAULT FALSE,

    FOREIGN KEY (jogo_id)
        REFERENCES jogos(id)
        ON DELETE CASCADE,

    UNIQUE (jogo_id, ordem)
);

-- =====================================
-- TABELA: CARTAS
-- =====================================

CREATE TABLE cartas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    jogador_id INT NOT NULL,
    valor VARCHAR(2) NOT NULL,
    naipe VARCHAR(20) NOT NULL,
    ordem INT NOT NULL,

    FOREIGN KEY (jogador_id)
        REFERENCES jogadores(id)
        ON DELETE CASCADE,

    UNIQUE (jogador_id, ordem)
);

-- =====================================
-- PROCEDURE: EXCLUIR PARTIDA
-- =====================================

DELIMITER //

CREATE PROCEDURE excluir_partida(IN p_jogo_id INT)
BEGIN

    IF EXISTS (
        SELECT 1
        FROM jogos
        WHERE id = p_jogo_id
          AND status_jogo IN ('finalizado', 'cancelado')
    ) THEN

        DELETE FROM jogos
        WHERE id = p_jogo_id;

    ELSE

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT =
        'Partida inexistente ou ainda em andamento.';

    END IF;

END //

DELIMITER ;