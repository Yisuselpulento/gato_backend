import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const httpServer = createServer(app);

const PORT = process.env.PORT || 5000;
const CLIENT_URL = process.env.CLIENT_URL;

const io = new Server(httpServer, {
  cors: {
    origin: CLIENT_URL,
    methods: ["GET", "POST"],
  },
});

/* ======================
   GAME STATE
====================== */
const WIN_COMBOS = [
  [0,1,2],[3,4,5],[6,7,8],
  [0,3,6],[1,4,7],[2,5,8],
  [0,4,8],[2,4,6],
];

let players = {}; // socketId -> { symbol }
let board = Array(9).fill(null);
let turn = "O";
let gameEnded = false;

/* ======================
   HELPERS
====================== */
const checkWinner = () => {
  for (const [a, b, c] of WIN_COMBOS) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  if (board.every(c => c !== null)) return "draw";
  return null;
};

const resetGame = () => {
  board = Array(9).fill(null);
  gameEnded = false;
};

const emitState = () => {
  io.emit("gameState", { board, turn, gameEnded });
};

/* ======================
   SOCKETS
====================== */
io.on("connection", (socket) => {
  console.log("🟢 Conectado:", socket.id);

  if (Object.keys(players).length >= 2) {
    socket.emit("roomFull");
    return socket.disconnect();
  }

  const usedSymbols = Object.values(players).map(p => p.symbol);
  const symbol = usedSymbols.includes("O") ? "X" : "O";
  players[socket.id] = { symbol };

  socket.emit("playerData", { symbol });
  io.emit("chat", `Jugador ${symbol} se ha conectado ✅`);
  emitState();

  socket.on("play", (index) => {
    if (
      gameEnded ||
      typeof index !== "number" ||
      index < 0 ||
      index > 8 ||
      board[index] ||
      players[socket.id]?.symbol !== turn
    ) return;

    board[index] = turn;

    const winner = checkWinner();
    if (winner) {
      gameEnded = true;
      io.emit("gameOver", { winner, board });
      return;
    }

    turn = turn === "O" ? "X" : "O";
    emitState();
  });

  socket.on("chat", (msg) => {
    if (typeof msg === "string" && msg.trim()) {
      io.emit("chat", msg.trim());
    }
  });

  socket.on("rematch", () => {
    if (!gameEnded) return;

    const symbol = players[socket.id]?.symbol;
    resetGame();
    turn = symbol; // quien pide revancha empieza
    io.emit("gameReset");
    emitState();
  });

  socket.on("disconnect", () => {
    console.log("🔴 Desconectado:", socket.id);
    const player = players[socket.id];
    delete players[socket.id];

    if (player) io.emit("chat", `Jugador ${player.symbol} se ha desconectado ❌`);
    resetGame();
    io.emit("gameReset");
  });
});

httpServer.listen(PORT, () => {
  console.log(`🔥 Server en http://localhost:${PORT}`);
});
