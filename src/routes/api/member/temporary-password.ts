import { createFileRoute } from "@tanstack/react-router";
const handle = async ({ request }: { request: Request }) => {
  const { memberTemporaryPassword } =
    await import("@/lib/member-temporary-password.server");
  return memberTemporaryPassword(request);
};
export const Route = createFileRoute("/api/member/temporary-password")({
  server: { handlers: { GET: handle, POST: handle } },
});
