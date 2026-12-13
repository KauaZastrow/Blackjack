
const presencas = new Map();

export function registrarPresenca(jogoId, jogadorId, socketId) {
    if (!presencas.has(jogoId)) {
        presencas.set(jogoId, new Map());
    }

    const jogadores = presencas.get(jogoId);

    if (!jogadores.has(jogadorId)) {
        jogadores.set(jogadorId, new Set());
    }

    jogadores.get(jogadorId).add(socketId);
}

export function removerPresenca(jogoId, jogadorId, socketId) {
    const jogadores = presencas.get(jogoId);

    if (!jogadores) return;

    const sockets = jogadores.get(jogadorId);

    if (!sockets) return;

    sockets.delete(socketId);

    if (sockets.size === 0) {
        jogadores.delete(jogadorId);
    }

    if (jogadores.size === 0) {
        presencas.delete(jogoId);
    }
}

export function jogadorEstaConectado(jogoId, jogadorId) {
    return presencas.get(jogoId)?.has(jogadorId) || false;
}

export function temJogadorConectado(jogoId) {
    return (presencas.get(jogoId)?.size || 0) > 0;
}

export function listarIdsConectados(jogoId) {
    return [...(presencas.get(jogoId)?.keys() || [])];
}
