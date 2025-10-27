const express = require("express");
const app = express();
const http = require("http");
const ioLib = require("socket.io");
const QRCode = require("qrcode");

let PORT = 3000;

function startServer(port) {
  const server = http.createServer(app);
  const io = ioLib(server);

  app.use(express.static("public"));

  // Rooms data
  let rooms = {}; // { roomId: { players: {}, hostId, currentQuestion: 0, questions: [], topic, questionCount } }

  app.get("/", (req, res) => {
    res.sendFile(__dirname + "/public/index.html");
  });

  // Create room
  app.get("/create-room", async (req, res) => {
    const topic = req.query.topic || "General";
    const count = parseInt(req.query.count || "10", 10);

    let roomId = Math.floor(1000 + Math.random() * 9000).toString();
    rooms[roomId] = {
      players: {},
      hostId: null,
      currentQuestion: -1,
      topic,
      questionCount: count,
      questions: Array(count).fill(null).map((_, i) => ({
        text: `Question ${i+1} (${topic})`,
        options: ["Option A","Option B","Option C","Option D"],
        time: 10,
        difficulty: "easy"
      }))
    };

    const qr = await QRCode.toDataURL(`http://localhost:${PORT}/join.html?room=${roomId}`);

    res.json({ pin: roomId, qr, topic, count });
  });

  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    // Host připojen
    socket.on("host-join", ({ pin }) => {
      const room = rooms[pin];
      if (!room) return;
      room.hostId = socket.id;
      socket.join(pin);
      console.log(`✅ Host joined room ${pin}`);
    });

    // Hráč se připojí
    socket.on("join-room", ({ roomId, name }) => {
      const room = rooms[roomId];
      if (!room) return;
      room.players[socket.id] = { name, score: 0 };
      socket.join(roomId);
      io.to(roomId).emit("players-update", Object.values(room.players));
      console.log(`Player ${name} joined room ${roomId}`);
    });

    // Host posílá další otázku
    socket.on("host-next", ({ pin }) => {
      const room = rooms[pin];
      if (!room) return;

      room.currentQuestion++;
      const qIndex = room.currentQuestion;
      const question = room.questions[qIndex];

      if (!question) {
        io.to(pin).emit("quiz-finished", Object.values(room.players));
        return;
      }

      io.to(pin).emit("question", { index: qIndex, ...question });
    });

    // Hráč odpoví
    socket.on("answer", ({ roomId, correct, points }) => {
      const room = rooms[roomId];
      if (!room || !room.players[socket.id]) return;
      if (correct) room.players[socket.id].score += points;
      io.to(roomId).emit("players-update", Object.values(room.players));
    });

    // Odpojení
    socket.on("disconnect", () => {
      for (let pin in rooms) {
        if (rooms[pin].players[socket.id]) {
          delete rooms[pin].players[socket.id];
          io.to(pin).emit("players-update", Object.values(rooms[pin].players));
        }
        if (rooms[pin].hostId === socket.id) {
          rooms[pin].hostId = null;
          console.log(`Host of room ${pin} disconnected`);
        }
      }
      console.log("User disconnected:", socket.id);
    });
  });

  server.listen(port, "0.0.0.0", () => {
  console.log(`✅ Server running on http://192.168.68.114:${port}`);
});

  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.log(`⚠️ Port ${port} je obsazený, zkouším port ${port + 1}`);
      startServer(port + 1);
    } else {
      console.error(err);
    }
  });
}

startServer(PORT);