import { io, type Socket } from "socket.io-client";
import type { GameState, Player } from "$lib/types/game";

function getSocketUrl() {
  // In development, connect to local server
  if (import.meta.env.DEV) {
    const host =
      typeof window !== "undefined" ? window.location.hostname : "localhost";
    const port = 3001;
    return `http://${host}:${port}`;
  }

  // In production, connect to deployed Socket.IO server
  // Replace this URL with your actual deployed server URL
  return "https://dudebase-socket-server.onrender.com";
}

// Generate a persistent player ID
function generatePlayerId(): string {
  return (
    "player_" +
    Math.random().toString(36).substring(2, 15) +
    Math.random().toString(36).substring(2, 15)
  );
}

// Get or create persistent player ID from localStorage
function getPersistentPlayerId(): string {
  if (typeof window === "undefined") {
    return generatePlayerId();
  }

  let playerId = localStorage.getItem("dudebase_player_id");
  if (!playerId) {
    playerId = generatePlayerId();
    localStorage.setItem("dudebase_player_id", playerId);
  }
  return playerId;
}

class GameSocket {
  private socket: Socket | null = null;
  private gameCode: string | null = null;
  private player: Player | null = null;
  private instanceId: string;
  private playerId: string;

  constructor() {
    // Create a unique instance ID for debugging
    this.instanceId = Math.random().toString(36).substring(2, 8);
    this.playerId = getPersistentPlayerId();
    console.log(
      `Creating new GameSocket instance: ${this.instanceId} with player ID: ${this.playerId}`
    );
  }

  connect() {
    console.log(`GameSocket ${this.instanceId}: Connecting to server...`);

    // Create a new socket connection with unique options
    this.socket = io(getSocketUrl(), {
      forceNew: true,
      transports: ["websocket", "polling"],
      // Add persistent player ID to query parameters
      query: {
        instanceId: this.instanceId,
        playerId: this.playerId,
        timestamp: Date.now(),
      },
    });

    this.socket.on("connect", () => {
      console.log(
        `GameSocket ${this.instanceId}: Connected to server with socket ID: ${this.socket?.id} and player ID: ${this.playerId}`
      );
    });

    this.socket.on("disconnect", () => {
      console.log(`GameSocket ${this.instanceId}: Disconnected from server`);
    });

    this.socket.on("connect_error", (error) => {
      console.error(`GameSocket ${this.instanceId}: Connection error:`, error);
    });

    // Handle player reconnection
    // this.socket.on("playerReconnected", (data) => {
    //   console.log(`GameSocket ${this.instanceId}: Player reconnected:`, data);
    // });
  }

  createGame(
    gameMode: string = "chat",
    characterSelection?: { selection: string; character: string | null }
  ): Promise<{ gameCode: string }> {
    return new Promise((resolve, reject) => {
      if (!this.socket) {
        reject(new Error("Socket not connected"));
        return;
      }

      console.log(
        `GameSocket ${this.instanceId}: Creating game with player ID: ${this.playerId}`
      );
      this.socket.emit(
        "createGame",
        { gameMode, characterSelection },
        (response: any) => {
          this.gameCode = response.gameCode;
          console.log(
            `GameSocket ${this.instanceId}: Game created: ${response.gameCode}`
          );
          resolve(response);
        }
      );
    });
  }

  joinGame(
    gameCode: string,
    playerName: string,
    characterSelection?: { selection: string; character: string | null }
  ): Promise<{ success: boolean; player: Player; gameState: GameState }> {
    return new Promise((resolve, reject) => {
      if (!this.socket) {
        reject(new Error("Socket not connected"));
        return;
      }

      console.log(
        `GameSocket ${this.instanceId}: Attempting to join game ${gameCode} with player ID: ${this.playerId}`
      );
      this.socket.emit(
        "joinGame",
        { gameCode, playerName, characterSelection },
        (response: any) => {
          if (response.error) {
            console.error(
              `GameSocket ${this.instanceId}: Failed to join game: ${response.error}`
            );
            reject(new Error(response.error));
            return;
          }
          this.gameCode = gameCode;
          this.player = response.player;
          console.log(
            `GameSocket ${this.instanceId}: Successfully joined game ${gameCode}`
          );
          resolve(response);
        }
      );
    });
  }

  getGameState(gameCode: string): Promise<{
    success: boolean;
    player: Player;
    gameState: GameState;
    secretCharacter?: string;
  }> {
    return new Promise((resolve, reject) => {
      if (!this.socket) {
        reject(new Error("Socket not connected"));
        return;
      }

      console.log(
        `GameSocket ${this.instanceId}: Getting game state for ${gameCode} with player ID: ${this.playerId}`
      );
      this.socket.emit("getGameState", { gameCode }, (response: any) => {
        if (response.error) {
          console.error(
            `GameSocket ${this.instanceId}: Failed to get game state: ${response.error}`
          );
          reject(new Error(response.error));
          return;
        }
        this.gameCode = gameCode;
        this.player = response.player;
        console.log(
          `GameSocket ${this.instanceId}: Successfully got game state for ${gameCode}`
        );
        resolve(response);
      });
    });
  }

  answerQuestion(answer: string) {
    if (!this.socket) return;
    this.socket.emit("answerQuestion", { answer });
  }

  endTurn() {
    if (!this.socket) return;
    this.socket.emit("endTurn");
  }

  flipCard(cardId: string) {
    if (!this.socket) return;
    this.socket.emit("flipCard", { cardId });
  }

  askQuestion(question: string) {
    console.log(`GameSocket ${this.instanceId}: Asking question: ${question}`);
    if (!this.socket) return;
    this.socket.emit("askQuestion", { question });
  }

  makeGuess(cardId: string) {
    if (!this.socket) return;
    this.socket.emit("makeGuess", { cardId });
  }

  onGameStarted(
    callback: (data: { gameState: GameState; secretCharacters: any }) => void
  ) {
    if (!this.socket) return;
    this.socket.on("gameStarted", callback);
  }

  onPlayerJoined(
    callback: (data: { player: Player; gameState: GameState }) => void
  ) {
    if (!this.socket) return;
    this.socket.on("playerJoined", callback);
  }

  onCardFlipped(
    callback: (data: { cardId: string; gameState: GameState }) => void
  ) {
    if (!this.socket) return;
    this.socket.on("cardFlipped", callback);
  }

  onQuestionAsked(
    callback: (data: { question: string; gameState: GameState }) => void
  ) {
    if (!this.socket) return;
    this.socket.on("questionAsked", callback);
  }

  onQuestionAnswered(
    callback: (data: { answer: string; gameState: GameState }) => void
  ) {
    if (!this.socket) return;
    this.socket.on("questionAnswered", callback);
  }

  onGuessMade(
    callback: (data: {
      cardId: string;
      isCorrect: boolean;
      gameState: GameState;
    }) => void
  ) {
    if (!this.socket) return;
    this.socket.on("guessMade", callback);
  }

  onGameEnded(
    callback: (data: {
      winner: string;
      gameState: GameState;
      secretCharacters: { [key: string]: string };
    }) => void
  ) {
    if (!this.socket) return;
    this.socket.on("gameEnded", callback);
  }

  onPlayerLeft(
    callback: (data: { playerId: string; gameState: GameState }) => void
  ) {
    if (!this.socket) return;
    this.socket.on("playerLeft", callback);
  }

  onEndTurn(callback: (data: { gameState: GameState }) => void) {
    if (!this.socket) return;
    this.socket.on("endTurn", callback);
  }

  disconnect() {
    if (this.socket) {
      console.log(`GameSocket ${this.instanceId}: Disconnecting...`);
      this.socket.disconnect();
      this.socket = null;
    }
  }

  getGameCode() {
    return this.gameCode;
  }

  getPlayer() {
    return this.player;
  }

  getPlayerId() {
    return this.playerId;
  }

  getSocketId() {
    return this.playerId;
  }

  getInstanceId() {
    return this.instanceId;
  }

  rematch() {
    if (!this.socket) return;
    this.socket.emit("rematch");
  }

  onRematchFailed(callback: (data: any) => void) {
    if (!this.socket) return;
    this.socket.on("rematchFailed", callback);
  }
}

// Create a new instance for each page load
export const gameSocket = new GameSocket();
