const path = require("node:path");
const sqlite3 = require("sqlite3").verbose();

// Allow deployments and tests to place the SQLite file elsewhere; local runs
// keep it beside this module by default.
const databasePath = process.env.LIFESYNC_DATABASE_PATH
  || path.join(__dirname, "lifesync.db");

// Create the shared connection once so the rest of the app uses the same database.
const database = new sqlite3.Database(databasePath);

/**
 * Creates the task table and brings older databases up to date with task fields
 * added by later versions. The callback receives any schema or migration error.
 */
function createTasksTable(callback) {
  // The CHECK constraints keep task and assignment date fields mutually exclusive.
  // User deletion cascades to tasks; class deletion only removes the class link.
  database.run(
    `CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      item_type TEXT NOT NULL CHECK (item_type IN ('task', 'assignment')),
      title TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      task_date TEXT,
      due_date TEXT,
      due_time TEXT,
      reminder_days INTEGER NOT NULL DEFAULT 0 CHECK (reminder_days BETWEEN 0 AND 30),
      reminder_date TEXT,
      class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CHECK (
        (item_type = 'task' AND task_date IS NOT NULL AND due_date IS NULL AND due_time IS NULL)
        OR
        (item_type = 'assignment' AND task_date IS NULL AND due_date IS NOT NULL AND due_time IS NOT NULL)
      )
    )`,
    (error) => {
      if (error) {
        callback(error);
        return;
      }

      // Inspect the existing schema so this initializer can upgrade databases that
      // were created before class links or completion tracking were introduced.
      database.all("PRAGMA table_info(tasks)", (error, columns) => {
        if (error) {
          callback(error);
          return;
        }

        // Add completion tracking only when it is missing, making initialization
        // safe to run repeatedly against both old and current databases.
        const ensureCompletedColumn = () => {
          if (columns.some((column) => column.name === "completed_at")) {
            callback(null);
            return;
          }

          database.run("ALTER TABLE tasks ADD COLUMN completed_at TEXT", callback);
        };

        if (columns.some((column) => column.name === "class_id")) {
          ensureCompletedColumn();
          return;
        }

        // Add the optional class relationship before checking completion tracking;
        // ON DELETE SET NULL preserves the task if its associated class is removed.
        database.run(
          "ALTER TABLE tasks ADD COLUMN class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL",
          (error) => {
            if (error) {
              callback(error);
              return;
            }

            ensureCompletedColumn();
          }
        );
      });
    }
  );
}

/**
 * Creates the user-owned calendar event and custom-category tables.
 * The callback runs after both tables exist or receives the first schema error.
 */
function createCalendarTables(callback) {
  // Calendar events must have a valid time range and are removed with their owner.
  database.run(
    `CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      category TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#3b82f6',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CHECK (end_time > start_time)
    )`,
    (error) => {
      if (error) {
        callback(error);
        return;
      }

      // A category value is unique per user, so different accounts may use the
      // same category name without sharing or conflicting with each other.
      database.run(
        `CREATE TABLE IF NOT EXISTS categories (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          value TEXT NOT NULL,
          label TEXT NOT NULL,
          UNIQUE (user_id, value),
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )`,
        callback
      );
    }
  );
}

/**
 * Initializes the database in dependency order: users, semesters, classes, tasks,
 * and calendar data. Resolves with the open connection after all schema work ends.
 */
function initializeDatabase() {
  return new Promise((resolve, reject) => {
    // Serialize schema operations so tables and foreign keys exist before later
    // tables reference them.
    database.serialize(() => {
      // SQLite does not enforce foreign-key declarations unless enabled per connection.
      database.run("PRAGMA foreign_keys = ON", (error) => {
        if (error) {
          reject(error);
          return;
        }

        // User records are the ownership root referenced by the other tables.
        // NOCASE makes email uniqueness case-insensitive.
        database.run(
          `CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL COLLATE NOCASE UNIQUE,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          )`,
          (error) => {
            if (error) {
              reject(error);
              return;
            }

            // Semesters are owned by a user; deleting one is handled separately
            // from deleting its classes so class records can be retained.
            database.run(
              `CREATE TABLE IF NOT EXISTS semesters (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                start_date TEXT NOT NULL,
                end_date TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                updated_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
              )`,
              (error) => {
                if (error) {
                  reject(error);
                  return;
                }

                // Classes belong to a user and may optionally belong to a semester.
                // A deleted semester clears that link without deleting the class.
                database.run(
                  `CREATE TABLE IF NOT EXISTS classes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    semester_id INTEGER,
                    name TEXT NOT NULL,
                    meeting_days TEXT NOT NULL,
                    start_time TEXT NOT NULL,
                    end_time TEXT NOT NULL,
                    location TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT (datetime('now')),
                    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                    FOREIGN KEY (semester_id) REFERENCES semesters(id) ON DELETE SET NULL
                  )`,
                  (error) => {
                    if (error) {
                      reject(error);
                      return;
                    }

                    // Existing installations may predate semester support, so check
                    // the class schema before deciding whether an ALTER TABLE is needed.
                    database.all("PRAGMA table_info(classes)", (error, columns) => {
                      if (error) {
                        reject(error);
                        return;
                      }

                      if (columns.some((column) => column.name === "semester_id")) {

                        // The class schema is current; finish initialization by
                        // creating any task/calendar tables that are still missing.
                        createTasksTable((error) => {
                          if (error) {
                            reject(error);
                            return;
                          }

                          createCalendarTables((error) => {
                            if (error) {
                              reject(error);
                              return;
                            }

                            resolve(database);
                          });
                        });

                        return;
                      }

                      database.run(
                        "ALTER TABLE classes ADD COLUMN semester_id INTEGER REFERENCES semesters(id) ON DELETE SET NULL",
                        (error) => {
                          if (error) {
                            reject(error);
                            return;
                          }

                          // Add the semester relationship for older databases, then
                          // create the remaining feature tables in dependency order.
                          createTasksTable((error) => {
                            if (error) {
                              reject(error);
                              return;
                            }

                            createCalendarTables((error) => {
                              if (error) {
                                reject(error);
                                return;
                              }

                              resolve(database);
                            });
                          });
                        }
                      );
                    });
                  }
                );
              }
            );
          }
        );
      });
    });
  });
}

module.exports = {
  // Export the shared connection for query modules and the initializer for startup.
  database,
  databasePath,
  initializeDatabase
};