<script lang="ts">
  import type { Snippet } from "svelte";
  import { ClerkProvider } from "svelte-clerk/client";
  import Header from "../lib/components/Header.svelte";
  import "../app.css";
  import { page } from "$app/stores";
  import { PUBLIC_CLERK_PUBLISHABLE_KEY } from "$env/static/public";

  const { children }: { children: Snippet } = $props();
</script>

<ClerkProvider
  publishableKey={PUBLIC_CLERK_PUBLISHABLE_KEY}
  afterSignOutUrl="/"
>
  <div class="app">
    {#if $page.url.pathname !== "/"}
      <Header />
    {/if}

    <main>
      {@render children()}
    </main>

    <footer>
      <p>
        Code: <a href="https://github.com/Athena-E">github.com/Athena-E</a>
      </p>
    </footer>
  </div>
</ClerkProvider>

<style>
  .app {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
  }

  main {
    flex: 1;
    display: flex;
    flex-direction: column;
    padding: 1rem;
    width: 100%;
    max-width: 64rem;
    margin: 0 auto;
    box-sizing: border-box;
    align-items: center;
  }

  footer {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    padding: 12px;
  }

  footer a {
    font-weight: bold;
  }

  @media (min-width: 480px) {
    footer {
      padding: 12px 0;
    }
  }
</style>
