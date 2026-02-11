import { Server } from "socket.io";
import { readFileSync } from "fs";
import { join } from "path";
import Papa from "papaparse";

const gameRooms = new Map();
const socketToPlayerId = new Map(); // Map socket IDs to persistent player IDs
const playerIdToSocket = new Map(); // Map persistent player IDs to socket IDs

// Load character data
let characterData = [];
try {
  const csvPath = join(process.cwd(), "src/lib/data/dudebase_crsids.csv");
  const csvText = readFileSync(csvPath, "utf-8");
  const result = Papa.parse(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
  });

  characterData = result.data.slice(0, 37).map((row, i) => ({
    id: `card_${i}`,
    imgSrc: `../src/lib/images/dudebase/${row.person_identifier}_photo.jpg`,
    text: row.display_name,
    isFlipped: false,
    isGuessing: false,
  }));
} catch (error) {
  console.error("Error loading character data:", error);
  // Fallback data
  characterData = Array.from({ length: 37 }, (_, i) => ({
    id: `card_${i}`,
    imgSrc: `../src/lib/images/dudebase/ae537_photo.jpg`,
    text: `Person ${i + 1}`,
    isFlipped: false,
    isGuessing: false,
  }));
}

// Generate a persistent player ID
function generatePlayerId() {
  return (
    "player_" +
    Math.random().toString(36).substring(2, 15) +
    Math.random().toString(36).substring(2, 15)
  );
}

// Get or create persistent player ID for a socket
function getPlayerId(socket) {
  let playerId = socketToPlayerId.get(socket.id);

  if (!playerId) {
    // Check if socket has a stored player ID in handshake query
    if (socket.handshake.query.playerId) {
      playerId = socket.handshake.query.playerId;
      // Verify this player ID isn't already in use by another socket
      const existingSocketId = playerIdToSocket.get(playerId);
      if (existingSocketId && existingSocketId !== socket.id) {
        // Player ID is in use by another socket, generate a new one
        playerId = generatePlayerId();
      }
    } else {
      // Generate new persistent player ID
      playerId = generatePlayerId();
    }

    socketToPlayerId.set(socket.id, playerId);
    playerIdToSocket.set(playerId, socket.id);
  }

  return playerId;
}

function generateGameCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function createGameRoom() {
  const gameCode = generateGameCode();
  return {
    id: gameCode,
    players: [],
    connectedPlayers: [],
    hostId: "",
    secretCharacters: {},
    gameState: {
      cards: {},
      players: [],
      hostId: "",
      status: "waiting",
      gameMode: "chat",
    },
  };
}

function assignSecretCharacters(room) {
  room.players.forEach((player) => {
    let character;

    const existingSecretCharacter = room.secretCharacters[player.id];

    if (!existingSecretCharacter) {
      // Check if player has character selection preferences
      if (room.characterSelection && room.characterSelection[player.id]) {
        const selection = room.characterSelection[player.id];

        if (selection.selection === "choose" && selection.character) {
          // Player chose a specific character
          character = characterData.find((c) => c.id === selection.character);
          if (!character) {
            // Fallback to random if chosen character not found
            const randomIndex = Math.floor(
              Math.random() * characterData.length,
            );
            character = characterData[randomIndex];
          }
        } else {
          // Random selection
          const randomIndex = Math.floor(Math.random() * characterData.length);
          character = characterData[randomIndex];
        }
      } else {
        // No preferences, use random
        const randomIndex = Math.floor(Math.random() * characterData.length);
        character = characterData[randomIndex];
      }

      room.secretCharacters[player.id] = character.id;
    }
  });
}

// Helper function to find room by persistent player ID from connectedPlayers
function findRoomByPlayerId(playerId) {
  for (const [gameCode, room] of gameRooms.entries()) {
    if (room.connectedPlayers.some((p) => p === playerId)) {
      return { gameCode, room };
    }
  }
  return null;
}

// Helper function to find room by socket ID (for backward compatibility)
function findRoomBySocketId(socketId) {
  const playerId = socketToPlayerId.get(socketId);
  if (playerId) {
    return findRoomByPlayerId(playerId);
  }
  return null;
}

function removePlayerFromRoom(playerId) {
  const existingRoomData = findRoomByPlayerId(playerId);
  if (existingRoomData) {
    // Remove player from existing game
    const { room: existingRoom } = existingRoomData;
    const playerIndex = existingRoom.connectedPlayers.findIndex(
      (p) => p === playerId,
    );
    if (playerIndex !== -1) {
      existingRoom.connectedPlayers.splice(playerIndex, 1);
      // delete existingRoom.gameState.cards[playerId];
      // delete existingRoom.secretCharacters[playerId];

      if (existingRoom.connectedPlayers.length === 0) {
        gameRooms.delete(existingRoom.id);
      }
    }
  }
}

const io = new Server(3001, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

io.on("connection", (socket) => {
  const playerId = getPlayerId(socket);
  console.log(
    "User connected:",
    socket.id,
    "with persistent player ID:",
    playerId,
  );
  console.log("Socket query params:", socket.handshake.query);

  // Create a new game room
  socket.on("createGame", ({ gameMode, characterSelection }, callback) => {
    const playerId = getPlayerId(socket);
    console.log(`Player ${playerId} creating game with mode: ${gameMode}`);
    const room = createGameRoom();

    room.hostId = playerId;
    room.gameState.hostId = playerId;
    room.gameState.players = [];
    room.gameState.gameMode = gameMode;

    // Store character selection preferences
    if (characterSelection) {
      room.characterSelection = {
        [playerId]: {
          selection: characterSelection.selection,
          character: characterSelection.character,
        },
      };
    }

    gameRooms.set(room.id, room);

    console.log(
      `Game ${room.id} created by ${playerId} with mode: ${gameMode}`,
    );
    callback({ gameCode: room.id });
  });

  // Get current game state (for players already in the game)
  socket.on("getGameState", ({ gameCode }, callback) => {
    const playerId = getPlayerId(socket);
    console.log(`Player ${playerId} requesting game state for ${gameCode}`);
    const room = gameRooms.get(gameCode);

    if (!room) {
      console.log(`Game ${gameCode} not found for getGameState`);
      callback({ error: "Game not found" });
      return;
    }

    // Check if this player is already in the room
    const existingPlayer = room.players.find((p) => p.id === playerId);
    if (!existingPlayer) {
      console.log(`Player ${playerId} not found in game ${gameCode}`);
      callback({ error: "You are not in this game" });
      return;
    }

    console.log(`Returning game state for ${playerId} in game ${gameCode}`);
    callback({
      success: true,
      player: existingPlayer,
      gameState: room.gameState,
      secretCharacter: room.secretCharacters[playerId],
    });
  });

  // Join an existing game room
  socket.on(
    "joinGame",
    ({ gameCode, playerName, characterSelection }, callback) => {
      const playerId = getPlayerId(socket);
      console.log(`Player ${playerId} trying to join game ${gameCode}`);
      console.log(
        `Socket query params for ${playerId}:`,
        socket.handshake.query,
      );

      const room = gameRooms.get(gameCode);

      if (!room) {
        console.log(`Game ${gameCode} not found`);
        callback({ error: "Game not found" });
        return;
      }

      console.log(
        `Game ${gameCode} found, current players: ${room.players.length}`,
      );
      console.log(
        `Players in room:`,
        room.players.map((p) => ({ id: p.id, name: p.name })),
      );

      // Check if this player is already in the room
      const existingPlayer = room.players.find((p) => p.id === playerId);
      // if (existingPlayer) {
      //   console.log(`Player ${playerId} is already in game ${gameCode}`);
      //   callback({ error: "You are already in this game" });
      //   return;
      // }

      if (room.connectedPlayers.length >= 2) {
        console.log(`Game ${gameCode} is full, rejecting player ${playerId}`);
        callback({ error: "Game is full" });
        return;
      }

      // -----------------------------------------------
      const player = {
        id: playerId,
        name: playerName
          ? playerName
          : `Player ${Math.floor(Math.random() * 1000)}`,
      };

      if (!existingPlayer && room.players.length < 2) {
        console.log(`Adding player ${playerId} to game ${gameCode}`);
        room.players.push(player);
        room.gameState.players = room.players;
        socket.join(room.id);

        room.gameState.cards[playerId] = [...characterData];

        // Store character selection preferences for joining player
        if (characterSelection) {
          if (!room.characterSelection) {
            room.characterSelection = {};
          }
          room.characterSelection[playerId] = {
            selection: characterSelection.selection,
            character: characterSelection.character,
          };
        }
      }

      room.connectedPlayers.push(playerId);
      // -----------------------------------------------

      // If we now have 2 players, start the game
      if (room.connectedPlayers.length === 2) {
        console.log(`Game ${gameCode} now has 2 players, starting game`);
        assignSecretCharacters(room);
        room.gameState.status = "in-progress";
        room.gameState.turn = room.gameState.turn
          ? room.gameState.turn
          : room.players[0].id; // preserve turn on reconnect

        // Notify both players about the game start
        io.to(room.id).emit("gameStarted", {
          gameState: room.gameState,
          secretCharacters: room.secretCharacters,
        });
      } else {
        console.log(
          `Player ${playerId} joined game ${gameCode}, waiting for more players`,
        );
        // Notify the host that a player joined
        io.to(room.id).emit("playerJoined", {
          player,
          gameState: room.gameState,
        });
      }

      callback({ success: true, player, gameState: room.gameState });
    },
  );

  // Handle card flip
  socket.on("flipCard", ({ cardId }) => {
    const playerId = getPlayerId(socket);
    const roomData = findRoomByPlayerId(playerId);
    if (!roomData) {
      console.error(`No room found for player ${playerId} in flipCard`);
      return;
    }

    const { room } = roomData;
    room.gameState.cards[playerId] = room.gameState.cards[playerId].map(
      (card) =>
        card.id === cardId ? { ...card, isFlipped: !card.isFlipped } : card,
    );

    console.log(`Card flipped by ${playerId} in room ${room.id}`);
    io.to(room.id).emit("cardFlipped", { cardId, gameState: room.gameState });
  });

  // Handle asking a question
  socket.on("askQuestion", ({ question }) => {
    const playerId = getPlayerId(socket);
    console.log(`Question received from ${playerId}: ${question}`);

    const roomData = findRoomByPlayerId(playerId);
    if (!roomData) {
      console.error(`No room found for player ${playerId} in askQuestion`);
      return;
    }

    const { gameCode, room } = roomData;
    console.log(`Found room ${gameCode} for player ${playerId}`);
    console.log(
      `Current turn: ${room.gameState.turn}, Player turn: ${playerId}`,
    );

    if (room.gameState.turn !== playerId) {
      console.log(
        `Not ${playerId}'s turn, current turn: ${room.gameState.turn}`,
      );
      return;
    }

    console.log(`Broadcasting question from ${playerId} to room ${room.id}`);
    io.to(room.id).emit("questionAsked", {
      question,
      gameState: room.gameState,
    });
  });

  socket.on("answerQuestion", ({ answer }) => {
    const playerId = getPlayerId(socket);
    console.log(`Answer received from ${playerId}: ${answer}`);

    const roomData = findRoomByPlayerId(playerId);
    if (!roomData) {
      console.error(`No room found for player ${playerId} in answerQuestion`);
      return;
    }

    const { room } = roomData;
    console.log(`Broadcasting answer from ${playerId} to room ${room.id}`);
    io.to(room.id).emit("questionAnswered", {
      answer,
      gameState: room.gameState,
    });
  });

  // Handle making a guess
  socket.on("makeGuess", ({ cardId }) => {
    const playerId = getPlayerId(socket);
    const roomData = findRoomByPlayerId(playerId);
    if (!roomData) {
      console.error(`No room found for player ${playerId} in makeGuess`);
      return;
    }

    const { room } = roomData;
    if (room.gameState.turn !== playerId) return;

    const opponent = room.players.find((p) => p.id !== playerId);
    if (!opponent) return;

    const opponentCharacter = room.secretCharacters[opponent.id];
    const isCorrect = cardId === opponentCharacter;

    if (isCorrect) {
      room.gameState.status = "finished";
      io.to(room.id).emit("gameEnded", {
        winner: playerId,
        gameState: room.gameState,
        secretCharacters: room.secretCharacters,
      });
    } else {
      // Switch turns if guess was wrong
      room.gameState.turn = opponent.id;
      io.to(room.id).emit("guessMade", {
        cardId,
        isCorrect,
        gameState: room.gameState,
      });
    }
  });

  // Handle disconnection
  socket.on("disconnect", () => {
    const playerId = socketToPlayerId.get(socket.id);
    console.log("User disconnected:", socket.id, "with player ID:", playerId);

    removePlayerFromRoom(playerId);

    if (playerId) {
      // Remove socket mapping but keep player in room for potential reconnection
      playerIdToSocket.delete(playerId);
      socketToPlayerId.delete(socket.id);
    }
  });

  socket.on("endTurn", () => {
    const playerId = getPlayerId(socket);
    const roomData = findRoomByPlayerId(playerId);
    if (!roomData) return;

    const { room } = roomData;
    room.gameState.turn = room.players.find((p) => p.id !== playerId).id;

    io.to(room.id).emit("endTurn", { gameState: room.gameState });
  });

  // Rematch logic
  socket.on("rematch", () => {
    const playerId = getPlayerId(socket);
    const roomData = findRoomByPlayerId(playerId);
    if (!roomData || roomData.room.connectedPlayers.length < 2) {
      socket.emit("rematchFailed", {
        error: "Both players must be present for a rematch.",
      });
      return;
    }

    const { room } = roomData;
    // Reset game state
    room.secretCharacters = {};
    room.gameState.cards = {};
    room.players.forEach((player) => {
      room.gameState.cards[player.id] = [...characterData];
    });
    room.gameState.status = "in-progress";
    room.gameState.turn = room.players[0].id;
    assignSecretCharacters(room);
    io.to(room.id).emit("gameStarted", {
      gameState: room.gameState,
      secretCharacters: room.secretCharacters,
    });
  });
});

console.log("Socket.IO dev server running on http://localhost:3001");
