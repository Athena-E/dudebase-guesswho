<script lang="ts">
  export let id: string;
  export let imgSrc: string;
  export let onClick: (id: string) => void;
  export let isFlipped: boolean;
  export let text: string;
  export let isGuessing: boolean;
</script>

<button
  {id}
  type="button"
  class="btn preset-glass-primary border-2 border-primary-400 rounded-lg flex flex-col items-center justify-center bg-blue-100 text-white text-sm p-1.5 px-1.5
    {isGuessing && isFlipped
    ? ''
    : 'hover:border-secondary-100 hover:border-4'}"
  onclick={() => onClick(id)}
  disabled={isFlipped && isGuessing}
>
  <img
    src={imgSrc}
    alt=""
    class="w-full h-full object-cover rounded-lg
    {isFlipped
      ? 'opacity-50 grayscale contrast-50 border-gray-400 bg-gray-100 pointer-events-none'
      : ''} transition-opacity duration-300"
  />
  <p
    class="text-xs overflow-hidden text-ellipsis whitespace-nowrap w-full pb-0.5"
  >
    {text}
  </p>
</button>
