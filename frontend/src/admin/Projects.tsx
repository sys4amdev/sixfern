import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@clerk/clerk-react";
import { toast } from "sonner";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  createAdminProject,
  deleteAdminProject,
  getAdminProjects,
  updateAdminProject,
} from "@/api";
import {
  projectInputSchema,
  projectStatusSchema,
  type AdminProject,
  type ProjectInput,
  type ProjectUpdate,
} from "../../../shared/schema";

const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

const emptyProject: ProjectInput = {
  title: "",
  slug: "",
  shortDescription: "",
  description: "",
  imageKey: null,
  completionPercentage: 0,
  status: "Planning",
  isFeatured: false,
  isPublished: false,
  displayOrder: 0,
};

function useRefreshAfterChange() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["admin-projects"] });
    queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["admin-activity"] });
  };
}

function ProjectDialog({
  project,
  onClose,
}: {
  project: AdminProject | "new";
  onClose: () => void;
}) {
  const { getToken } = useAuth();
  const refresh = useRefreshAfterChange();
  const isNew = project === "new";

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, dirtyFields },
  } = useForm<ProjectInput>({
    resolver: zodResolver(projectInputSchema),
    // parse() keeps only the form's fields and drops id and timestamps.
    defaultValues: isNew ? emptyProject : projectInputSchema.parse(project),
  });

  // While creating, suggest the slug from the title until the user edits it.
  const title = useWatch({ control, name: "title" });
  useEffect(() => {
    if (isNew && !dirtyFields.slug) setValue("slug", slugify(title));
  }, [title, isNew, dirtyFields.slug, setValue]);

  const save = useMutation({
    mutationFn: (values: ProjectUpdate) =>
      project === "new"
        ? createAdminProject(getToken, values as ProjectInput)
        : updateAdminProject(getToken, project.id, values),
    onSuccess: () => {
      refresh();
      toast.success(isNew ? "Project created" : "Project updated");
      onClose();
    },
    onError: (e) => toast.error(e.message),
  });

  function onSubmit(values: ProjectInput) {
    if (project === "new") {
      // Send status and percentage only if the user touched them, so the server can derive the rest.
      const { status, completionPercentage, ...rest } = values;
      save.mutate({
        ...rest,
        ...(dirtyFields.status ? { status } : {}),
        ...(dirtyFields.completionPercentage ? { completionPercentage } : {}),
      });
      return;
    }
    // On edit, send only the changed fields (the server keeps status and percentage consistent).
    const keys = Object.keys(dirtyFields) as (keyof ProjectInput)[];
    if (keys.length === 0) return onClose();
    save.mutate(
      Object.fromEntries(keys.map((k) => [k, values[k]])) as ProjectUpdate,
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isNew ? "Add project" : "Edit project"}</DialogTitle>
          <DialogDescription>
            Status and completion stay consistent: 100% means Completed, and
            Planning stays at 0%.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4"
        >
          <Field id="title" label="Title" error={errors.title?.message}>
            <Input
              id="title"
              aria-invalid={!!errors.title}
              {...register("title")}
            />
          </Field>
          <Field
            id="slug"
            label="Slug (used in the URL)"
            error={errors.slug?.message}
          >
            <Input
              id="slug"
              aria-invalid={!!errors.slug}
              {...register("slug")}
            />
          </Field>
          <Field
            id="shortDescription"
            label="Short description"
            error={errors.shortDescription?.message}
          >
            <Input
              id="shortDescription"
              aria-invalid={!!errors.shortDescription}
              {...register("shortDescription")}
            />
          </Field>
          <Field
            id="description"
            label="Description"
            error={errors.description?.message}
          >
            <Textarea
              id="description"
              rows={5}
              aria-invalid={!!errors.description}
              {...register("description")}
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field id="status" label="Status" error={errors.status?.message}>
              <select
                id="status"
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                {...register("status")}
              >
                {projectStatusSchema.options.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              id="completionPercentage"
              label="Completion (%)"
              error={errors.completionPercentage?.message}
            >
              <Input
                id="completionPercentage"
                type="number"
                min={0}
                max={100}
                step={1}
                aria-invalid={!!errors.completionPercentage}
                {...register("completionPercentage", { valueAsNumber: true })}
              />
            </Field>
          </div>
          <Field
            id="displayOrder"
            label="Display order (lowest first)"
            error={errors.displayOrder?.message}
          >
            <Input
              id="displayOrder"
              type="number"
              min={0}
              step={1}
              aria-invalid={!!errors.displayOrder}
              {...register("displayOrder", { valueAsNumber: true })}
            />
          </Field>
          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" {...register("isPublished")} /> Published
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" {...register("isFeatured")} /> Featured
              (shown first on Home)
            </label>
          </div>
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
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Projects() {
  const { getToken } = useAuth();
  const refresh = useRefreshAfterChange();
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<AdminProject | "new" | null>(null);
  const [deleting, setDeleting] = useState<AdminProject | null>(null);

  const list = useQuery({
    queryKey: ["admin-projects", page],
    queryFn: () => getAdminProjects(getToken, page),
    placeholderData: keepPreviousData,
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteAdminProject(getToken, id),
    onSuccess: () => {
      refresh();
      toast.success("Project deleted");
    },
    onError: (e) => toast.error(e.message),
  });
  const totalPages = list.data
    ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize))
    : 1;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Projects</h1>
        <Button onClick={() => setEditing("new")}>Add project</Button>
      </div>

      {list.isPending && <p>Loading projects…</p>}
      {list.isError && <p role="alert">Error: {list.error.message}</p>}
      {list.isSuccess && list.data.items.length === 0 && (
        <p className="text-slate-950/70">
          No projects yet. Add your first project.
        </p>
      )}
      {list.isSuccess && list.data.items.length > 0 && (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Complete</TableHead>
                <TableHead>Published</TableHead>
                <TableHead>Featured</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.items.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{p.displayOrder}</TableCell>
                  <TableCell className="font-medium">{p.title}</TableCell>
                  <TableCell>{p.status}</TableCell>
                  <TableCell>{p.completionPercentage}%</TableCell>
                  <TableCell>{p.isPublished ? "Yes" : "No"}</TableCell>
                  <TableCell>{p.isFeatured ? "Yes" : "No"}</TableCell>
                  <TableCell className="space-x-2 whitespace-nowrap text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditing(p)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDeleting(p)}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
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
        <ProjectDialog
          key={editing === "new" ? "new" : editing.id}
          project={editing}
          onClose={() => setEditing(null)}
        />
      )}

      <AlertDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this project?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleting?.title}" will be permanently deleted. This cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleting && remove.mutate(deleting.id)}
            >
              Delete project
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
