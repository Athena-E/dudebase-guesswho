import type { ServerLoad } from "@sveltejs/kit";

export const prerender = false;

export const load: ServerLoad = ({ params }) => {
  return {
    gameCode: params.gameCode,
  };
};
