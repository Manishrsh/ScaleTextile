ALTER TABLE employees
ADD COLUMN IF NOT EXISTS role_id INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'employees_role_id_fkey'
  ) THEN
    ALTER TABLE employees
    ADD CONSTRAINT employees_role_id_fkey
      FOREIGN KEY (role_id) REFERENCES roles(id)
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_employees_role ON employees(role_id);