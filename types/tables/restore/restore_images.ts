// Table `restore_images`: pictures deleted from `images` that a restore point still needs (filled by a trigger).
// PRIMARY KEY (hash)

import type { ImageHash } from "@/types/tables/common";

export interface RestoreImageRow {
  hash: ImageHash;
  mime: string;
  width: number | null;
  height: number | null;
  added_at: number;
  bytes: Uint8Array;
}
