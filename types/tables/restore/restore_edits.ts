// Table `restore_edits`: the restore points made by a single edit; the others were made by a big change (an import, a
// bulk edit, a delete-all). The newest RESTORE_KEEP of each are kept.
// PRIMARY KEY (point_id)

export interface RestoreEditRow {
  point_id: number; // → restore_points.id
}
