// Table `restore_current`: the restore point the user rolled back to. No row = not rolled back.
// PRIMARY KEY (id)

export interface RestoreCurrentRow {
  id: number; // always 1: one row at most
  point_id: number; // → restore_points.id
}
