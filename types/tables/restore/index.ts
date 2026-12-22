// The restore point tables (docs/STORAGE.md §6).
//
//   restore_current, restore_edits ── restore_points ──< restore_point_images >── images, or restore_images once deleted there

export type { RestoreKind, RestorePointRow } from "@/types/tables/restore/restore_points";
export type { RestorePointImageRow } from "@/types/tables/restore/restore_point_images";
export type { RestoreCurrentRow } from "@/types/tables/restore/restore_current";
export type { RestoreEditRow } from "@/types/tables/restore/restore_edits";
export type { RestoreImageRow } from "@/types/tables/restore/restore_images";
