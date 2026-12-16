import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/clerk-react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/Field";
import { getAdminSettings, updateAdminSettings } from "@/api";
import {
  httpsUrlSchema,
  settingsInputSchema,
  type PublicSettings,
} from "../../../shared/schema";

// The form uses flat fields; they are mapped to the API's socialLinks object on save.
const socialKeys = [
  "github",
  "linkedin",
  "x",
  "facebook",
  "instagram",
] as const;
const optionalUrl = z.union([z.literal(""), httpsUrlSchema]);
const formSchema = z.object({
  email: settingsInputSchema.shape.email,
  phone: settingsInputSchema.shape.phone,
  location: settingsInputSchema.shape.location,
  address: z.string().trim().max(500),
  github: optionalUrl,
  linkedin: optionalUrl,
  x: optionalUrl,
  facebook: optionalUrl,
  instagram: optionalUrl,
});
type FormValues = z.infer<typeof formSchema>;

const emptyForm: FormValues = {
  email: "",
  phone: "",
  location: "",
  address: "",
  github: "",
  linkedin: "",
  x: "",
  facebook: "",
  instagram: "",
};

function toForm(s: PublicSettings): FormValues {
  return {
    email: s.email,
    phone: s.phone,
    location: s.location,
    address: s.address ?? "",
    github: s.socialLinks.github ?? "",
    linkedin: s.socialLinks.linkedin ?? "",
    x: s.socialLinks.x ?? "",
    facebook: s.socialLinks.facebook ?? "",
    instagram: s.socialLinks.instagram ?? "",
  };
}

export default function Settings() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const settings = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => getAdminSettings(getToken),
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: emptyForm,
    values: settings.data ? toForm(settings.data) : undefined, // fills the form when data arrives
  });

  const save = useMutation({
    mutationFn: (v: FormValues) => {
      // Keep any other stored links, then apply the five fields (empty removes the link).
      const socialLinks = { ...settings.data?.socialLinks };
      for (const k of socialKeys) {
        if (v[k]) socialLinks[k] = v[k];
        else delete socialLinks[k];
      }
      return updateAdminSettings(getToken, {
        email: v.email,
        phone: v.phone,
        location: v.location,
        address: v.address || null,
        socialLinks,
      });
    },
    onSuccess: (data) => {
      queryClient.setQueryData(["admin-settings"], data);
      queryClient.invalidateQueries({ queryKey: ["admin-activity"] });
      toast.success("Settings saved");
    },
    onError: (e) => toast.error(e.message),
  });

  if (settings.isPending) return <p>Loading settings…</p>;
  if (settings.isError)
    return <p role="alert">Error: {settings.error.message}</p>;

  return (
    <div className="max-w-2xl space-y-8">
      <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
      <p className="text-slate-950/70">
        These contact details appear on the public site. Changes may take up to
        a minute to show.
      </p>
      <form
        noValidate
        onSubmit={handleSubmit((v) => save.mutate(v))}
        className="space-y-6"
      >
        <Field id="email" label="Email" error={errors.email?.message}>
          <Input
            id="email"
            type="email"
            aria-invalid={!!errors.email}
            {...register("email")}
          />
        </Field>
        <Field id="phone" label="Phone" error={errors.phone?.message}>
          <Input
            id="phone"
            aria-invalid={!!errors.phone}
            {...register("phone")}
          />
        </Field>
        <Field id="location" label="Location" error={errors.location?.message}>
          <Input
            id="location"
            aria-invalid={!!errors.location}
            {...register("location")}
          />
        </Field>
        <Field
          id="address"
          label="Address (optional)"
          error={errors.address?.message}
        >
          <Textarea
            id="address"
            rows={3}
            aria-invalid={!!errors.address}
            {...register("address")}
          />
        </Field>

        <h2 className="pt-4 font-semibold">Social links</h2>
        {socialKeys.map((k) => (
          <Field
            key={k}
            id={k}
            label={k[0].toUpperCase() + k.slice(1)}
            error={errors[k]?.message}
          >
            <Input
              id={k}
              type="url"
              placeholder="https://"
              aria-invalid={!!errors[k]}
              {...register(k)}
            />
          </Field>
        ))}

        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save settings"}
        </Button>
      </form>
    </div>
  );
}
