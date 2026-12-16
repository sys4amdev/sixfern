import React from "react";
import { Button } from "./ui/button";

type CButtonProps = Omit<
  React.ComponentProps<typeof Button>,
  "nativeButton"
> & {
  render: NonNullable<React.ComponentProps<typeof Button>["render"]>;
};

export function CButton({
  variant,
  render,
  className,
  ...props
}: CButtonProps) {
  return (
    <Button
      nativeButton={false}
      variant={variant}
      className={className}
      render={render}
      {...props}
    />
  );
}
