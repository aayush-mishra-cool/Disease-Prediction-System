"""Machine learning part: loads the datasets, trains the Random Forest model
and gives disease predictions + recommendations."""
import ast

import numpy as np
import pandas as pd
from fuzzywuzzy import process
from sklearn.ensemble import RandomForestClassifier


def norm(name):
    """Normalise a disease name so all CSV files match each other
    (they differ in spaces and spelling, e.g. 'Diabetes ' vs 'Diabetes')."""
    return " ".join(str(name).split()).replace("diseae", "disease").lower()


training = pd.read_csv("dataset/Training.csv")
description = pd.read_csv("dataset/description.csv")
precautions = pd.read_csv("dataset/precautions_df.csv")
medications = pd.read_csv("dataset/medications.csv")
diets = pd.read_csv("dataset/diets.csv")
workout = pd.read_csv("dataset/workout_df.csv").rename(columns={"disease": "Disease"})
for _df in (description, precautions, medications, diets, workout):
    _df["key"] = _df["Disease"].map(norm)

# Pretty display name for each disease, taken from description.csv.
DISPLAY = {k: " ".join(n.split()) for k, n in zip(description["key"], description["Disease"])}

SYMPTOM_COLUMNS = [c for c in training.columns if c != "prognosis"]
SYMPTOM_LABELS = [" ".join(c.replace("_", " ").split()) for c in SYMPTOM_COLUMNS]  # 'skin_rash' -> 'skin rash'
SYMPTOM_INDEX = {label: i for i, label in enumerate(SYMPTOM_LABELS)}
# The CSV has a duplicate column "fluid_overload.1": hide it from the picker.
SYMPTOM_CHOICES = sorted(l for l in SYMPTOM_LABELS if not l.endswith(".1"))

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


def _as_list(value):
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
    meds = _as_list(rows(medications)["Medication"].iloc[0]) if len(rows(medications)) else []
    diet = _as_list(rows(diets)["Diet"].iloc[0]) if len(rows(diets)) else []
    work = list(rows(workout)["workout"])
    return {"description": desc, "precautions": prec, "medications": meds, "diet": diet, "workout": work}


def correct_spelling(symptom):
    match, score = process.extractOne(symptom, SYMPTOM_CHOICES)
    return match if score >= 80 else None


# Common Hindi / Hinglish words -> dataset symptoms (used by the offline chatbot).
HINGLISH = {
    "bukhar": "high fever", "bukhaar": "high fever", "halka bukhar": "mild fever", "sir dard": "headache",
    "sar dard": "headache", "khansi": "cough", "khaansi": "cough", "ulti": "vomiting", "pet dard": "stomach pain",
    "pet me dard": "stomach pain", "thakan": "fatigue", "kamzori": "fatigue", "khujli": "itching",
    "chakkar": "dizziness", "dast": "diarrhoea", "loose motion": "diarrhoea", "jukam": "runny nose",
    "zukam": "runny nose", "naak beh": "runny nose", "gale me kharash": "throat irritation", "chheenk": "continuous sneezing",
    "chhink": "continuous sneezing", "saans": "breathlessness", "seene me dard": "chest pain", "jodo me dard": "joint pain",
    "kamar dard": "back pain", "ghabrahat": "anxiety", "pasina": "sweating", "kabz": "constipation",
    "acidity": "acidity", "jalan": "burning micturition", "peela": "yellowish skin", "daane": "skin rash",
    "बुखार": "high fever", "सिर दर्द": "headache", "खांसी": "cough", "उल्टी": "vomiting", "पेट दर्द": "stomach pain",
    "थकान": "fatigue", "खुजली": "itching", "चक्कर": "dizziness", "दस्त": "diarrhoea", "जुकाम": "runny nose",
}


def extract_symptoms(text):
    """Find dataset symptoms mentioned in free text (English or Hinglish)."""
    t = " " + text.lower().replace("_", " ") + " "
    found = []
    for word, symptom in HINGLISH.items():
        if word in t and symptom not in found:
            found.append(symptom)
    for label in sorted(SYMPTOM_CHOICES, key=len, reverse=True):
        if f" {label} " in t or f" {label}," in t or f" {label}." in t:
            if label not in found:
                found.append(label)
    # "fever" alone -> high fever
    if " fever" in t and not any("fever" in f for f in found):
        found.append("high fever")
    return found
