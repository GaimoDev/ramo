import { DatabaseSync } from 'node:sqlite'
import { legacyLabel } from '../titles.ts'
import type { Study } from '../domain.ts'
export class StudyStore {
  private db: DatabaseSync
  constructor(path: string) {
    this.db = new DatabaseSync(path)
    this.db.exec(
      'PRAGMA journal_mode=WAL; PRAGMA busy_timeout=4000; CREATE TABLE IF NOT EXISTS studies(id TEXT PRIMARY KEY, updated INTEGER NOT NULL, json TEXT NOT NULL)',
    )
  }
  list(): Study[] {
    return this.db
      .prepare('SELECT json FROM studies ORDER BY updated DESC')
      .all()
      .map((row) => {
        const study: Study = JSON.parse(String(row.json))
        // Persist only the legacy title change, without saving any temporary UI state.
        let changed = false
        for (const n of study.topics) {
          if (!n.quote || n.customTitle || n.example) continue
          const title = legacyLabel(n.quote, n.title)
          if (title !== n.title) {
            n.title = title
            changed = true
          }
        }
        if (changed) {
          this.db
            .prepare('UPDATE studies SET json = ? WHERE id = ? AND json = ?')
            .run(JSON.stringify(study), study.id, row.json)
        }
        for (const n of study.topics) if (n.status === 'writing') n.status = 'stopped'
        return study
      })
  }
  save(s: Study) {
    if (!s.id || !s.topics.length || !s.topics.some((t) => t.id === s.current))
      throw new Error('Estudo inválido')
    this.db
      .prepare('INSERT OR REPLACE INTO studies(id,updated,json) VALUES(?,?,?)')
      .run(s.id, s.updated, JSON.stringify(s))
  }
  remove(id: string) {
    this.db.prepare('DELETE FROM studies WHERE id=?').run(id)
  }
  close() {
    this.db.close()
  }
}
