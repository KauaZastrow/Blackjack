import express from "express";

import {
    criarPartida,
    adicionarJogador,
    buscarPartida
} from "../controller/jogoController.js";

const router = express.Router();

router.post("/", criarPartida);
router.post("/:id/jogadores", adicionarJogador);
router.get("/:id", buscarPartida);

export default router;