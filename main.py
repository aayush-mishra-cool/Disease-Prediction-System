import json
import os
import uuid
from datetime import datetime, timedelta
from functools import wraps
from zoneinfo import ZoneInfo

from flask import (Flask, abort, flash, jsonify, redirect, render_template, request,
                   send_from_directory, session, url_for)
from werkzeug.security import check_password_hash, generate_password_hash

import chatbot
import db
import doctors as D
import predictor as P

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "change-me-in-production")
app.config["MAX_CONTENT_LENGTH"] = 8 * 1024 * 1024  # 8 MB uploads
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "admin123")
UPLOAD_DIR = os.environ.get("UPLOAD_DIR", "uploads")
ALLOWED_EXT = {"png", "jpg", "jpeg", "webp", "pdf"}
TZ = ZoneInfo("Asia/Kolkata")

db.init()


def now():
    return datetime.now(TZ)


# ---------- Users ----------
def current_user():
    uid = session.get("user_id")
    if not uid:
        return None
    with db.connect() as conn:
        return conn.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()


def login_required(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        if not session.get("user_id"):
            flash("Please log in first.")
            return redirect(url_for("login", next=request.path))
        return view(*args, **kwargs)
    return wrapper


@app.context_processor
def inject_globals():
    return {"user": current_user(), "chat_mode": chatbot.mode(),
            "n_diseases": len(P.model.classes_), "n_symptoms": len(P.SYMPTOM_CHOICES)}


@app.route("/register", methods=["GET", "POST"])
def register():
    if request.method == "POST":
        f = request.form
        name, email, password = f.get("name", "").strip(), f.get("email", "").strip().lower(), f.get("password", "")
        if not name or "@" not in email or len(password) < 6:
            flash("Enter your name, a valid email and a password of at least 6 characters.")
            return render_template("auth.html", mode="register", form=f)
        try:
            with db.connect() as conn:
                cur = conn.execute(
                    "INSERT INTO users (name, email, phone, age, gender, password_hash, created_at) VALUES (?,?,?,?,?,?,?)",
                    (name, email, f.get("phone", "").strip(), f.get("age") or None, f.get("gender") or None,
                     generate_password_hash(password), now().isoformat()))
        except db.sqlite3.IntegrityError:
            flash("An account with this email already exists. Please log in.")
            return render_template("auth.html", mode="register", form=f)
        session["user_id"] = cur.lastrowid
        return redirect(url_for("index"))
    return render_template("auth.html", mode="register", form={})


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        email = request.form.get("email", "").strip().lower()
        with db.connect() as conn:
            u = conn.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
        if not u or not check_password_hash(u["password_hash"], request.form.get("password", "")):
            flash("Wrong email or password.")
            return render_template("auth.html", mode="login", form=request.form)
        session["user_id"] = u["id"]
        nxt = request.args.get("next", "")
        return redirect(nxt if nxt.startswith("/") and not nxt.startswith("//") else url_for("index"))
    return render_template("auth.html", mode="login", form={})


@app.route("/logout")
def logout():
    session.pop("user_id", None)
    return redirect(url_for("index"))


# ---------- Prediction ----------
@app.route("/")
def index():
    """The 3D anatomy explorer (built from frontend/ into static/anatomy)."""
    built = os.path.join(app.static_folder, "anatomy", "index.html")
    if os.path.exists(built):
        return send_from_directory(os.path.join(app.static_folder, "anatomy"), "index.html")
    return render_template("home.html")


@app.route("/home")
def home_classic():
    return render_template("home.html")


@app.route("/check")
def check():
    return render_template("check.html", all_symptoms=P.SYMPTOM_CHOICES)


def disease_context(key):
    """Specialist, fee and flags for a disease key (used by result, doctors and consult pages)."""
    if key not in D.SPECIALIST:
        return None
    specialist, osm = D.SPECIALIST[key]
    return {"key": key, "name": P.DISPLAY.get(key, key), "specialist": specialist, "osm_speciality": osm,
            "fee": D.FEE_RANGE.get(osm, D.FEE_RANGE["general"]), "is_mild": key in D.MILD,
            "is_emergency": key in D.EMERGENCY}


def all_diseases():
    return sorted(((k, P.DISPLAY.get(k, k)) for k in D.SPECIALIST), key=lambda x: x[1])


@app.route("/doctors")
def doctors_page():
    ctx = disease_context(request.args.get("d", ""))
    return render_template("doctors.html", ctx=ctx, diseases=all_diseases())


@app.route("/consult")
def consult_page():
    ctx = disease_context(request.args.get("d", ""))
    specialist = ctx["specialist"] if ctx else "General Physician"
    return render_template("consult.html", ctx=ctx, online_doctors=online_panel(specialist),
                           consult_length=D.CONSULT_LENGTH, minor=sorted(P.DISPLAY.get(k, k) for k in D.MILD))


@app.route("/predict", methods=["GET", "POST"])
def predict():
    if request.method == "GET":
        return redirect(url_for("check"))

    raw = request.form.getlist("symptoms")
    if len(raw) == 1 and "," in raw[0]:  # typed as "a, b, c"
        raw = raw[0].split(",")
    raw = [s.strip().strip("[]' ").replace("_", " ") for s in raw if s.strip()]
    if not raw:
        return render_template("check.html", all_symptoms=P.SYMPTOM_CHOICES, message="Please select at least one symptom.")

    corrected = []
    for s in raw:
        c = P.correct_spelling(s)
        if not c:
            return render_template("check.html", all_symptoms=P.SYMPTOM_CHOICES,
                                   message=f"Symptom '{s}' not found in the database.")
        if c not in corrected:
            corrected.append(c)

    top = P.predict_top(corrected)
    key = top[0]["key"]
    regions = D.REGION.get(key, [])

    if session.get("user_id"):
        with db.connect() as conn:
            conn.execute("INSERT INTO predictions (user_id, symptoms, top_results, disease, created_at) VALUES (?,?,?,?,?)",
                         (session["user_id"], json.dumps(corrected),
                          json.dumps([{"name": t["name"], "confidence": t["confidence"]} for t in top]),
                          top[0]["name"], now().isoformat()))

    return render_template(
        "result.html", symptoms=corrected, top=top, predicted_disease=top[0]["name"], info=P.information(key),
        ctx=disease_context(key), regions=regions, region_labels=[D.PART_LABEL[r] for r in regions])


# ---------- Online consult ----------
def doctor_by_id(doc_id):
    return next((d for d in D.ONLINE_DOCTORS if d["id"] == doc_id), None)


def free_slots(doc, days=2, limit=6):
    """Next free online slots for a doctor, in India time."""
    t_now = now()
    with db.connect() as conn:
        taken = {r["slot"] for r in conn.execute("SELECT slot FROM bookings WHERE doctor_id=?", (doc["id"],))}
    out = []
    for day in range(days + 1):
        date = (t_now + timedelta(days=day)).date()
        for start, end in doc["hours"]:
            t = datetime.combine(date, datetime.strptime(start, "%H:%M").time(), TZ)
            stop = datetime.combine(date, datetime.strptime(end, "%H:%M").time(), TZ)
            while t < stop:
                if t > t_now + timedelta(minutes=15) and t.isoformat() not in taken:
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


@app.route("/api/book", methods=["POST"])
def book():
    data = request.get_json(silent=True) or request.form
    try:
        doc = doctor_by_id(int(data.get("doctor_id", 0) or 0))
    except (TypeError, ValueError):
        doc = None
    name = (data.get("name") or "").strip()
    phone = (data.get("phone") or "").strip()
    slot = data.get("slot") or ""
    if not doc or not name or not phone:
        return jsonify(error="Name, phone and doctor are required."), 400
    if slot not in {s.isoformat() for s in free_slots(doc, limit=200)}:
        return jsonify(error="This slot is no longer free. Please pick another."), 409
    try:
        with db.connect() as conn:
            cur = conn.execute(
                "INSERT INTO bookings (user_id, doctor_id, slot, patient_name, phone, disease, created_at) VALUES (?,?,?,?,?,?,?)",
                (session.get("user_id"), doc["id"], slot, name, phone, data.get("disease", ""), now().isoformat()))
    except db.sqlite3.IntegrityError:
        return jsonify(error="This slot was just booked. Please pick another."), 409
    return jsonify(id=cur.lastrowid, status_url=url_for("booking_status", booking_id=cur.lastrowid))


@app.route("/booking/<int:booking_id>")
def booking_status(booking_id):
    with db.connect() as conn:
        b = conn.execute("SELECT * FROM bookings WHERE id=?", (booking_id,)).fetchone()
    if not b:
        abort(404)
    slot = datetime.fromisoformat(b["slot"]).strftime("%A %d %B, %I:%M %p")
    with db.connect() as conn:
        rx = conn.execute("SELECT * FROM prescriptions WHERE booking_id=? AND source='doctor'", (booking_id,)).fetchone()
    meds = json.loads(rx["medicines"] or "[]") if rx else []
    return render_template("booking.html", b=b, doc=doctor_by_id(b["doctor_id"]), slot=slot,
                           consult_length=D.CONSULT_LENGTH, rx=rx, meds=meds)


# ---------- Reviews of nearby doctors ----------
@app.route("/api/reviews")
def reviews_summary():
    ids = [i for i in request.args.get("ids", "").split(",") if i][:100]
    if not ids:
        return jsonify({})
    with db.connect() as conn:
        rows = conn.execute(
            f"SELECT place_id, AVG(rating) avg, COUNT(*) n FROM reviews WHERE place_id IN ({','.join('?' * len(ids))}) GROUP BY place_id",
            ids).fetchall()
    return jsonify({r["place_id"]: {"avg": round(r["avg"], 1), "count": r["n"]} for r in rows})


@app.route("/api/reviews/<path:place_id>")
def reviews_list(place_id):
    with db.connect() as conn:
        rows = conn.execute("""SELECT r.rating, r.comment, r.created_at, u.name FROM reviews r JOIN users u ON u.id=r.user_id
                               WHERE place_id=? ORDER BY r.created_at DESC LIMIT 20""", (place_id,)).fetchall()
    return jsonify([{"rating": r["rating"], "comment": r["comment"], "name": r["name"].split()[0],
                     "date": r["created_at"][:10]} for r in rows])


@app.route("/api/reviews", methods=["POST"])
def add_review():
    if not session.get("user_id"):
        return jsonify(error="Please log in to rate."), 401
    data = request.get_json(silent=True) or {}
    try:
        rating = int(data.get("rating", 0))
    except ValueError:
        rating = 0
    place_id = str(data.get("place_id", ""))[:40]
    if not place_id or not 1 <= rating <= 5:
        return jsonify(error="Pick 1 to 5 stars."), 400
    with db.connect() as conn:
        conn.execute("""INSERT INTO reviews (place_id, place_name, user_id, rating, comment, created_at) VALUES (?,?,?,?,?,?)
                        ON CONFLICT(place_id, user_id) DO UPDATE SET rating=excluded.rating, comment=excluded.comment,
                        created_at=excluded.created_at""",
                     (place_id, str(data.get("place_name", ""))[:120], session["user_id"], rating,
                      str(data.get("comment", "")).strip()[:500], now().isoformat()))
    return jsonify(ok=True)


# ---------- Health check ----------
def assess(v):
    """Simple, standard adult ranges. Returns a list of results."""
    out = []

    def add(label, value, status, note):
        out.append({"label": label, "value": value, "status": status, "note": note})

    if v.get("height_cm") and v.get("weight_kg"):
        bmi = round(v["weight_kg"] / (v["height_cm"] / 100) ** 2, 1)
        v["bmi"] = bmi
        if bmi < 18.5:
            add("BMI", bmi, "warn", "Underweight. Eat more protein and calories, ask a doctor if you are losing weight.")
        elif bmi < 23:
            add("BMI", bmi, "good", "Healthy weight for Indian adults (18.5-22.9).")
        elif bmi < 25:
            add("BMI", bmi, "warn", "Overweight (23-24.9 for Indians). Walk 30 min a day, cut sugar and fried food.")
        else:
            add("BMI", bmi, "bad", "Obese range (25+). Plan diet and exercise with a doctor.")
    s, d = v.get("systolic"), v.get("diastolic")
    if s and d:
        if s >= 180 or d >= 120:
            add("Blood pressure", f"{s}/{d}", "bad", "Very high. Get medical help now.")
        elif s >= 140 or d >= 90:
            add("Blood pressure", f"{s}/{d}", "bad", "High BP. See a doctor, reduce salt.")
        elif s >= 120 or d >= 80:
            add("Blood pressure", f"{s}/{d}", "warn", "Slightly high. Less salt, more walking, check again in a week.")
        elif s < 90 or d < 60:
            add("Blood pressure", f"{s}/{d}", "warn", "Low BP. Drink water; see a doctor if you feel dizzy.")
        else:
            add("Blood pressure", f"{s}/{d}", "good", "Normal.")
    if v.get("sugar_fasting"):
        g = v["sugar_fasting"]
        if g < 70:
            add("Fasting sugar", f"{g} mg/dL", "bad", "Low sugar. Eat something sweet now and see a doctor.")
        elif g < 100:
            add("Fasting sugar", f"{g} mg/dL", "good", "Normal.")
        elif g < 126:
            add("Fasting sugar", f"{g} mg/dL", "warn", "Prediabetes range. Cut sugar, exercise, test HbA1c.")
        else:
            add("Fasting sugar", f"{g} mg/dL", "bad", "Diabetes range. Please see a doctor.")
    if v.get("pulse"):
        p = v["pulse"]
        status = "good" if 60 <= p <= 100 else "warn"
        add("Pulse", f"{p} bpm", status, "Normal resting pulse." if status == "good" else "Outside 60-100. Recheck at rest; see a doctor if it stays.")
    if v.get("temperature_f"):
        t = v["temperature_f"]
        if t >= 103:
            add("Temperature", f"{t} °F", "bad", "High fever. See a doctor today.")
        elif t >= 100.4:
            add("Temperature", f"{t} °F", "warn", "Fever. Rest, fluids; see a doctor if it lasts 2+ days.")
        elif t < 95:
            add("Temperature", f"{t} °F", "bad", "Too low. Keep warm and get medical help.")
        else:
            add("Temperature", f"{t} °F", "good", "Normal.")
    if v.get("spo2"):
        o = v["spo2"]
        if o >= 95:
            add("Oxygen (SpO2)", f"{o}%", "good", "Normal.")
        elif o >= 91:
            add("Oxygen (SpO2)", f"{o}%", "warn", "A bit low. Recheck; see a doctor if you feel breathless.")
        else:
            add("Oxygen (SpO2)", f"{o}%", "bad", "Low oxygen. Get medical help now.")
    return out


@app.route("/health-check", methods=["GET", "POST"])
def health_check():
    results, values = None, {}
    if request.method == "POST":
        def num(name, cast=float):
            try:
                x = cast(request.form.get(name, "").strip())
                return x if x > 0 else None
            except ValueError:
                return None
        values = {"height_cm": num("height_cm"), "weight_kg": num("weight_kg"), "systolic": num("systolic", int),
                  "diastolic": num("diastolic", int), "sugar_fasting": num("sugar_fasting", int),
                  "pulse": num("pulse", int), "temperature_f": num("temperature_f"), "spo2": num("spo2", int)}
        results = assess(values)
        if not results:
            flash("Fill at least one reading.")
        elif session.get("user_id"):
            with db.connect() as conn:
                conn.execute("""INSERT INTO health_checks (user_id, height_cm, weight_kg, bmi, systolic, diastolic,
                                sugar_fasting, pulse, temperature_f, spo2, results, created_at)
                                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
                             (session["user_id"], values["height_cm"], values["weight_kg"], values.get("bmi"),
                              values["systolic"], values["diastolic"], values["sugar_fasting"], values["pulse"],
                              values["temperature_f"], values["spo2"], json.dumps(results), now().isoformat()))
    return render_template("health.html", results=results, values=values)


# ---------- History, prescriptions, my data ----------
def fmt_date(iso):
    try:
        return datetime.fromisoformat(iso).strftime("%d %b %Y, %I:%M %p")
    except (TypeError, ValueError):
        return iso


app.jinja_env.filters["date"] = fmt_date


def fmt_day(iso):
    try:
        return datetime.fromisoformat(str(iso)[:10]).strftime("%d %b %Y")
    except (TypeError, ValueError):
        return iso


app.jinja_env.filters["day"] = fmt_day
app.jinja_env.filters["fromjson"] = json.loads


@app.route("/history")
@login_required
def history():
    uid = session["user_id"]
    with db.connect() as conn:
        preds = conn.execute("SELECT * FROM predictions WHERE user_id=? ORDER BY id DESC", (uid,)).fetchall()
        checks = conn.execute("SELECT * FROM health_checks WHERE user_id=? ORDER BY id DESC", (uid,)).fetchall()
        rx = conn.execute("SELECT * FROM prescriptions WHERE user_id=? ORDER BY id DESC", (uid,)).fetchall()
        bookings = conn.execute("SELECT * FROM bookings WHERE user_id=? ORDER BY slot DESC", (uid,)).fetchall()
    bookings = [{**dict(b), "doctor": (doctor_by_id(b["doctor_id"]) or {}).get("name", "?")} for b in bookings]
    return render_template("history.html", preds=preds, checks=checks, rx=rx, bookings=bookings)


def parse_medicines(form):
    """Medicine rows from the form: med_name[], med_dose[], med_time[], med_days[]."""
    meds = []
    for name, dose, when, days in zip(form.getlist("med_name"), form.getlist("med_dose"),
                                      form.getlist("med_time"), form.getlist("med_days")):
        if name.strip():
            meds.append({"name": name.strip()[:80], "dose": dose.strip()[:40], "time": when.strip()[:40], "days": days.strip()[:20]})
    return meds[:20]


def load_prescriptions(user_id):
    with db.connect() as conn:
        rows = conn.execute("SELECT * FROM prescriptions WHERE user_id=? ORDER BY COALESCE(visit_date, created_at) DESC, id DESC",
                            (user_id,)).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        try:
            d["meds"] = json.loads(r["medicines"] or "[]")
        except ValueError:
            d["meds"] = []
        out.append(d)
    return out


@app.route("/prescriptions", methods=["GET", "POST"])
@login_required
def prescriptions():
    if request.method == "GET":
        return render_template("prescriptions.html", rx=load_prescriptions(session["user_id"]),
                               diseases=[n for _, n in all_diseases()], today=now().date().isoformat())
    f = request.files.get("file")
    stored, original = None, None
    if f and f.filename:
        ext = f.filename.rsplit(".", 1)[-1].lower() if "." in f.filename else ""
        if ext not in ALLOWED_EXT:
            flash("Only images (PNG, JPG, WEBP) or PDF files are allowed.")
            return redirect(url_for("prescriptions"))
        folder = os.path.join(UPLOAD_DIR, str(session["user_id"]))
        os.makedirs(folder, exist_ok=True)
        stored, original = f"{uuid.uuid4().hex}.{ext}", f.filename[:120]
        f.save(os.path.join(folder, stored))
    form = request.form
    meds = parse_medicines(form)
    if not stored and not meds and not form.get("notes", "").strip():
        flash("Add at least one medicine, a note or a photo of the prescription.")
        return redirect(url_for("prescriptions"))
    with db.connect() as conn:
        conn.execute("""INSERT INTO prescriptions (user_id, doctor_name, hospital, visit_date, diagnosis, medicines, notes,
                        stored_name, original_name, source, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                     (session["user_id"], form.get("doctor_name", "").strip()[:120], form.get("hospital", "").strip()[:120],
                      form.get("visit_date", ""), form.get("diagnosis", "").strip()[:120], json.dumps(meds),
                      form.get("notes", "").strip()[:2000], stored, original, "self", now().isoformat()))
    flash("Prescription saved.")
    return redirect(url_for("prescriptions"))


@app.route("/prescriptions/<int:rx_id>/file")
@login_required
def prescription_file(rx_id):
    with db.connect() as conn:
        rx = conn.execute("SELECT * FROM prescriptions WHERE id=? AND user_id=?", (rx_id, session["user_id"])).fetchone()
    if not rx or not rx["stored_name"]:
        abort(404)
    return send_from_directory(os.path.abspath(os.path.join(UPLOAD_DIR, str(session["user_id"]))), rx["stored_name"])


@app.route("/prescriptions/<int:rx_id>/delete", methods=["POST"])
@login_required
def delete_prescription(rx_id):
    with db.connect() as conn:
        rx = conn.execute("SELECT * FROM prescriptions WHERE id=? AND user_id=?", (rx_id, session["user_id"])).fetchone()
        if rx:
            conn.execute("DELETE FROM prescriptions WHERE id=?", (rx_id,))
    if rx and rx["stored_name"]:
        try:
            os.remove(os.path.join(UPLOAD_DIR, str(session["user_id"]), rx["stored_name"]))
        except OSError:
            pass
    flash("Prescription deleted.")
    return redirect(url_for("prescriptions"))


@app.route("/my-data")
@login_required
def my_data():
    uid = session["user_id"]
    counts = {}
    with db.connect() as conn:
        for table, _ in db.DATA_MAP:
            col = "id" if table == "users" else "user_id"
            counts[table] = conn.execute(f"SELECT COUNT(*) FROM {table} WHERE {col}=?", (uid,)).fetchone()[0]
    return render_template("my_data.html", data_map=db.DATA_MAP, counts=counts)


@app.route("/my-data/export")
@login_required
def export_data():
    uid = session["user_id"]
    out = {}
    with db.connect() as conn:
        for table, _ in db.DATA_MAP:
            col = "id" if table == "users" else "user_id"
            rows = [dict(r) for r in conn.execute(f"SELECT * FROM {table} WHERE {col}=?", (uid,))]
            for r in rows:
                r.pop("password_hash", None)
            out[table] = rows
    resp = jsonify(out)
    resp.headers["Content-Disposition"] = "attachment; filename=my-health-data.json"
    return resp


@app.route("/my-data/delete", methods=["POST"])
@login_required
def delete_account():
    uid = session["user_id"]
    with db.connect() as conn:
        conn.execute("DELETE FROM users WHERE id=?", (uid,))  # other tables cascade
    folder = os.path.join(UPLOAD_DIR, str(uid))
    if os.path.isdir(folder):
        for name in os.listdir(folder):
            os.remove(os.path.join(folder, name))
        os.rmdir(folder)
    session.clear()
    flash("Your account and all your data were deleted.")
    return redirect(url_for("index"))


# ---------- Chatbot ----------
@app.route("/chat")
def chat():
    return render_template("chat.html", languages=chatbot.LANGUAGES, about=request.args.get("about", "")[:80])


@app.route("/api/chat", methods=["POST"])
def api_chat():
    data = request.get_json(silent=True) or {}
    history = data.get("history") or []
    if not isinstance(history, list):
        return jsonify(error="bad request"), 400
    history = [{"role": m.get("role"), "content": str(m.get("content", ""))[:2000]} for m in history if isinstance(m, dict)]
    return jsonify(reply=chatbot.reply(history, data.get("lang", "en-IN"), data.get("about") or None))


# ---------- Admin ----------
@app.route("/admin", methods=["GET", "POST"])
def admin():
    if request.method == "POST" and "password" in request.form:
        session["admin"] = request.form["password"] == ADMIN_PASSWORD
        if not session["admin"]:
            flash("Wrong admin password.")
    if not session.get("admin"):
        return render_template("admin.html", login=True)
    if request.method == "POST" and "rx_booking_id" in request.form:
        with db.connect() as conn:
            b = conn.execute("SELECT * FROM bookings WHERE id=?", (request.form["rx_booking_id"],)).fetchone()
            meds = parse_medicines(request.form)
            if b and b["user_id"] and (meds or request.form.get("notes", "").strip()):
                doc = doctor_by_id(b["doctor_id"]) or {}
                conn.execute("DELETE FROM prescriptions WHERE booking_id=? AND source='doctor'", (b["id"],))
                conn.execute("""INSERT INTO prescriptions (user_id, doctor_name, hospital, visit_date, diagnosis, medicines, notes,
                                source, booking_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)""",
                             (b["user_id"], doc.get("name", ""), "Online consult (Google Meet)", b["slot"][:10],
                              request.form.get("diagnosis", "").strip()[:120] or b["disease"], json.dumps(meds),
                              request.form.get("notes", "").strip()[:2000], "doctor", b["id"], now().isoformat()))
                flash(f"Prescription saved for booking #{b['id']}. The patient sees it on their Prescriptions page.")
            else:
                flash("Add at least one medicine or a note. Bookings made without login cannot get a prescription.")
    if request.method == "POST" and "booking_id" in request.form:
        link = request.form.get("meet_link", "").strip()
        if link and not link.startswith("https://"):
            link = ""  # only allow real https links (blocks javascript: links)
        with db.connect() as conn:
            conn.execute("UPDATE bookings SET meet_link=? WHERE id=?", (link, request.form["booking_id"]))
    with db.connect() as conn:
        counts = {t: conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t, _ in db.DATA_MAP}
        rows = conn.execute("SELECT * FROM bookings ORDER BY slot DESC").fetchall()
        users = conn.execute("SELECT id, name, email, phone, age, gender, created_at FROM users ORDER BY id DESC LIMIT 50").fetchall()
        preds = conn.execute("""SELECT p.*, u.name FROM predictions p JOIN users u ON u.id=p.user_id
                                ORDER BY p.id DESC LIMIT 50""").fetchall()
        top_diseases = conn.execute("""SELECT disease, COUNT(*) n FROM predictions GROUP BY disease
                                       ORDER BY n DESC LIMIT 8""").fetchall()
    with db.connect() as conn:
        rx_done = {r[0] for r in conn.execute("SELECT booking_id FROM prescriptions WHERE source='doctor'")}
    bookings = [{**dict(r), "doctor": (doctor_by_id(r["doctor_id"]) or {}).get("name", "?"), "has_rx": r["id"] in rx_done,
                 "slot_label": datetime.fromisoformat(r["slot"]).strftime("%a %d %b, %I:%M %p")} for r in rows]
    return render_template("admin.html", bookings=bookings, counts=counts, data_map=db.DATA_MAP, users=users,
                           preds=preds, top_diseases=top_diseases, db_path=db.DB_PATH, upload_dir=UPLOAD_DIR)


@app.route("/admin/logout")
def admin_logout():
    session.pop("admin", None)
    return redirect(url_for("index"))


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=os.environ.get("DEBUG") == "1")
