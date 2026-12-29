"use client";
// The controls of the Settings dialog, so every one of them looks the same: a box button (Button variant "subtle",
// shape "box"), and a dropdown, a text field and a text area in that same look (shape "box": small corners, grey
// fill, the settings' small type; the dropdown and the field are 36px high like the button).
// Dropdowns and text fields are one fixed width (SETTING_CONTROL_W), so the column lines up and a choice doesn't
// change its size. Use these in components/settings/, never the plain ones.

import type { ComponentProps } from "react";
import { Button, Dropdown, TextArea, TextField } from "@/components/ui";
import { cx } from "@/components/utils/cx";

/** The width of a settings dropdown or text field: room for "3 AM (default)" and a short name. */
export const SETTING_CONTROL_W = "w-[13rem]";

/** A settings button: outlined `strong` look matching the mockup by default; `subtle` = filled dark/paper button
 *  (Example, Show me one); `primary` for Export; `danger` for Start fresh. */
export function SettingButton({
  variant = "strong",
  className,
  ...rest
}: Omit<ComponentProps<typeof Button>, "shape" | "size" | "variant"> & {
  variant?: "strong" | "subtle" | "primary" | "danger";
}) {
  const mapped = variant === "strong" ? "subtle" : variant;
  return (
    <Button
      variant={mapped}
      shape="box"
      className={cx(
        "min-h-[36px] rounded-[9px] px-3 text-[14px] font-medium",
        variant === "strong" && "border-0 bg-sheet text-ink shadow-[inset_0_0_0_2px_var(--color-gray)] hover:bg-line",
        variant === "subtle" && "bg-sheet text-ink hover:bg-line",
        className,
      )}
      {...rest}
    />
  );
}

/** A settings dropdown. Its label is the row's title, so give it none; pass `aria-label` through `label` only if the
 *  row has no title. */
export function SettingDropdown<V extends string>(
  props: Omit<ComponentProps<typeof Dropdown<V>>, "shape" | "size" | "hint" | "help">,
) {
  return (
    <div className={cx(SETTING_CONTROL_W, "max-[620px]:w-full")}>
      <Dropdown {...props} shape="box" />
    </div>
  );
}

/** A settings text field. */
export function SettingTextField({ className, ...rest }: Omit<ComponentProps<typeof TextField>, "shape">) {
  return <TextField {...rest} shape="box" className={cx(SETTING_CONTROL_W, "max-[620px]:w-full", className)} />;
}

/** A settings text area: full width, small type. */
export function SettingTextArea(props: Omit<ComponentProps<typeof TextArea>, "shape">) {
  return <TextArea {...props} shape="box" />;
}
