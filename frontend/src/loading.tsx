// frontend/src/loading.tsx
import { Skeleton } from "@/components/ui/skeleton";

// Shared tint so every block matches the orange theme
const tone = "bg-slate-200";

const Loading = () => {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-5 sm:py-16 lg:px-8"
    >
      <span className="sr-only">Loading…</span>

      {/* Hero */}
      <section className="flex flex-col items-center gap-6 text-center">
        <Skeleton className={`h-4 w-32 rounded-full ${tone}`} />

        {/* Headline (two lines) */}
        <div className="flex w-full flex-col items-center gap-3">
          <Skeleton className={`h-10 w-full max-w-2xl sm:h-14 ${tone}`} />
          <Skeleton className={`h-10 w-4/5 max-w-xl sm:h-14 ${tone}`} />
        </div>

        {/* Paragraph */}
        <div className="flex w-full flex-col items-center gap-2">
          <Skeleton className={`h-4 w-full max-w-lg ${tone}`} />
          <Skeleton className={`h-4 w-5/6 max-w-md ${tone}`} />
        </div>

        {/* CTA buttons */}
        <div className="mt-2 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
          <Skeleton className="h-11 w-full rounded-md bg-slate-200 sm:w-40" />
          <Skeleton className={`h-11 w-full rounded-md sm:w-40 ${tone}`} />
        </div>
      </section>

      {/* Cards */}
      <section className="mt-14 grid gap-6 sm:mt-20 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50 p-6"
          >
            <Skeleton className={`size-12 rounded-full ${tone}`} />
            <Skeleton className={`h-6 w-2/3 ${tone}`} />
            <div className="flex flex-col gap-2">
              <Skeleton className={`h-4 w-full ${tone}`} />
              <Skeleton className={`h-4 w-11/12 ${tone}`} />
              <Skeleton className={`h-4 w-3/4 ${tone}`} />
            </div>
          </div>
        ))}
      </section>
    </div>
  );
};

export default Loading;
