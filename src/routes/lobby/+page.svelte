<script lang="ts">
  import { onMount } from "svelte";
  import { gameSocket } from "$lib/client/socket";
  import {
    characterMapping,
    getCharacterByCardId,
  } from "$lib/data/characterMapping";
  import { goto } from "$app/navigation";
  import { Toaster, createToaster } from "@skeletonlabs/skeleton-svelte";

  export const toaster = createToaster();

  let playerName = "";
  let gameCode = "";
  let isCreating = false;
  let isJoining = false;
  let error = "";
  let createdGameCode = "";
  let username = "";

  let gameMode = "chat";
  let characterSelection = "random"; // "random" or "choose"
  let selectedCharacter: string | null = null;

  onMount(() => {
    // Get username from localStorage
    username = localStorage.getItem("username") || "Dudebaser";

    // Set default player name to username
    playerName = username;

    gameSocket.connect();
  });

  async function createGame() {
    if (!playerName.trim()) {
      error = "Please enter your name";
      toaster.error({ title: error });
      return;
    }

    if (characterSelection === "choose" && !selectedCharacter) {
      error = "Please select a character";
      toaster.error({ title: error });
      return;
    }

    isCreating = true;
    error = "";

    try {
      const result = await gameSocket.createGame(gameMode, {
        selection: characterSelection,
        character: selectedCharacter,
      });
      createdGameCode = result.gameCode;
      // Navigate to the game with the game code
      goto(`/game/${result.gameCode}`);

      await gameSocket.joinGame(result.gameCode, playerName);
    } catch (err) {
      error = "Failed to create game";
      toaster.error({ title: error });
      console.error(err);
    } finally {
      isCreating = false;
    }
  }

  async function joinGame() {
    if (!gameCode.trim()) {
      error = "Please enter a game code";
      toaster.error({ title: error });
      return;
    }
    if (!playerName.trim()) {
      error = "Please enter your name";
      toaster.error({ title: error });
      return;
    }

    if (characterSelection === "choose" && !selectedCharacter) {
      error = "Please select a character";
      toaster.error({ title: error });
      return;
    }

    isJoining = true;
    error = "";

    try {
      await gameSocket.joinGame(gameCode.toUpperCase(), playerName, {
        selection: characterSelection,
        character: selectedCharacter,
      });
      // Navigate to the game
      goto(`/game/${gameCode.toUpperCase()}`);
    } catch (err) {
      error = err instanceof Error ? err.message : "Failed to join game";
      toaster.error({ title: error });
      console.error(err);
    } finally {
      isJoining = false;
    }
  }
</script>

<svelte:head>
  <title>Lobby - Dudebase Guess Who</title>
</svelte:head>

<Toaster {toaster} />

<div class="flex items-center justify-center">
  <div class="container mx-auto px-4 py-8">
    <div class="max-w-md mx-auto">
      <h1 class="text-4xl font-bold">Dudebase Guess Who</h1>

      <div class="card p-6 space-y-8">
        <div class="text-center">
          <p class="text-gray-600 mb-5">
            Create a new game or join an existing one using a game code.
          </p>
        </div>

        <!-- Player Name Section -->
        <div class="space-y-2">
          <label for="playerName" class="label">
            <span class="label-text mb-1">Your Name</span>
          </label>
          <input
            id="playerName"
            type="text"
            placeholder="Enter your name"
            class="input input-bordered w-full"
            bind:value={playerName}
            maxlength="32"
          />
        </div>

        <!-- Character Selection Section -->
        <div class="space-y-2 mt-4">
          <h4 class="text-md font-medium">Character Selection</h4>
          <form class="flex flex-row space-x-5 mb-3">
            <label class="flex items-center space-x-2">
              <input
                class="radio"
                type="radio"
                bind:group={characterSelection}
                name="character-selection"
                value="random"
              />
              <p>Random character</p>
            </label>
            <label class="flex items-center space-x-2">
              <input
                class="radio"
                type="radio"
                bind:group={characterSelection}
                name="character-selection"
                value="choose"
              />
              <p>Choose character</p>
            </label>
          </form>

          {#if characterSelection === "choose"}
            <div class="max-h-40 overflow-y-auto border rounded-md p-2 scroll">
              <div class="grid grid-cols-8 gap-1.5">
                {#each Array.from({ length: 37 }, (_, i) => i) as i}
                  {@const cardId = `card_${i}`}
                  {@const character = getCharacterByCardId(cardId)}
                  <button
                    type="button"
                    class="p-0.5 border rounded hover:bg-gray-100 flex items-center justify-center {selectedCharacter ===
                    cardId
                      ? 'bg-blue-200 border-blue-500'
                      : 'border-gray-300'}"
                    on:click={() => (selectedCharacter = cardId)}
                  >
                    <img
                      src={character.imgSrc}
                      alt={character.text}
                      class="w-8 h-10 object-cover rounded"
                    />
                  </button>
                {/each}
              </div>
            </div>
          {/if}
        </div>

        <!-- Create Game Section -->
        <div class="space-y-2">
          <h3 class="text-lg font-medium">Create a New Game</h3>

          <form class="flex flex-row space-x-5">
            <label class="flex items-center space-x-2">
              <input
                class="radio"
                type="radio"
                checked
                bind:group={gameMode}
                name="radio-direct"
                value="chat"
              />
              <p>Chat mode</p>
            </label>
            <label class="flex items-center space-x-2">
              <input
                class="radio"
                type="radio"
                bind:group={gameMode}
                name="radio-direct"
                value="vc"
              />
              <p>VC mode</p>
            </label>
          </form>

          <button
            type="button"
            class="btn preset-glass-secondary w-full"
            on:click={createGame}
            disabled={isCreating}
          >
            {isCreating ? "Creating..." : "Create Game"}
          </button>
        </div>

        <!-- Join Game Section -->
        <div class="space-y-2">
          <h3 class="text-lg font-medium">Join an Existing Game</h3>
          <div class="form-control">
            <label for="gameCode" class="label">
              <span class="label-text mb-1">Game Code</span>
            </label>
            <input
              id="gameCode"
              type="text"
              placeholder="Enter 6-character code"
              class="input input-bordered w-full"
              bind:value={gameCode}
              maxlength="6"
              on:keydown={(e) => e.key === "Enter" && joinGame()}
            />
          </div>
          <button
            type="button"
            class="btn btn-secondary preset-glass-secondary w-full"
            on:click={joinGame}
            disabled={isJoining}
          >
            {isJoining ? "Joining..." : "Join Game"}
          </button>
        </div>

        <!-- {#if error}
          <div class="alert alert-error">
            <span>{error}</span>
          </div>
        {/if} -->
      </div>
    </div>
  </div>
</div>
