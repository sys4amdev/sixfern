import { NavLink, Outlet, useMatch } from "react-router-dom";
import {
  ClerkProvider,
  RedirectToSignIn,
  SignOutButton,
  UserButton,
  useAuth,
  useUser,
} from "@clerk/clerk-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { ApiRequestError, getAdminSettings } from "@/api";
import Loading from "@/loading";
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarInset,
  SidebarTrigger,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
} from "@/components/ui/sidebar";

import {
  LayoutDashboard,
  FolderKanban,
  Settings,
  UserCheck,
  ImageUp,
} from "lucide-react";

const links = [
  {
    to: "/admin",
    label: "Dashboard",
    icon: LayoutDashboard,
    end: true,
  },
  { to: "/admin/images", label: "Image", icon: ImageUp, end: false },
  {
    to: "/admin/projects",
    label: "Projects",
    icon: FolderKanban,
    end: false,
  },
  {
    to: "/admin/settings",
    label: "Settings",
    icon: Settings,
    end: false,
  },
];

function SidebarNavItem({ link }: { link: (typeof links)[number] }) {
  const Icon = link.icon;
  const isActive = Boolean(useMatch({ path: link.to, end: link.end }));

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        isActive={isActive}
        className={isActive ? "font-bold text-background! bg-foreground!" : ""}
        render={<NavLink to={link.to} end={link.end} />}
      >
        <Icon />
        <span>{link.label}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

function Layout() {
  const { user } = useUser();

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader className="bg-slate-300 px-2 pb-5 pt-2  group-data-[collapsible=icon]:px-2">
          {/* Collapsed Logo */}
          <div className="hidden items-center justify-center group-data-[collapsible=icon]:flex">
            <div className="flex size-9 items-center justify-center rounded-full ">
              <UserCheck className="size-4" />
            </div>
          </div>

          {/* Expanded Brand */}
          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <div className="text-base/snug sm:text-xl/tight font-bold font-heading">
              sixfern
            </div>
            <p className="text-xs font-medium tracking-wide ">Admin</p>
          </div>
        </SidebarHeader>

        <SidebarContent>
          <SidebarMenu>
            {links.map((link) => (
              <SidebarNavItem key={link.to} link={link} />
            ))}
          </SidebarMenu>
        </SidebarContent>

        <SidebarFooter>
          <div className="flex items-center gap-3 p-2">
            <UserButton />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user?.fullName}</p>
              <p className="truncate text-xs text-muted-foreground">
                {user?.primaryEmailAddress?.emailAddress}
              </p>
            </div>
          </div>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset>
        <header className="flex h-14 items-center justify-between border-b px-4">
          <div className="flex items-center gap-3">
            <SidebarTrigger />
            <span className="font-semibold font-heading text-xl">
              sixfern software
            </span>
          </div>

          <UserButton />
        </header>

        <main className="flex-1 p-4 md:p-8">
          <Outlet />
        </main>
      </SidebarInset>

      <Toaster />
    </SidebarProvider>
  );
}

// Real security is the backend's admin check on every /api/admin request.
// This guard decides what to show: sign-in, access denied, or the admin layout.
function Guard() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { user } = useUser();
  // Same query key as the Settings page, so its data is reused.
  const access = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => getAdminSettings(getToken),
    enabled: !!isSignedIn,
    retry: false,
  });

  if (!isLoaded) return <Loading />;
  if (!isSignedIn) return <RedirectToSignIn />;
  if (access.isPending) return <Loading />;

  if (access.error instanceof ApiRequestError && access.error.status === 403) {
    return (
      <div className="mx-auto max-w-md space-y-4 p-8">
        <h1 className="text-2xl font-semibold">Access denied</h1>
        <p>You are signed in, but this account is not an admin.</p>
        <p className="text-sm">
          Clerk user ID: <code className="bg-slate-950/5 px-1">{user?.id}</code>
        </p>
        <SignOutButton>
          <Button variant="outline">Sign out</Button>
        </SignOutButton>
      </div>
    );
  }
  return (
    <div className="">
      <Layout />
    </div>
  );
}

export default function AdminLayout() {
  const clerkKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as
    | string
    | undefined;
  if (!clerkKey)
    throw new Error(
      "Missing VITE_CLERK_PUBLISHABLE_KEY in frontend/.env.local",
    );
  return (
    <ClerkProvider publishableKey={clerkKey} afterSignOutUrl="/">
      <Guard />
    </ClerkProvider>
  );
}
