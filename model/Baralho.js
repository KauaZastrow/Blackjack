export class Baralho {
    constructor() {
        this.cartas = [];
        this.criarBaralho();
    }
    criarBaralho() {
        const naipes = [
            "Ouro",
            "Espada",
            "Copa",
            "Gato"
        ];

        const valores = [
            "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"
        ];

        for (const naipe of naipes) {
            for (const valor of valores) {
                this.cartas.push({
                    valor: valor,
                    naipe: naipe
                });
            }
        }
    }

    embaralhar() {
        for (let i = this.cartas.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));

            [this.cartas[i], this.cartas[j]] = [this.cartas[j], this.cartas[i]]
        }
    }

    comprarCarta(){
        if (this.cartas.length === 0){
            throw new Error(`O baralho esta vazio.`)
        }
        
        return this.cartas.pop();
    }
}