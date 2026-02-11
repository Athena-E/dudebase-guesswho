import { redirect } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals }) => {
  const { userId } = locals.auth();

  // If user is already signed in, redirect to lobby
  if (userId) {
    return redirect(307, "/lobby");
  }

  // If not signed in, continue to login page
  return {};
};
