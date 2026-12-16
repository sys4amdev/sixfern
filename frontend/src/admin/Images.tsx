import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@clerk/clerk-react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/Field";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  deleteAdminImage,
  getAdminImages,
  imageUrl,
  replaceImageFile,
  updateAdminImage,
  uploadNewImage,
  validateImageFile,
} from "@/api";
import {
  imageMetaSchema,
  imageStatusSchema,
  imageTypes,
  type AdminImage,
  type ImageStatus,
} from "../../../shared/schema";

// The form edits description as plain text; "" is saved as null.
const formSchema = imageMetaSchema.extend({
  description: z.string().trim().max(1000),
  status: imageStatusSchema,
});
type FormValues = z.infer<typeof formSchema>;

const selectClass =
  "h-9 rounded-md border border-input bg-transparent px-3 text-sm";

function useRefresh() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["admin-images"] });
    queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["admin-activity"] });
  };
}

function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

// One dialog for both uploading a new image and editing / replacing an existing one.
function ImageDialog({
  image,
  categories,
  onClose,
}: {
  image: AdminImage | "new";
  categories: string[];
  onClose: () => void;
}) {
  const { getToken } = useAuth();
  const refresh = useRefresh();
  const isNew = image === "new";
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const preview = useMemo(() => {
    if (!file) return null;
    return URL.createObjectURL(file);
  }, [file]);

  useEffect(() => {
    if (!preview) return;
    return () => {
      URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues:
      image === "new"
        ? {
            title: "",
            description: "",
            category: "",
            altText: "",
            status: "draft",
          }
        : {
            title: image.title,
            description: image.description ?? "",
            category: image.category,
            altText: image.altText,
            status: image.status,
          },
  });

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0] ?? null;
    setFileError(null);
    if (!chosen) return setFile(null);
    try {
      validateImageFile(chosen);
      setFile(chosen);
    } catch (err) {
      setFile(null);
      setFileError((err as Error).message);
      e.target.value = "";
    }
  }

  const save = useMutation({
    mutationFn: async (v: FormValues) => {
      const meta = {
        title: v.title,
        description: v.description || null,
        category: v.category,
        altText: v.altText,
      };
      if (image === "new") {
        if (!file) throw new Error("Choose an image file first.");
        return uploadNewImage(getToken, file, {
          ...meta,
          status: v.status === "published" ? "published" : "draft",
        });
      }
      if (file) await replaceImageFile(getToken, image.id, file); // new file first, then the details
      return updateAdminImage(getToken, image.id, {
        ...meta,
        status: v.status,
      });
    },
    onSuccess: () => {
      refresh();
      toast.success(isNew ? "Image uploaded" : "Image updated");
      onClose();
    },
    onError: (e) => toast.error(e.message),
  });

  const shown = preview ?? (image === "new" ? null : imageUrl(image.imageKey));
  const statuses = isNew
    ? imageStatusSchema.options.filter((s) => s !== "archived")
    : imageStatusSchema.options;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isNew ? "Upload image" : "Edit image"}</DialogTitle>
          <DialogDescription>JPEG, PNG or WebP, up to 10 MB.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={handleSubmit((v) => save.mutate(v))}
          className="space-y-4"
        >
          {shown && (
            <img
              src={shown}
              alt="Preview"
              className="max-h-48 w-full bg-slate-950/10 object-contain"
            />
          )}
          <Field
            id="file"
            label={isNew ? "Image file" : "Replace file (optional)"}
            error={fileError ?? undefined}
          >
            <Input
              id="file"
              type="file"
              accept={imageTypes.join(",")}
              onChange={pick}
            />
          </Field>
          <Field id="title" label="Title" error={errors.title?.message}>
            <Input
              id="title"
              aria-invalid={!!errors.title}
              {...register("title")}
            />
          </Field>
          <Field
            id="altText"
            label="Alt text (describes the image for screen readers)"
            error={errors.altText?.message}
          >
            <Input
              id="altText"
              aria-invalid={!!errors.altText}
              {...register("altText")}
            />
          </Field>
          <Field
            id="category"
            label="Category"
            error={errors.category?.message}
          >
            <Input
              id="category"
              list="image-categories"
              aria-invalid={!!errors.category}
              {...register("category")}
            />
            <datalist id="image-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field
            id="description"
            label="Description (optional)"
            error={errors.description?.message}
          >
            <Textarea id="description" rows={3} {...register("description")} />
          </Field>
          <Field id="status" label="Status">
            <select
              id="status"
              className={selectClass + " w-full"}
              {...register("status")}
            >
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
          {save.isError && (
            <p role="alert" className="text-sm font-medium">
              Error: {save.error.message}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? (file ? "Uploading…" : "Saving…") : "Save"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminImages() {
  const { getToken } = useAuth();
  const refresh = useRefresh();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<AdminImage | "new" | null>(null);
  const [deleting, setDeleting] = useState<AdminImage | null>(null);
  const debouncedSearch = useDebounced(search);

  const list = useQuery({
    queryKey: ["admin-images", page, debouncedSearch, category, status],
    queryFn: () =>
      getAdminImages(getToken, {
        page,
        search: debouncedSearch,
        category,
        status,
      }),
    placeholderData: keepPreviousData,
  });

  const quick = useMutation({
    mutationFn: (v: { id: string; status: ImageStatus }) =>
      updateAdminImage(getToken, v.id, { status: v.status }),
    onSuccess: () => {
      refresh();
      toast.success("Image updated");
    },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteAdminImage(getToken, id),
    onSuccess: () => {
      refresh();
      toast.success("Image deleted");
    },
    onError: (e) => toast.error(e.message),
  });

  const categories = list.data?.categories ?? [];
  const totalPages = list.data
    ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize))
    : 1;
  const filtering = !!(debouncedSearch || category || status);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Images</h1>
        <Button onClick={() => setEditing("new")}>Upload image</Button>
      </div>

      <div className="flex flex-wrap gap-3">
        <Input
          type="search"
          aria-label="Search images"
          placeholder="Search title or description"
          className="max-w-xs"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select
          aria-label="Filter by category"
          className={selectClass}
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by status"
          className={selectClass}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          {imageStatusSchema.options.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {list.isPending && <p>Loading images…</p>}
      {list.isError && <p role="alert">Error: {list.error.message}</p>}
      {list.isSuccess && list.data.items.length === 0 && (
        <p className="text-slate-950/70">
          {filtering
            ? "No images match your filters."
            : "No images yet. Upload your first image."}
        </p>
      )}
      {list.isSuccess && list.data.items.length > 0 && (
        <ul className="divide-y divide-slate-950/10">
          {list.data.items.map((img) => (
            <li key={img.id} className="flex flex-wrap items-center gap-4 py-3">
              <img
                src={imageUrl(img.imageKey)}
                alt={img.altText}
                loading="lazy"
                className="h-16 w-16 shrink-0 bg-slate-950/10 object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{img.title}</p>
                <p className="text-sm text-slate-950/70">
                  {img.category} · {img.status}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setEditing(img)}
                >
                  Edit
                </Button>
                {img.status !== "archived" && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={quick.isPending}
                    onClick={() =>
                      quick.mutate({
                        id: img.id,
                        status:
                          img.status === "published" ? "draft" : "published",
                      })
                    }
                  >
                    {img.status === "published" ? "Unpublish" : "Publish"}
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  disabled={quick.isPending}
                  onClick={() =>
                    quick.mutate({
                      id: img.id,
                      status: img.status === "archived" ? "draft" : "archived",
                    })
                  }
                >
                  {img.status === "archived" ? "Restore" : "Archive"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setDeleting(img)}
                >
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <nav aria-label="Pagination" className="flex items-center gap-4">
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

      {editing && (
        <ImageDialog
          key={editing === "new" ? "new" : editing.id}
          image={editing}
          categories={categories}
          onClose={() => setEditing(null)}
        />
      )}

      <AlertDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this image?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleting?.title}" and its stored file will be permanently
              deleted. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleting && remove.mutate(deleting.id)}
            >
              Delete image
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
