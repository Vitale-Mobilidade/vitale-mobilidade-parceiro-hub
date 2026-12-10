import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/member/temporary-login")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { memberTemporaryLogin } =
          await import("@/lib/member-temporary-password.server");
        return memberTemporaryLogin(request);
      },
    },
  },
});
