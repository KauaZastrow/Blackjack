export class Jogador {
    constructor(id, nome) {
        this.id = id;
        this.nome = nome;
        this.cartas = [];
        this.status = 'aguardando';
        this.resultado = null;
    }
    validar() {
        if (
            typeof this.nome !== "string" ||
            this.nome.trim().length === 0 ||
            this.nome.trim().length > 20
        ) {
            throw new Error(
                "O nome do jogador é obrigatório e pode conter no máximo 20 caracteres."
            );
        }
    }
}