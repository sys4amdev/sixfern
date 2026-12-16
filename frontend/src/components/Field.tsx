// frontend/src/components/Field.tsx

import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

// Label + control + accessible error message. The control must use id={id}.
export function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium">
          Error: {error}
        </p>
      )}
    </div>
  );
}
