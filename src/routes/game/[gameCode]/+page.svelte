<script lang="ts">
  import { onMount, onDestroy } from "svelte";
  import { page } from "$app/stores";
  import { goto } from "$app/navigation";
  import { gameSocket } from "$lib/client/socket";
  import Card from "$lib/components/Card.svelte";
  import { SendHorizontal, Copy } from "lucide-svelte";
  import type { GameState, Player, CardData } from "$lib/types/game";
  import { Toaster, createToaster } from "@skeletonlabs/skeleton-svelte";

  const toaster = createToaster();

  export let data: { gameCode: string };

  let gameState: GameState | null = null;
  let player: Player | null = null;
  let isMyTurn = false;

  let isGuessing = false;
  let guessMade = false;

  let awaitingQuestionResponse = false;
  let awaitingQuestion = true;
  let questionResponseReceived = false;
  let awaitingOpponentEndTurn = false;

  let questionAsked: string = "";
  let questionResponse: string = "";

  let error = "";
  let gameStatus = "connecting";
  let secretCharacter: string | null = null;
  let secretCharacters: { [key: string]: string } = {};
  let currentGameMode: string = "chat";

  $: gameCode = $page.params.gameCode;

  const setDefaults = () => {
    isGuessing = false;
    guessMade = false;

    awaitingQuestionResponse = false;
    awaitingQuestion = true;
    questionResponseReceived = false;
    awaitingOpponentEndTurn = false;

    questionAsked = "";
    questionResponse = "";
  };

  onMount(async () => {
    // Get game state
    try {
      const stateResult = await gameSocket.getGameState(gameCode);
      player = stateResult.player;
      gameState = stateResult.gameState;
      if (stateResult.secretCharacter) {
        secretCharacter = stateResult.secretCharacter;
      }
      gameStatus = gameState.status === "in-progress" ? "playing" : "waiting";
      isMyTurn = gameState?.turn === player?.id;
      currentGameMode = gameState?.gameMode || "chat";
      setDefaults();
    } catch (stateErr) {
      console.error("Failed to get game state:", stateErr);
      error = "Failed to get game state";
      gameStatus = "error";
    }

    // Set up event listeners
    gameSocket.onGameStarted((data) => {
      gameState = data.gameState;
      secretCharacter = data.secretCharacters[player?.id || ""];
      gameStatus = "playing";
      isMyTurn = gameState?.turn === player?.id;
      currentGameMode = gameState?.gameMode || "chat";
    });

    gameSocket.onPlayerJoined((data) => {
      gameState = data.gameState;
      // If we don't have a player yet, set it from the game state
      if (!player && gameState.players.length > 0) {
        // Find our player in the game state
        const ourPlayer = gameState.players.find(
          (p) => p.id === gameSocket.getSocketId()
        );
        if (ourPlayer) {
          player = ourPlayer;
        }
      }
    });

    gameSocket.onCardFlipped((data) => {
      gameState = data.gameState;
    });

    gameSocket.onQuestionAnswered((data) => {
      gameState = data.gameState;
      if (isMyTurn) {
        questionResponseReceived = true;
        awaitingQuestionResponse = false;
        questionResponse = data.answer;
      }
    });

    gameSocket.onQuestionAsked((data) => {
      gameState = data.gameState;
      if (!isMyTurn) {
        questionAsked = data.question;
        awaitingQuestion = false;
      }
    });

    gameSocket.onGuessMade((data) => {
      gameState = data.gameState;
      guessMade = true;
      let message = data.isCorrect
        ? ""
        : isMyTurn
          ? "You guessed incorrectly"
          : "Opponent guessed incorrectly";
      toaster.warning({
        title: message,
      });
      isMyTurn = gameState?.turn === player?.id;

      setDefaults();
    });

    gameSocket.onGameEnded((data) => {
      gameState = data.gameState;
      gameStatus = "finished";
      secretCharacters = data.secretCharacters;
    });

    gameSocket.onPlayerLeft((data) => {
      gameState = data.gameState;
      if (gameState?.players.length === 0) {
        gameStatus = "error";
        error = "Other player left the game";
      }
    });

    gameSocket.onEndTurn((data) => {
      gameState = data.gameState;
      isMyTurn = gameState?.turn === player?.id;

      setDefaults();
    });

    if (typeof gameSocket.onRematchFailed === "function") {
      gameSocket.onRematchFailed((data: { error?: string }) => {
        toaster.error({ title: data?.error || "Rematch failed" });
      });
    }
  });

  onDestroy(() => {
    gameSocket.disconnect();
  });

  function handleCardClick(cardId: string) {
    if (!gameState || !isMyTurn) return;

    if (isGuessing) {
      // Make a guess
      gameSocket.makeGuess(cardId);
      isGuessing = false;
    } else {
      // Flip the card
      gameSocket.flipCard(cardId);
    }
  }

  function handleGuessButtonClick() {
    if (!isMyTurn) return;
    isGuessing = !isGuessing;
  }

  function askQuestion(question: string) {
    if (!isMyTurn || isGuessing) return;

    if (question.length === 0) {
      toaster.error({ title: "Please enter a question" });
      return;
    }

    awaitingQuestionResponse = true;
    gameSocket.askQuestion(question);
  }

  function goBackToLobby() {
    goto("/lobby");
  }

  function handleAnswerButtonClick(answer: string) {
    questionResponse = answer;
    gameSocket.answerQuestion(answer);
    awaitingOpponentEndTurn = true;
  }

  function endTurn() {
    gameSocket.endTurn();
  }

  function requestRematch(): void {
    if (typeof gameSocket.rematch === "function") {
      gameSocket.rematch();
    }
  }

  function copyGameCode() {
    navigator.clipboard.writeText(gameCode);
    toaster.success({ title: "Game code copied to clipboard" });
  }
</script>

<svelte:head>
  <title>Guess Who - Game {gameCode}</title>
</svelte:head>

<Toaster {toaster} />

<div class="container mx-auto px-4 py-8">
  <!-- Game Header -->
  <div class="flex justify-between items-center mb-6">
    <div>
      <h1 class="text-3xl font-bold">Dudebase Guess Who</h1>
      <div class="flex flex-row">
        <p class="text-gray-600">
          Game Code: <span class="font-mono font-bold">{gameCode}</span>
        </p>
        <button class="ml-1" on:click={() => copyGameCode()}>
          <Copy size={16} class="text-gray-600" />
        </button>
      </div>
    </div>
    <button class="btn preset-glass-secondary" on:click={goBackToLobby}>
      Back to Lobby
    </button>
  </div>

  <!-- Game Status -->
  {#if gameStatus === "connecting"}
    <div class="text-center py-8">
      <div class="loading loading-spinner loading-lg"></div>
      <p class="mt-4">Connecting to game...</p>
    </div>
  {:else if gameStatus === "error"}
    <div class="alert alert-error space-x-2">
      <span>{error}</span>
      <button class="btn preset-glass-secondary" on:click={goBackToLobby}
        >Go Back</button
      >
    </div>
  {:else if gameStatus === "waiting"}
    <div class="text-center py-8">
      <div class="loading loading-spinner loading-lg"></div>
      <p class="my-4">Waiting for another player to join...</p>
      <p class="text-sm text-gray-600">Share the game code:</p>
      <div class="border border-gray-600 rounded-md p-2 inline-flex m-1">
        <span class="font-mono font-bold text-gray-600 text-4xl">
          {gameCode}
        </span>
        <button class="ml-2" on:click={() => copyGameCode()}>
          <Copy size={25} class="text-gray-600" />
        </button>
      </div>
    </div>
  {:else if gameStatus === "playing" && gameState}
    <!-- Game Info -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
      <div class="card p-4">
        <h3 class="font-semibold mb-2">Players</h3>
        {#each gameState.players as p}
          <div class="flex items-center gap-4">
            <span>{p.name}</span>
            {#if p.id === gameState.hostId}
              <span
                class="inline-flex items-center rounded-md preset-glass-tertiary px-2 py-0.5 text-xs font-medium"
                >Host</span
              >
            {/if}
          </div>
        {/each}
      </div>

      <div class="card p-4">
        <h3 class="font-semibold mb-2">Your Character</h3>
        {#if secretCharacter}
          {@const card = gameState.cards[player?.id || ""].find(
            (c) => c.id === secretCharacter
          )}
          {#if card}
            <div class="flex items-center gap-2">
              <img
                src={card.imgSrc}
                alt={card.text}
                class="max-w-8 max-h-9 object-contain rounded"
              />
              <span>{card.text}</span>
            </div>
          {/if}
        {/if}
      </div>

      <div class="card p-4">
        <h3 class="font-semibold mb-2">Game Status</h3>
        <!-- <p>Status: <span class="badge badge-info">{gameState.status}</span></p> -->
        {#if isMyTurn}
          <p class="text-success font-semibold">Your turn!</p>
        {:else}
          <p class="text-warning">Opponent's turn</p>
        {/if}
      </div>
    </div>

    <!-- Game Board -->
    <div class="grid grid-cols-8 md:grid-cols-8 lg:grid-cols-8 gap-2 mb-6">
      {#each gameState.cards[player?.id || ""] as card (card.id)}
        <Card
          id={card.id}
          onClick={handleCardClick}
          imgSrc={card.imgSrc}
          isFlipped={card.isFlipped}
          text={card.text}
          {isGuessing}
        />
      {/each}
    </div>

    <div class="flex justify-center gap-4 mb-4">
      {#if isMyTurn}
        <button
          type="button"
          class="btn btn-lg {isGuessing
            ? 'preset-glass-primary'
            : 'preset-glass-secondary'}"
          on:click={handleGuessButtonClick}
        >
          {isGuessing ? "Cancel Guess" : "Make a Guess"}
        </button>
      {:else if !isMyTurn && awaitingQuestion}{/if}
    </div>

    <!-- Game Controls -->
    {#if currentGameMode === "chat"}
      <!-- Chatbox -->
      {#if isMyTurn && !awaitingQuestionResponse && !questionResponseReceived}
        <div class="input-group grid-cols-[1fr_auto]">
          <input
            id="questionInput"
            bind:value={questionAsked}
            class="ig-input"
            type="text"
            placeholder="Ask a question..."
            on:keydown={(e) => e.key === "Enter" && askQuestion(questionAsked)}
            disabled={isGuessing}
          />
          <button
            class="ig-btn preset-filled"
            on:click={() => askQuestion(questionAsked)}
            disabled={isGuessing}
          >
            <SendHorizontal size={16} />
          </button>
        </div>
      {:else if isMyTurn && awaitingQuestionResponse && !questionResponseReceived}
        <div class="w-full text-left space-y-1">
          <div class="w-full bg-[#303446] text-left px-3 py-1 rounded-md">
            <p>{questionAsked}</p>
          </div>
          <div class="w-full bg-[#303446] text-left px-3 py-1 rounded-md">
            <p class="flex items-center">
              <svg
                class="mr-3 size-5 animate-spin"
                viewBox="0 0 24 24"
                fill="none"
              >
                <circle
                  class="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  stroke-width="4"
                ></circle>
                <path
                  class="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                ></path>
              </svg>
              Waiting for opponent's response...
            </p>
          </div>
        </div>
      {:else if isMyTurn && questionResponseReceived && !awaitingQuestionResponse}
        <div class="w-full text-left space-y-1">
          <div class="w-full bg-[#303446] text-left px-3 py-1 rounded-md">
            <p>{questionAsked}</p>
          </div>
          <div class="w-full bg-[#303446] text-left px-3 py-1 rounded-md">
            <p>{questionResponse}</p>
          </div>
          <button
            class="btn preset-glass-secondary mt-2"
            on:click={() => endTurn()}
          >
            End Turn
          </button>
        </div>
      {:else if !isMyTurn}
        <div class="w-full text-left space-y-1">
          <div class="w-full bg-[#303446] text-left px-3 py-1 rounded-md">
            {#if !awaitingQuestion}
              <p>{questionAsked}</p>
            {:else if awaitingQuestion}
              <p class="flex items-center">
                <svg
                  class="mr-3 size-5 animate-spin"
                  viewBox="0 0 24 24"
                  fill="none"
                >
                  <circle
                    class="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    stroke-width="4"
                  ></circle>
                  <path
                    class="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  ></path>
                </svg>
                Waiting for opponent's question...
              </p>
            {/if}
          </div>
          <div
            class="btn-group inline-flex gap-2 bg-[#303446] rounded-md w-full"
          >
            <button
              id="yesButton"
              value="Yes"
              on:click={() => handleAnswerButtonClick("Yes")}
              class="btn {questionResponse === 'Yes'
                ? 'preset-glass-primary'
                : 'preset-glass-secondary'}"
              disabled={awaitingQuestion || awaitingOpponentEndTurn}>Yes</button
            >
            <button
              id="noButton"
              value="No"
              on:click={() => handleAnswerButtonClick("No")}
              class="btn {questionResponse === 'No'
                ? 'preset-glass-primary'
                : 'preset-glass-secondary'}"
              disabled={awaitingQuestion || awaitingOpponentEndTurn}>No</button
            >
          </div>
          {#if awaitingOpponentEndTurn}
            <p class="flex items-center mt-2">
              <svg
                class="mr-3 size-5 animate-spin"
                viewBox="0 0 24 24"
                fill="none"
              >
                <circle
                  class="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  stroke-width="4"
                ></circle>
                <path
                  class="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                ></path>
              </svg>
              Waiting for opponent to end turn...
            </p>
          {/if}
        </div>
      {/if}
    {:else if currentGameMode === "vc"}
      <div class="flex justify-center gap-4 mb-4">
        <button
          class="btn preset-glass-secondary mt-2"
          on:click={() => endTurn()}
          disabled={!isMyTurn}
        >
          End Turn
        </button>
      </div>
    {/if}
  {:else if gameStatus === "finished" && gameState}
    <div class="text-center py-8">
      <h2 class="text-2xl font-bold mb-4">Game Over!</h2>
      {#if gameState.status === "finished"}
        <p class="text-lg">
          {#if gameState.turn === player?.id}
            You won! 🎉
          {:else}
            You lost! 😔
          {/if}
        </p>
        <div class="flex flex-row gap-8 justify-center m-8">
          {#each Object.keys(secretCharacters) as playerId}
            {@const card = gameState.cards[playerId].find(
              (c) => c.id === secretCharacters[playerId]
            )}
            {#if card}
              <div class="flex flex-col items-center gap-2">
                <p class="text-sm">
                  {playerId === player?.id ? "Your" : "Opponent's"} secret character
                </p>
                <img
                  src={card.imgSrc}
                  alt={card.text}
                  class="max-w-20 max-h-32 object-contain rounded"
                />
                <span>{card.text}</span>
              </div>
            {/if}
          {/each}
        </div>
        <button class="btn btn-primary mt-4" on:click={requestRematch}>
          Rematch
        </button>
      {/if}
    </div>
  {/if}
</div>
