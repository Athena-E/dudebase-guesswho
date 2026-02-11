<script lang="ts">
  import { SignedOut, SignedIn, SignInButton } from "svelte-clerk/client";
</script>

<div class="flex flex-col space-y-4 justify-center items-center mt-10">
  <h1>DudeBase Guess Who</h1>
  <SignedOut>
    <SignInButton forceRedirectUrl="/lobby" />
  </SignedOut>
  <SignedIn>
    <p>Try refreshing the page</p>
  </SignedIn>
</div>

<style></style>
