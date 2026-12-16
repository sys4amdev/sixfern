import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Seo } from "@/components/SiteLayout";
import { getImages, imageUrl } from "@/api";
import type { PublicImage } from "../../../shared/schema";

// Uses the native <dialog> element: focus trapping and Esc to close come built in.
function Lightbox({
  image,
  onClose,
}: {
  image: PublicImage | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (image && !dialog.open) dialog.showModal();
    if (!image && dialog.open) dialog.close();
  }, [image]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()} // click on the backdrop
      aria-label={image?.title}
      className="m-auto max-h-[90vh] w-full max-w-4xl bg-slate-50 p-0 text-slate-950 backdrop:bg-slate-950/80"
    >
      {image && (
        <figure className="p-4">
          <img
            src={imageUrl(image.imageKey)}
            alt={image.altText}
            className="max-h-[65vh] w-full object-contain"
          />
          <figcaption className="mt-4">
            <p className="font-semibold">{image.title}</p>
            {image.description && (
              <p className="mt-1 text-slate-950/70">{image.description}</p>
            )}
          </figcaption>
        </figure>
      )}
      <form method="dialog" className="p-4 pt-0">
        <Button type="submit" variant="outline">
          Close
        </Button>
      </form>
    </dialog>
  );
}

export default function Images() {
  const [category, setCategory] = useState<string | undefined>();
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<PublicImage | null>(null);

  const query = useQuery({
    queryKey: ["images", category, page],
    queryFn: () => getImages({ page, category }),
    placeholderData: keepPreviousData,
  });
  const totalPages = query.data
    ? Math.max(1, Math.ceil(query.data.total / query.data.pageSize))
    : 1;

  return (
    <>
      <Seo
        title="Images | Sixfern Software"
        description="A gallery of images from Sixfern Software."
        path="/images"
      />
      <div className="mx-auto max-w-5xl px-6 py-20">
        <h1 className="text-5xl font-semibold tracking-tight">Images</h1>

        {query.data && query.data.categories.length > 0 && (
          <div
            className="mt-10 flex flex-wrap gap-2"
            role="group"
            aria-label="Filter by category"
          >
            {[undefined, ...query.data.categories].map((c) => (
              <Button
                key={c ?? "all"}
                variant={category === c ? "default" : "outline"}
                aria-pressed={category === c}
                onClick={() => {
                  setCategory(c);
                  setPage(1);
                }}
              >
                {c ?? "All"}
              </Button>
            ))}
          </div>
        )}

        {query.isPending && (
          <p className="mt-10 text-slate-950/70">Loading images…</p>
        )}
        {query.isError && (
          <p role="alert" className="mt-10">
            Images are unavailable right now.
          </p>
        )}
        {query.isSuccess && query.data.items.length === 0 && (
          <p className="mt-10 text-slate-950/70">
            No images have been published yet.
          </p>
        )}
        {query.isSuccess && query.data.items.length > 0 && (
          <ul className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-3">
            {query.data.items.map((img) => (
              <li key={img.id}>
                <button
                  type="button"
                  onClick={() => setSelected(img)}
                  aria-label={`Open image: ${img.title}`}
                  className="block w-full text-left"
                >
                  <img
                    src={imageUrl(img.imageKey)}
                    alt={img.altText}
                    loading="lazy"
                    className="aspect-4/3 w-full bg-slate-950/10 object-cover"
                  />
                  <span className="mt-2 block text-sm">{img.title}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {totalPages > 1 && (
          <nav
            aria-label="Pagination"
            className="mt-10 flex items-center gap-4"
          >
            <Button
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <span className="text-sm">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </nav>
        )}
      </div>
      <Lightbox image={selected} onClose={() => setSelected(null)} />
    </>
  );
}
