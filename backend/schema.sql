-- PostgreSQL DDL Script for ScaleTextile Backend
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Roles Table
CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    permissions JSONB DEFAULT '{"menus": [], "apis": []}'::jsonb,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 2. Permissions Table
CREATE TABLE IF NOT EXISTS permissions (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT DEFAULT '',
    is_active BOOLEAN DEFAULT TRUE
);

-- 3. Factories Table
CREATE TABLE IF NOT EXISTS factories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    location VARCHAR(255),
    owner_id INT,
    total_looms INT DEFAULT 0,
    total_employees INT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_factories_code ON factories(code);

-- 4. Users Table
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255),
    name VARCHAR(100) NOT NULL,
    picture TEXT,
    google_id VARCHAR(100),
    role_id INT NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    factory_id INT REFERENCES factories(id) ON DELETE SET NULL,
    phone VARCHAR(30),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_user_id ON users(user_id);
CREATE INDEX IF NOT EXISTS idx_users_factory_id ON users(factory_id);

-- Add Foreign Key for Factory Owner
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_factories_owner'
    ) THEN
        ALTER TABLE factories ADD CONSTRAINT fk_factories_owner 
            FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL;
    END IF;
END $$;

-- 5. User Sessions Table
CREATE TABLE IF NOT EXISTS user_sessions (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL,
    session_token VARCHAR(255) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON user_sessions(session_token);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON user_sessions(expires_at);

-- 6. Articles Table
CREATE TABLE IF NOT EXISTS articles (
    id SERIAL PRIMARY KEY,
    article_code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100),
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    warp_count NUMERIC(10, 2),
    weft_count NUMERIC(10, 2),
    width NUMERIC(10, 2),
    picks_per_inch NUMERIC(10, 2),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_articles_code ON articles(article_code);
CREATE INDEX IF NOT EXISTS idx_articles_factory ON articles(factory_id);

-- 7. Orders Table
CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY,
    order_number VARCHAR(50) NOT NULL UNIQUE,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    article_id INT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
    customer_name VARCHAR(100),
    total_length NUMERIC(10, 2) NOT NULL,
    produced_length NUMERIC(10, 2) DEFAULT 0,
    remaining_length NUMERIC(10, 2),
    start_date TIMESTAMPTZ,
    target_date TIMESTAMPTZ,
    completion_date TIMESTAMPTZ,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_orders_number ON orders(order_number);
CREATE INDEX IF NOT EXISTS idx_orders_factory_status ON orders(factory_id, status);

-- 8. Employees Table
CREATE TABLE IF NOT EXISTS employees (
    id SERIAL PRIMARY KEY,
    employee_id VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    role_id INT REFERENCES roles(id) ON DELETE SET NULL,
    type VARCHAR(30) NOT NULL CHECK (type IN ('weaver', 'supervisor', 'technician', 'other')),
    phone VARCHAR(30),
    email VARCHAR(255),
    shift VARCHAR(10) CHECK (shift IN ('A', 'B', 'C', 'flexible')),
    is_active BOOLEAN DEFAULT TRUE,
    hired_date DATE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_employees_emp_id ON employees(employee_id);
CREATE INDEX IF NOT EXISTS idx_employees_factory ON employees(factory_id);
CREATE INDEX IF NOT EXISTS idx_employees_role ON employees(role_id);

-- 9. Beams Table
CREATE TABLE IF NOT EXISTS beams (
    id SERIAL PRIMARY KEY,
    beam_number VARCHAR(50) NOT NULL,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    order_id INT REFERENCES orders(id) ON DELETE SET NULL,
    total_length NUMERIC(10, 2) NOT NULL,
    used_length NUMERIC(10, 2) DEFAULT 0,
    remaining_length NUMERIC(10, 2),
    warp_count NUMERIC(10, 2),
    status VARCHAR(20) DEFAULT 'available' CHECK (status IN ('available', 'in_use', 'exhausted')),
    assigned_loom_id INT,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_factory_beam UNIQUE(factory_id, beam_number)
);
CREATE INDEX IF NOT EXISTS idx_beams_status ON beams(status);

-- 10. Looms Table
CREATE TABLE IF NOT EXISTS looms (
    id SERIAL PRIMARY KEY,
    loom_number VARCHAR(50) NOT NULL,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    loom_group VARCHAR(50) DEFAULT NULL,
    article_id INT REFERENCES articles(id) ON DELETE SET NULL,
    order_id INT REFERENCES orders(id) ON DELETE SET NULL,
    beam_id INT REFERENCES beams(id) ON DELETE SET NULL,
    assigned_weaver_id INT REFERENCES employees(id) ON DELETE SET NULL,
    status VARCHAR(20) DEFAULT 'offline' CHECK (status IN ('running', 'stopped', 'waiting', 'offline', 'maintenance')),
    rpm INT DEFAULT 0,
    efficiency NUMERIC(5, 2) DEFAULT 0,
    current_picks BIGINT DEFAULT 0,
    target_picks BIGINT,
    is_active BOOLEAN DEFAULT TRUE,
    last_online TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_factory_loom UNIQUE(factory_id, loom_number)
);
CREATE INDEX IF NOT EXISTS idx_looms_status ON looms(status);
CREATE INDEX IF NOT EXISTS idx_looms_weaver ON looms(assigned_weaver_id);
CREATE INDEX IF NOT EXISTS idx_looms_factory_group ON looms(factory_id, loom_group);

-- Add Foreign Key for Beams assigned_loom_id
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_beams_loom'
    ) THEN
        ALTER TABLE beams ADD CONSTRAINT fk_beams_loom
            FOREIGN KEY (assigned_loom_id) REFERENCES looms(id) ON DELETE SET NULL;
    END IF;
END $$;

-- 11. Loom Groups Table
CREATE TABLE IF NOT EXISTS loom_groups (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    description TEXT DEFAULT '',
    assigned_employee_id INT REFERENCES employees(id) ON DELETE SET NULL,
    assigned_employee_name VARCHAR(100) DEFAULT '',
    looms INT[] DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_factory_loom_group UNIQUE(factory_id, name)
);

-- 12. Loom Logs Table
CREATE TABLE IF NOT EXISTS loom_logs (
    id SERIAL PRIMARY KEY,
    loom_id INT NOT NULL REFERENCES looms(id) ON DELETE CASCADE,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(20) NOT NULL CHECK (status IN ('running', 'stopped', 'waiting', 'offline')),
    rpm INT,
    picks BIGINT,
    stop_reason VARCHAR(30) CHECK (stop_reason IN ('warp_break', 'filling_break', 'power_failure', 'maintenance', 'other', NULL)),
    efficiency NUMERIC(5, 2),
    shift VARCHAR(5) CHECK (shift IN ('A', 'B', 'C'))
);
CREATE INDEX IF NOT EXISTS idx_loom_logs_loom_ts ON loom_logs(loom_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_loom_logs_factory_ts ON loom_logs(factory_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_loom_logs_ts ON loom_logs(timestamp DESC);

-- 13. Compressors Table
CREATE TABLE IF NOT EXISTS compressors (
    id SERIAL PRIMARY KEY,
    compressor_number VARCHAR(50) NOT NULL,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    status VARCHAR(20) DEFAULT 'stopped' CHECK (status IN ('running', 'stopped', 'maintenance')),
    current_pressure NUMERIC(8, 2),
    target_pressure NUMERIC(8, 2),
    runtime_hours NUMERIC(10, 2) DEFAULT 0,
    last_maintenance TIMESTAMPTZ,
    next_maintenance TIMESTAMPTZ,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_factory_compressor UNIQUE(factory_id, compressor_number)
);

-- 14. Compressor Logs Table
CREATE TABLE IF NOT EXISTS compressor_logs (
    id SERIAL PRIMARY KEY,
    compressor_id INT NOT NULL REFERENCES compressors(id) ON DELETE CASCADE,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    pressure NUMERIC(8, 2),
    runtime_minutes INT,
    energy_kwh NUMERIC(10, 2),
    status VARCHAR(20) CHECK (status IN ('running', 'stopped'))
);
CREATE INDEX IF NOT EXISTS idx_comp_logs_comp_ts ON compressor_logs(compressor_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_comp_logs_factory_ts ON compressor_logs(factory_id, timestamp DESC);

-- 15. Power Logs Table
CREATE TABLE IF NOT EXISTS power_logs (
    id SERIAL PRIMARY KEY,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    phase_r JSONB,
    phase_y JSONB,
    phase_b JSONB,
    frequency NUMERIC(6, 2),
    total_kwh NUMERIC(12, 2),
    loom_id INT REFERENCES looms(id) ON DELETE SET NULL,
    compressor_id INT REFERENCES compressors(id) ON DELETE SET NULL,
    section VARCHAR(50),
    shift VARCHAR(5) CHECK (shift IN ('A', 'B', 'C'))
);
CREATE INDEX IF NOT EXISTS idx_power_logs_factory_ts ON power_logs(factory_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_power_logs_loom_ts ON power_logs(loom_id, timestamp DESC);

-- 16. Humidity Logs Table
CREATE TABLE IF NOT EXISTS humidity_logs (
    id SERIAL PRIMARY KEY,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    humidity NUMERIC(5, 2) NOT NULL,
    temperature NUMERIC(5, 2) NOT NULL,
    sensor_id VARCHAR(50),
    location VARCHAR(100)
);
CREATE INDEX IF NOT EXISTS idx_humidity_logs_factory_ts ON humidity_logs(factory_id, timestamp DESC);

-- 17. Alerts Table
CREATE TABLE IF NOT EXISTS alerts (
    id SERIAL PRIMARY KEY,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL CHECK (type IN ('power_imbalance', 'machine_offline', 'humidity_threshold', 'compressor_maintenance', 'long_stop', 'abnormal_consumption')),
    severity VARCHAR(20) DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    message TEXT NOT NULL,
    loom_id INT REFERENCES looms(id) ON DELETE SET NULL,
    compressor_id INT REFERENCES compressors(id) ON DELETE SET NULL,
    is_resolved BOOLEAN DEFAULT FALSE,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_alerts_factory_ts ON alerts(factory_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_resolved ON alerts(is_resolved);

-- 18. Attendance Table
CREATE TABLE IF NOT EXISTS attendance (
    id SERIAL PRIMARY KEY,
    employee_id INT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    punch_in TIMESTAMPTZ,
    punch_out TIMESTAMPTZ,
    total_hours NUMERIC(5, 2),
    assigned_loom_id INT REFERENCES looms(id) ON DELETE SET NULL,
    shift VARCHAR(5) CHECK (shift IN ('A', 'B', 'C')),
    status VARCHAR(20) DEFAULT 'present' CHECK (status IN ('present', 'absent', 'half_day'))
);
CREATE INDEX IF NOT EXISTS idx_attendance_emp_date ON attendance(employee_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_factory_date ON attendance(factory_id, date DESC);

-- 19. Punch Logs Table
CREATE TABLE IF NOT EXISTS punch_logs (
    id SERIAL PRIMARY KEY,
    employee_id INT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    punch_type VARCHAR(10) NOT NULL CHECK (punch_type IN ('IN', 'OUT')),
    device_id VARCHAR(50)
);
CREATE INDEX IF NOT EXISTS idx_punch_logs_emp_ts ON punch_logs(employee_id, timestamp DESC);

-- 20. Long Stops Table
CREATE TABLE IF NOT EXISTS long_stops (
    id SERIAL PRIMARY KEY,
    loom_id INT NOT NULL REFERENCES looms(id) ON DELETE CASCADE,
    factory_id INT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ,
    duration_minutes INT,
    reason VARCHAR(30) CHECK (reason IN ('warp_break', 'filling_break', 'power_failure', 'maintenance', 'other')),
    shift VARCHAR(5) CHECK (shift IN ('A', 'B', 'C')),
    resolved BOOLEAN DEFAULT FALSE,
    notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_long_stops_loom_ts ON long_stops(loom_id, start_time DESC);

-- 21. Raw Data Table
CREATE TABLE IF NOT EXISTS raw_data (
    id SERIAL PRIMARY KEY,
    aircon JSONB,
    shifts JSONB,
    long_stops JSONB,
    wop JSONB,
    order_data JSONB,
    date VARCHAR(20),
    time VARCHAR(20),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 22. Settings Table
CREATE TABLE IF NOT EXISTS settings (
    id SERIAL PRIMARY KEY,
    factory_id INT NOT NULL UNIQUE REFERENCES factories(id) ON DELETE CASCADE,
    shift_timings JSONB DEFAULT '{"shift_a":{"name":"Shift A","start":"06:00","end":"14:00"},"shift_b":{"name":"Shift B","start":"14:00","end":"22:00"},"shift_c":{"name":"Shift C","start":"22:00","end":"06:00"}}'::jsonb,
    thresholds JSONB DEFAULT '{}'::jsonb,
    whatsapp JSONB DEFAULT '{"enabled":false,"phone_numbers":[]}'::jsonb,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS settings_factory_id_key ON settings(factory_id);
