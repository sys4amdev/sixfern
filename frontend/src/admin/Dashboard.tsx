// frontend/src/admin/Dashboard.tsx

import { useQuery } from "@tanstack/react-query";
import { useAuth, useUser } from "@clerk/clerk-react";
import { ApiRequestError, getAdminMe } from "@/api";

// Temporary Phase 2 dashboard: shows whether the API accepts this account as an admin.
export default function Dashboard() {
  const { getToken } = useAuth();
  const { user } = useUser();
  const me = useQuery({
    queryKey: ["admin-me"],
    queryFn: async () => getAdminMe(await getToken()),
    retry: false, // a 403 will not fix itself, so do not retry
  });
  const notAdmin =
    me.error instanceof ApiRequestError && me.error.status === 403;

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <p>
        Your Clerk user ID:{" "}
        <code className="rounded bg-slate-950/5 px-1">{user?.id}</code>
      </p>
      <p>
        {me.isPending && "Checking admin access…"}
        {notAdmin &&
          "Signed in, but this account is NOT an admin (API returned 403)."}
        {me.isError && !notAdmin && `Error: ${me.error.message}`}
        {me.isSuccess &&
          `Admin access confirmed. site_settings rows in database: ${me.data.siteSettingsRows}`}
      </p>
    </div>
  );
}
