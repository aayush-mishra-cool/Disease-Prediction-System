import ast
import os
import sqlite3
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd
from flask import Flask, abort, jsonify, redirect, render_template, request, session, url_for
from fuzzywuzzy import process
from sklearn.ensemble import RandomForestClassifier

import doctors as D

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "change-me-in-production")
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "admin123")
TZ = ZoneInfo("Asia/Kolkata")
DB_PATH = os.environ.get("DB_PATH", "bookings.db")


def norm(name):
    """Normalise a disease name so all CSV files match each other
    (they differ in spaces and spelling, e.g. 'Diabetes ' vs 'Diabetes')."""
    return " ".join(str(name).split()).replace("diseae", "disease").lower()


# ---------- Data ----------
training = pd.read_csv("dataset/Training.csv")
description = pd.read_csv("dataset/description.csv")
precautions = pd.read_csv("dataset/precautions_df.csv")
medications = pd.read_csv("dataset/medications.csv")
diets = pd.read_csv("dataset/diets.csv")
workout = pd.read_csv("dataset/workout_df.csv").rename(columns={"disease": "Disease"})
for df in (description, precautions, medications, diets, workout):
    df["key"] = df["Disease"].map(norm)

# Pretty display name for each disease, taken from description.csv.
DISPLAY = {k: " ".join(n.split()) for k, n in zip(description["key"], description["Disease"])}

SYMPTOM_COLUMNS = [c for c in training.columns if c != "prognosis"]
# 'skin_rash' -> 'skin rash'
SYMPTOM_LABELS = [" ".join(c.replace("_", " ").split()) for c in SYMPTOM_COLUMNS]
SYMPTOM_INDEX = {label: i for i, label in enumerate(SYMPTOM_LABELS)}
# The CSV has a duplicate column "fluid_overload.1": hide it from the picker.
SYMPTOM_CHOICES = sorted(l for l in SYMPTOM_LABELS if not l.endswith(".1"))

# ---------- Model ----------
# Trained at start-up (takes about a second) so it always matches the installed
# scikit-learn version, instead of loading an old pickle.
model = RandomForestClassifier(n_estimators=100, random_state=42)
model.fit(training[SYMPTOM_COLUMNS].values, training["prognosis"].map(norm))


def predict_top(symptoms, k=3):
    vec = np.zeros(len(SYMPTOM_COLUMNS))
    for s in symptoms:
        vec[SYMPTOM_INDEX[s]] = 1
    proba = model.predict_proba([vec])[0]
    # Keep the best one, plus others only if the model gives them at least 1%.
    order = [i for n, i in enumerate(np.argsort(proba)[::-1][:k]) if n == 0 or proba[i] >= 0.01]
    return [{"key": model.classes_[i], "name": DISPLAY.get(model.classes_[i], model.classes_[i]),
             "confidence": round(float(proba[i]) * 100, 1)} for i in order]


def as_list(value):
    try:
        return list(ast.literal_eval(value))
    except (ValueError, SyntaxError):
        return [value]


def information(key):
    def rows(df):
        return df[df["key"] == key]

    desc = " ".join(rows(description)["Description"])
    prec = rows(precautions)[["Precaution_1", "Precaution_2", "Precaution_3", "Precaution_4"]]
    prec = [p for p in prec.values[0] if isinstance(p, str)] if len(prec) else []
    meds = as_list(rows(medications)["Medication"].iloc[0]) if len(rows(medications)) else []
    diet = as_list(rows(diets)["Diet"].iloc[0]) if len(rows(diets)) else []
    work = list(rows(workout)["workout"])
    return desc, prec, meds, diet, work


def correct_spelling(symptom):
    match, score = process.extractOne(symptom, SYMPTOM_CHOICES)
    return match if score >= 80 else None


# ---------- Online consult bookings ----------
def db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


with db() as conn:
    conn.execute("""CREATE TABLE IF NOT EXISTS bookings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        doctor_id INTEGER NOT NULL, slot TEXT NOT NULL,
        patient_name TEXT NOT NULL, phone TEXT NOT NULL, disease TEXT,
        meet_link TEXT, created_at TEXT NOT NULL,
        UNIQUE (doctor_id, slot))""")


def doctor_by_id(doc_id):
    return next((d for d in D.ONLINE_DOCTORS if d["id"] == doc_id), None)


def free_slots(doc, days=2, limit=6):
    """Next free online slots for a doctor, in India time."""
    now = datetime.now(TZ)
    with db() as conn:
        taken = {r["slot"] for r in conn.execute("SELECT slot FROM bookings WHERE doctor_id=?", (doc["id"],))}
    out = []
    for day in range(days + 1):
        date = (now + timedelta(days=day)).date()
        for start, end in doc["hours"]:
            t = datetime.combine(date, datetime.strptime(start, "%H:%M").time(), TZ)
            stop = datetime.combine(date, datetime.strptime(end, "%H:%M").time(), TZ)
            while t < stop:
                if t > now + timedelta(minutes=15) and t.isoformat() not in taken:
                    out.append(t)
                    if len(out) >= limit:
                        return out
                t += timedelta(minutes=D.SLOT_MINUTES)
    return out


def online_panel(specialist):
    panel = []
    for doc in D.ONLINE_DOCTORS:
        slots = free_slots(doc)
        panel.append({**doc, "slots": [{"value": s.isoformat(), "label": s.strftime("%a %d %b, %I:%M %p")} for s in slots]})
    # Doctors of the right speciality first, then whoever is free soonest.
    panel.sort(key=lambda d: (d["speciality"].split()[0] not in specialist,
                              d["slots"][0]["value"] if d["slots"] else "9999"))
    with_slots = [d for d in panel if d["slots"]]
    if with_slots:
        min(with_slots, key=lambda d: d["slots"][0]["value"])["earliest"] = True
    return panel


# ---------- Routes ----------
@app.route("/")
def index():
    return render_template("index.html", all_symptoms=SYMPTOM_CHOICES)


@app.route("/predict", methods=["GET", "POST"])
def predict():
    if request.method == "GET":
        return redirect(url_for("index"))

    raw = request.form.getlist("symptoms")
    if len(raw) == 1 and "," in raw[0]:  # typed as "a, b, c"
        raw = raw[0].split(",")
    raw = [s.strip().strip("[]' ").replace("_", " ") for s in raw if s.strip()]
    if not raw:
        return render_template("index.html", all_symptoms=SYMPTOM_CHOICES,
                               message="Please select at least one symptom.")

    corrected = []
    for s in raw:
        c = correct_spelling(s)
        if not c:
            return render_template("index.html", all_symptoms=SYMPTOM_CHOICES,
                                   message=f"Symptom '{s}' not found in the database.")
        if c not in corrected:
            corrected.append(c)

    top = predict_top(corrected)
    key = top[0]["key"]
    dis_des, my_precautions, meds, diet, work = information(key)
    specialist, osm_speciality = D.SPECIALIST.get(key, ("General Physician", "general"))
    fee = D.FEE_RANGE.get(osm_speciality, D.FEE_RANGE["general"])

    return render_template(
        "index.html", all_symptoms=SYMPTOM_CHOICES, symptoms=corrected, top=top,
        predicted_disease=top[0]["name"], disease_key=key, dis_des=dis_des,
        my_precautions=my_precautions, medications=meds, my_diet=diet, workout=work,
        specialist=specialist, osm_speciality=osm_speciality, fee=fee,
        is_mild=key in D.MILD, is_emergency=key in D.EMERGENCY,
        online_doctors=online_panel(specialist) if key in D.MILD else [])


@app.route("/api/book", methods=["POST"])
def book():
    data = request.get_json(silent=True) or request.form
    doc = doctor_by_id(int(data.get("doctor_id", 0) or 0))
    name = (data.get("name") or "").strip()
    phone = (data.get("phone") or "").strip()
    slot = data.get("slot") or ""
    if not doc or not name or not phone:
        return jsonify(error="Name, phone and doctor are required."), 400
    if slot not in {s.isoformat() for s in free_slots(doc, limit=200)}:
        return jsonify(error="This slot is no longer free. Please pick another."), 409
    try:
        with db() as conn:
            cur = conn.execute(
                "INSERT INTO bookings (doctor_id, slot, patient_name, phone, disease, created_at) VALUES (?,?,?,?,?,?)",
                (doc["id"], slot, name, phone, data.get("disease", ""), datetime.now(TZ).isoformat()))
    except sqlite3.IntegrityError:
        return jsonify(error="This slot was just booked. Please pick another."), 409
    return jsonify(id=cur.lastrowid, status_url=url_for("booking_status", booking_id=cur.lastrowid))


@app.route("/booking/<int:booking_id>")
def booking_status(booking_id):
    with db() as conn:
        b = conn.execute("SELECT * FROM bookings WHERE id=?", (booking_id,)).fetchone()
    if not b:
        abort(404)
    slot = datetime.fromisoformat(b["slot"]).strftime("%A %d %B, %I:%M %p")
    return render_template("booking.html", b=b, doc=doctor_by_id(b["doctor_id"]), slot=slot)


@app.route("/admin", methods=["GET", "POST"])
def admin():
    if request.method == "POST" and "password" in request.form:
        session["admin"] = request.form["password"] == ADMIN_PASSWORD
    if not session.get("admin"):
        return render_template("admin.html", login=True)
    if request.method == "POST" and "booking_id" in request.form:
        link = request.form.get("meet_link", "").strip()
        if link and not link.startswith("https://"):
            link = ""  # only allow real https links (blocks javascript: links)
        with db() as conn:
            conn.execute("UPDATE bookings SET meet_link=? WHERE id=?", (link, request.form["booking_id"]))
    with db() as conn:
        rows = conn.execute("SELECT * FROM bookings ORDER BY slot").fetchall()
    bookings = [{**dict(r), "doctor": (doctor_by_id(r["doctor_id"]) or {}).get("name", "?"),
                 "slot_label": datetime.fromisoformat(r["slot"]).strftime("%a %d %b, %I:%M %p")} for r in rows]
    return render_template("admin.html", bookings=bookings)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=os.environ.get("DEBUG") == "1")
