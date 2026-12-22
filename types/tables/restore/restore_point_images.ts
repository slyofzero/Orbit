// Table `restore_point_images`: which pictures the database held at a restore point.
// PRIMARY KEY (hash, point_id)

import type { ImageHash } from "@/types/tables/common";

export interface RestorePointImageRow {
  hash: ImageHash; // in images, or in restore_images once deleted there
  point_id: number; // → restore_points.id
}
