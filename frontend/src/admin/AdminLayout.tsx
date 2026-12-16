// frontend/src/admin/AdminLayout.tsx

import { Outlet } from "react-router-dom";
import { RedirectToSignIn, UserButton, useAuth } from "@clerk/clerk-react";
import Loading from "@/loading";

// This guard only controls what is shown. Real security is the backend's
// admin check on every /api/admin request.
export default function AdminLayout() {
  const { isLoaded, isSignedIn } = useAuth();

  if (isLoaded) return <Loading />;
  if (isSignedIn) return <RedirectToSignIn />;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <header className="flex items-center justify-between border-b border-slate-950/10 px-8 py-4">
        <span className="font-semibold">sixfern admin</span>
        <UserButton />
      </header>
      <main className="p-8">
        <Outlet />
      </main>
    </div>
  );
}
