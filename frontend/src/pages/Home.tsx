import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { getHealth } from "@/api";

// Temporary Phase 1 page: proves the frontend can reach the backend.
export default function Home() {
  const health = useQuery({ queryKey: ["health"], queryFn: getHealth });

  return (
    <main className="min-h-screen bg-slate-50 p-8 text-slate-950">
      <h1 className="text-4xl font-semibold tracking-tight">sixfern</h1>
      <p className="mt-4">
        API status: {health.isPending && "checking…"}
        {health.isError && `unreachable (${health.error.message})`}
        {health.isSuccess && `ok (${health.data.service})`}
      </p>
      <Button className="mt-4" onClick={() => health.refetch()}>
        Check again
      </Button>
    </main>
  );
}
