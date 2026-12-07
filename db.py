"""SQLite database: every table the app stores, in one place.

Open /admin (Data map) to see the same list inside the website.
"""
import os
import sqlite3

DB_PATH = os.environ.get("DB_PATH", "healthcare.db")

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    age INTEGER,
    gender TEXT,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS predictions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    symptoms TEXT NOT NULL,          -- JSON list
    top_results TEXT NOT NULL,       -- JSON list of {name, confidence}
    disease TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS health_checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    height_cm REAL, weight_kg REAL, bmi REAL,
    systolic INTEGER, diastolic INTEGER,
    sugar_fasting INTEGER, pulse INTEGER, temperature_f REAL, spo2 INTEGER,
    results TEXT NOT NULL,           -- JSON list of {label, value, status, note}
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS prescriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    doctor_name TEXT,
    visit_date TEXT,
    notes TEXT,
    stored_name TEXT,                -- file name inside uploads/<user_id>/
    original_name TEXT,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    doctor_id INTEGER NOT NULL,
    slot TEXT NOT NULL,
    patient_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    disease TEXT,
    meet_link TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (doctor_id, slot)
);
CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    place_id TEXT NOT NULL,          -- OpenStreetMap id, e.g. node/123
    place_name TEXT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (place_id, user_id)
);
"""

# Shown on the admin "Data map" and the user's "My data" page.
DATA_MAP = [
    ("users", "Account: name, email, phone, age, gender, password (stored only as a secure hash, never plain text)"),
    ("predictions", "Each disease prediction a logged-in user runs: symptoms, top 3 results, date"),
    ("health_checks", "Health check readings: height, weight, BMI, blood pressure, sugar, pulse, temperature, SpO2 and the result"),
    ("prescriptions", "Past prescriptions: doctor, hospital, visit date, diagnosis, medicines (name, dose, timing, days), notes; added by the user or written by the online doctor. The photo/PDF itself is in the uploads/ folder"),
    ("bookings", "Online consult bookings: doctor, time slot, patient name, phone, disease, Google Meet link"),
    ("reviews", "Star ratings and comments users give to nearby doctors and clinics"),
]


def connect():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init():
    with connect() as conn:
        conn.executescript(SCHEMA)
        # Columns added later (older databases get them here).
        have = {r["name"] for r in conn.execute("PRAGMA table_info(prescriptions)")}
        for col, kind in [("hospital", "TEXT"), ("diagnosis", "TEXT"), ("medicines", "TEXT"),
                          ("source", "TEXT DEFAULT 'self'"), ("booking_id", "INTEGER")]:
            if col not in have:
                conn.execute(f"ALTER TABLE prescriptions ADD COLUMN {col} {kind}")
