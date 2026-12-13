import { Baralho } from "./Baralho.js";
import { Jogador } from "./Jogador.js";

export class Jogo {

    constructor() {
        this.baralho = new Baralho();
        this.jogadores = [];
        this.dealer = new Jogador(null, "Dealer");

        this.status = "nao_iniciado";
        this.vezAtual = 0;
        this.resultado = null;
    }

    adicionarJogador(nome) {

        if (this.status !== "nao_iniciado") {
            throw new Error(
                "Não é possível adicionar jogadores após o início da partida."
            );
        }

        if (this.jogadores.length >= 4) {
            throw new Error(
                "O limite máximo de 4 jogadores foi atingido."
            );
        }

        const jogador = new Jogador(null, nome);

        jogador.validar();

        this.jogadores.push(jogador);

        return jogador;
    }

    iniciar() {

        if (this.status !== "nao_iniciado") {
            throw new Error("A partida já foi iniciada.");
        }

        if (this.jogadores.length === 0) {
            throw new Error(
                "É necessário pelo menos um jogador para iniciar."
            );
        }

        this.baralho.embaralhar();

        // Distribui duas cartas para cada jogador.
        for (const jogador of this.jogadores) {

            jogador.cartas.push(this.baralho.comprarCarta());
            jogador.cartas.push(this.baralho.comprarCarta());

            jogador.status = "aguardando";
        }

        // Distribui duas cartas para o dealer.
        this.dealer.cartas.push(this.baralho.comprarCarta());
        this.dealer.cartas.push(this.baralho.comprarCarta());

        this.status = "em_andamento";
        this.vezAtual = 0;

        this.jogadores[this.vezAtual].status = "jogando";
    }

    calcularPontuacao(cartas) {

        let pontuacao = 0;
        let quantidadeAses = 0;

        for (const carta of cartas) {

            if (carta.valor === "A") {

                pontuacao += 11;
                quantidadeAses++;

            } else if (["J", "Q", "K"].includes(carta.valor)) {

                pontuacao += 10;

            } else {

                pontuacao += Number(carta.valor);

            }
        }

        // Transforma ases de 11 em 1 quando necessário.
        while (pontuacao > 21 && quantidadeAses > 0) {

            pontuacao -= 10;
            quantidadeAses--;

        }

        return pontuacao;
    }

    comprarCarta() {

        if (this.status !== "em_andamento") {
            throw new Error("A partida não está em andamento.");
        }

        const jogador = this.jogadores[this.vezAtual];

        if (!jogador || jogador.status !== "jogando") {
            throw new Error("Não existe um jogador ativo.");
        }

        const carta = this.baralho.comprarCarta();

        jogador.cartas.push(carta);

        const pontuacao = this.calcularPontuacao(jogador.cartas);

        if (pontuacao > 21) {

            jogador.status = "estourou";

            this.avancarVez();

        }

        return carta;
    }

    parar() {

        if (this.status !== "em_andamento") {
            throw new Error("A partida não está em andamento.");
        }

        const jogador = this.jogadores[this.vezAtual];

        if (!jogador || jogador.status !== "jogando") {
            throw new Error("Não existe um jogador ativo.");
        }

        jogador.status = "parou";

        this.avancarVez();
    }

    avancarVez() {

        // Procura o próximo jogador que ainda não jogou.
        for (
            let i = this.vezAtual + 1;
            i < this.jogadores.length;
            i++
        ) {

            if (this.jogadores[i].status === "aguardando") {

                this.vezAtual = i;
                this.jogadores[i].status = "jogando";

                return;
            }
        }

        // Todos os jogadores terminaram.
        this.jogarDealer();
    }

    jogarDealer() {

        this.dealer.status = "jogando";

        let pontuacao = this.calcularPontuacao(
            this.dealer.cartas
        );

        // O dealer compra até atingir pelo menos 17 pontos.
        while (pontuacao < 17) {

            const carta = this.baralho.comprarCarta();

            this.dealer.cartas.push(carta);

            pontuacao = this.calcularPontuacao(
                this.dealer.cartas
            );
        }

        if (pontuacao > 21) {
            this.dealer.status = "estourou";
        } else {
            this.dealer.status = "parou";
        }

        this.finalizar();
    }

    finalizar() {

        const pontosDealer = this.calcularPontuacao(
            this.dealer.cartas
        );

        for (const jogador of this.jogadores) {

            const pontosJogador = this.calcularPontuacao(
                jogador.cartas
            );

            if (jogador.status === "estourou") {

                jogador.resultado = "derrota";

            } else if (
                this.dealer.status === "estourou" ||
                pontosJogador > pontosDealer
            ) {

                jogador.resultado = "vitoria";

            } else if (pontosJogador < pontosDealer) {

                jogador.resultado = "derrota";

            } else {

                jogador.resultado = "empate";

            }
        }

        this.status = "finalizado";

        this.resultado = {
            pontuacaoDealer: pontosDealer,
            jogadores: this.jogadores.map(jogador => ({
                id: jogador.id,
                nome: jogador.nome,
                pontuacao: this.calcularPontuacao(jogador.cartas),
                resultado: jogador.resultado
            }))
        };
    }

}