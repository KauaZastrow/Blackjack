
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
import { Server } from "socket.io";

import jogoRoutes from "./routes/jogoRoutes.js";
import { configurarSalas } from "./socket/salaSocket.js";

const app = express();
const servidor = createServer(app);
const io = new Server(servidor);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.use("/jogos", jogoRoutes);

configurarSalas(io);

const PORT = process.env.PORT || 3007;

servidor.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
});
