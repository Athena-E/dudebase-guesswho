import { redirect } from "@sveltejs/kit";
import type { LayoutServerLoad } from "./$types";

export const prerender = false;

export const load: LayoutServerLoad = async ({ locals }) => {
  const { userId } = locals.auth();

  if (!userId) {
    return redirect(307, "/");
  }

  return {
    userId,
  };
};
