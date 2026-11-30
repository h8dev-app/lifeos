/** Course binder (dividers, filed notes) and exams, SQLite. Logic: lib/projects/binder.ts. */
import { SECTION_COLORS, type BinderSection, type Exam } from "../projects/binder";
import { getDb, newId, nowIso } from "./client";

// ------------------------------------------------------------ dividers

export async function listSections(projectId: string): Promise<BinderSection[]> {
  const db = await getDb();
  const rows = await db.select<{ id: string; project_id: string; name: string; color: string | null; position: number }[]>(
    "SELECT id, project_id, name, color, position FROM binder_sections WHERE project_id = $1 AND deleted_at IS NULL ORDER BY position",
    [projectId],
  );
  return rows.map((r, i) => ({ id: r.id, projectId: r.project_id, name: r.name, color: r.color ?? SECTION_COLORS[i % SECTION_COLORS.length], position: r.position }));
}

export async function addSection(projectId: string, name: string): Promise<string> {
  const db = await getDb();
  const id = newId();
  const now = nowIso();
  const [{ n }] = await db.select<{ n: number }[]>("SELECT COUNT(*) AS n FROM binder_sections WHERE project_id = $1", [projectId]);
  await db.execute(
    `INSERT INTO binder_sections (id, project_id, name, color, position, created_at, updated_at)
     VALUES ($1, $2, $3, $4, (SELECT COALESCE(MAX(position), 0) + 1 FROM binder_sections WHERE project_id = $2), $5, $5)`,
    [id, projectId, name.trim().slice(0, 40), SECTION_COLORS[n % SECTION_COLORS.length], now],
  );
  return id;
}

export async function updateSection(id: string, name: string, color: string): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE binder_sections SET name = $1, color = $2, updated_at = $3 WHERE id = $4",
    [name.trim().slice(0, 40), color, nowIso(), id]);
}

/** Swap the order of two dividers. */
export async function swapSections(a: BinderSection, b: BinderSection): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE binder_sections SET position = $1, updated_at = $2 WHERE id = $3", [b.position, now, a.id]);
  await db.execute("UPDATE binder_sections SET position = $1, updated_at = $2 WHERE id = $3", [a.position, now, b.id]);
}

/** Soft delete; its pages become "non classées" (the notes are kept). */
export async function deleteSection(id: string): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE binder_sections SET deleted_at = $1, updated_at = $1 WHERE id = $2", [now, id]);
  await db.execute("UPDATE binder_pages SET section_id = NULL, updated_at = $1 WHERE section_id = $2", [now, id]);
  await db.execute("UPDATE exams SET section_id = NULL, updated_at = $1 WHERE section_id = $2", [now, id]);
}

// ------------------------------------------------------------ filed notes

/** Divider and position of each filed note of the project. */
export async function listFiled(projectId: string): Promise<Map<string, { sectionId: string | null; position: number }>> {
  const db = await getDb();
  const rows = await db.select<{ note_id: string; section_id: string | null; position: number }[]>(
    "SELECT note_id, section_id, position FROM binder_pages WHERE project_id = $1",
    [projectId],
  );
  return new Map(rows.map((r) => [r.note_id, { sectionId: r.section_id, position: r.position }]));
}

/** File notes behind a divider (null = not filed), at the end of it. */
export async function fileNotes(projectId: string, noteIds: string[], sectionId: string | null): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  for (const noteId of noteIds) {
    await db.execute(
      `INSERT INTO binder_pages (note_id, project_id, section_id, position, updated_at)
       VALUES ($1, $2, $3, (SELECT COALESCE(MAX(position), 0) + 1 FROM binder_pages WHERE project_id = $2), $4)
       ON CONFLICT(note_id) DO UPDATE SET section_id = excluded.section_id, position = excluded.position,
         project_id = excluded.project_id, updated_at = excluded.updated_at`,
      [noteId, projectId, sectionId, now],
    );
  }
}

// ------------------------------------------------------------ exams

export async function listExams(projectId: string): Promise<Exam[]> {
  const db = await getDb();
  const [rows, links] = await Promise.all([
    db.select<{ id: string; project_id: string; title: string; day: string; time: string | null; section_id: string | null;
      details: string | null; grade: string | null }[]>(
      "SELECT id, project_id, title, day, time, section_id, details, grade FROM exams WHERE project_id = $1 AND deleted_at IS NULL ORDER BY day",
      [projectId],
    ),
    db.select<{ exam_id: string; note_id: string }[]>(
      `SELECT l.exam_id, l.note_id FROM exam_notes l JOIN exams e ON e.id = l.exam_id
       JOIN notes n ON n.id = l.note_id WHERE e.project_id = $1 AND n.deleted_at IS NULL`,
      [projectId],
    ),
  ]);
  return rows.map((r) => ({
    id: r.id, projectId: r.project_id, title: r.title, day: r.day, time: r.time, sectionId: r.section_id,
    details: r.details, grade: r.grade, noteIds: links.filter((l) => l.exam_id === r.id).map((l) => l.note_id),
  }));
}

export type ExamInput = Omit<Exam, "id" | "projectId">;

async function setExamNotes(examId: string, noteIds: string[]): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM exam_notes WHERE exam_id = $1", [examId]);
  for (const id of new Set(noteIds)) await db.execute("INSERT INTO exam_notes (exam_id, note_id) VALUES ($1, $2)", [examId, id]);
}

export async function addExam(projectId: string, e: ExamInput): Promise<string> {
  const db = await getDb();
  const id = newId();
  const now = nowIso();
  await db.execute(
    `INSERT INTO exams (id, project_id, title, day, time, section_id, details, grade, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)`,
    [id, projectId, e.title.trim().slice(0, 120), e.day, e.time, e.sectionId, e.details, e.grade, now],
  );
  await setExamNotes(id, e.noteIds);
  return id;
}

export async function updateExam(id: string, e: ExamInput): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE exams SET title = $1, day = $2, time = $3, section_id = $4, details = $5, grade = $6, updated_at = $7 WHERE id = $8",
    [e.title.trim().slice(0, 120), e.day, e.time, e.sectionId, e.details, e.grade, nowIso(), id],
  );
  await setExamNotes(id, e.noteIds);
}

/** Soft delete (the linked notes are kept). */
export async function deleteExam(id: string): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE exams SET deleted_at = $1, updated_at = $1 WHERE id = $2", [now, id]);
}

/** Add notes to an exam's revision list (already linked ones are kept). */
export async function linkNotesToExam(examId: string, noteIds: string[]): Promise<void> {
  const db = await getDb();
  for (const id of new Set(noteIds)) {
    await db.execute("INSERT OR IGNORE INTO exam_notes (exam_id, note_id) VALUES ($1, $2)", [examId, id]);
  }
}
