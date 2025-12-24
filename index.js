import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import dotenv from "dotenv";

dotenv.config();

const app = express();

const PORT = process.env.PORT || 5000;
const CLIENT_URL = process.env.CLIENT_URL || "*";

const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: CLIENT_URL,
    methods: ["GET", "POST"]
  }
});

/* ======================
   GAME STATE
====================== */
let players = {};
let board = Array(9).fill(null);
let turn = "O";
let gameEnded = false;

const WIN_COMBOS = [
  [0,1,2],[3,4,5],[6,7,8],
  [0,3,6],[1,4,7],[2,5,8],
  [0,4,8],[2,5,8],
  [0,4,8],[2,4,6]
];

const checkWinner = () => {
  for (const [a,b,c] of WIN_COMBOS) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  if (board.every(Boolean)) return "draw";
  return null;
};

const sendState = () => {
  io.emit("state", { board, turn, gameEnded });
};

/* ======================
   SOCKETS
====================== */
io.on("connection", (socket) => {
  console.log("🟢 Conectado", socket.id);

  if (Object.keys(players).length >= 2) {
    socket.emit("roomFull");
    socket.disconnect();
    return;
  }

  const symbol = Object.values(players).includes("O") ? "X" : "O";
  players[socket.id] = symbol;

  socket.emit("player", { symbol });
  sendState();

  socket.on("play", (index) => {
    if (gameEnded) return;
    if (players[socket.id] !== turn) return;
    if (board[index]) return;

    board[index] = turn;

    const winner = checkWinner();
    if (winner) {
      gameEnded = true;
      io.emit("gameOver", { winner });
      sendState();
      return;
    }

    turn = turn === "O" ? "X" : "O";
    sendState();
  });

  socket.on("rematch", () => {
    board = Array(9).fill(null);
    turn = "O";
    gameEnded = false;
    io.emit("gameReset");
    sendState();
  });

  socket.on("chat", (msg) => {
    io.emit("chat", `${players[socket.id]}: ${msg}`);
  });

  socket.on("disconnect", () => {
    console.log("🔴 Desconectado", socket.id);
    delete players[socket.id];
    board = Array(9).fill(null);
    turn = "O";
    gameEnded = false;
    io.emit("gameReset");
  });
});

httpServer.listen(PORT, () => {
  console.log(`🔥 Server en puerto ${PORT}`);
});
