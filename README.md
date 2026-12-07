# Disease Prediction and Medical Recommendation System 🩺

A machine learning-powered web application that predicts diseases based on user-entered symptoms and provides comprehensive health recommendations including medications, dietary suggestions, and exercise routines.

## 🎯 Features

- **Disease prediction**: Random Forest model, 85 diseases (41 from the original data + 44 added in dataset/extra_diseases.json), 192 symptoms, top 3 results with confidence %
- **Animated human body**: body is drawn and scanned on page load, picked symptoms glow yellow, and after prediction it zooms to the problem area (liver, lungs, skin...) and pulses red
- **Searchable symptom picker** with spelling correction
- **Doctors near you on a map**: nearby doctors, clinics and hospitals (OpenStreetMap, free) on a Leaflet map with distance, travel time, "fastest to reach", right specialist, timing (when listed), typical fees, directions, call button and star reviews from our users
- **Online Google Meet consult** for minor diseases: 20-30 min slots, fees, earliest-available doctor, booking page with Meet link
- **Accounts**: sign up / log in, past prediction history, health check history, consult history
- **Prescription upload**: photo or PDF of prescriptions and reports with doctor, date and notes (only the owner can see them)
- **Health check**: BMI, blood pressure, fasting sugar, pulse, temperature, SpO2 with colour-coded advice
- **AI Health Buddy chatbot**: 11 Indian languages, type or speak (voice input), replies read aloud. Uses Claude when `ANTHROPIC_API_KEY` is set, otherwise a free offline bot built on our own model
- **Admin dashboard** (`/admin`): users, predictions, bookings (add Google Meet links), and a "Data map" of what is stored where
- **My data** page: users see, download (JSON) or delete everything stored about them
- **Emergency alert**: heart attack / paralysis show "call 108" and hospitals only

## 🚀 Technologies Used

- **Backend**: Python, Flask, SQLite
- **AI chat**: Anthropic Claude API (optional), Web Speech API for voice
- **Maps**: Leaflet + OpenStreetMap (Overpass API for doctors, Nominatim for city search)
- **Machine Learning**: scikit-learn, Random Forest Classifier
- **Data Processing**: pandas, numpy
- **Frontend**: HTML, CSS, Bootstrap 5
- **Model Persistence**: pickle

## 📊 Dataset Information

The system uses comprehensive medical datasets containing:
- **85 Diseases**: Including common conditions like diabetes, hypertension, allergies, etc.
- **132 Symptoms**: Comprehensive symptom database for accurate predictions
- **Medical Recommendations**: Curated medications, diets, and workout plans for each disease

### Dataset Files (located in `dataset/`):
- `Training.csv`: Main training dataset with symptoms and disease labels
- `symptoms_df.csv`: Symptom database with disease mappings
- `description.csv`: Detailed disease descriptions
- `medications.csv`: Medication recommendations for each disease
- `diets.csv`: Dietary recommendations and nutrition plans
- `workout_df.csv`: Exercise and workout suggestions
- `precautions_df.csv`: Preventive measures and precautions
- `Symptom-severity.csv`: Symptom severity classifications

## 🔧 Installation & Setup

### Prerequisites
- Python 3.7+
- pip package manager

### Installation Steps

1. **Clone the repository:**
   ```bash
   git clone https://github.com/aayush-mishra-cool/Disease-Prediction-System.git
   cd Disease-Prediction-System
   ```

2. **Install required dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

3. **Run the Flask application:**
   ```bash
   python main.py
   ```

4. **Access the application:**
   Open your web browser and navigate to:
   ```
   http://localhost:5000
   ```

### Settings (optional environment variables)
| Variable | What it does | Default |
|---|---|---|
| `ADMIN_PASSWORD` | Password for `/admin` | `admin123` (change it!) |
| `SECRET_KEY` | Signs login cookies | change in production |
| `ANTHROPIC_API_KEY` | Turns on the Claude-powered chatbot (get a key at console.anthropic.com) | offline bot |
| `DB_PATH` | SQLite database file | `healthcare.db` |
| `UPLOAD_DIR` | Folder for prescription files | `uploads` |

Windows PowerShell example:
```powershell
$env:ADMIN_PASSWORD="your-strong-password"
$env:ANTHROPIC_API_KEY="sk-ant-..."
python main.py
```

### Where data is saved
All tables are defined in `db.py` (users, predictions, health_checks, prescriptions, bookings, reviews). Open `/admin` → **Data map** to see them inside the website, or open `healthcare.db` with "DB Browser for SQLite". Uploaded files go to `uploads/<user id>/`. AI chat messages and your location are not stored on the server.

## 📱 Pages

| Page | URL | What it does |
|---|---|---|
| Home | `/` | 3D anatomy (three.js): drag to rotate, scroll to zoom |
| Symptom check | `/check` | Pick symptoms; each one lights up on the body |
| Result | `/predict` | Top 3 diseases, camera flies to the problem organ in 3D, precautions, diet, medicines |
| Doctors | `/doctors?d=<disease>` | Full-screen map (Esri streets HD, OpenStreetMap, satellite; no API key), nearby clinics and hospitals, filters, reviews |
| Online consult | `/consult?d=<disease>` | Book a 20-30 min Google Meet slot for minor problems |
| Health check | `/health-check` | BMI, BP, sugar, pulse, temperature, SpO2 |
| AI chat | `/chat` | Health Buddy in 11 languages, voice + text |
| Prescriptions | `/prescriptions` | Add past prescriptions: doctor, hospital, date, disease, medicines with dose/timing/days, photo. Online doctors can write one from /admin |
| History | `/history` | Past results, health checks, bookings (login) |

## 📸 Screenshots

![Home](screenshots/home.png)
![Result](screenshots/result.png)

## 🏗️ Project Structure

```
Disease-Prediction-System/
├── dataset/                    # Medical datasets
│   ├── Training.csv
│   ├── symptoms_df.csv
│   ├── description.csv
│   ├── medications.csv
│   ├── diets.csv
│   ├── workout_df.csv
│   ├── precautions_df.csv
│   └── Symptom-severity.csv
├── model/                      # Trained ML models
│   └── RandomForest.pkl
├── templates/                  # HTML pages (home, check, result, doctors, consult, ...)
│   └── _body.html              # hologram body used on home, check and result
├── static/                     # style.css, body.js (body animation), doctors.js (map), chat.js
├── screenshots/                # Application screenshots
│   ├── ss1.jpg
│   ├── ss2.jpg
│   └── ss3.jpg
├── main.py                     # Flask routes (pages + APIs)
├── predictor.py                # ML model, predictions, recommendations
├── doctors.py                  # specialist, body part, fees, online doctors
├── chatbot.py                  # AI Health Buddy (Claude / offline)
├── db.py                       # SQLite tables
├── disease_prediction_system.ipynb  # Model training notebook
├── requirements.txt            # Python dependencies
└── README.md
```


## ⚠️ Disclaimer

This system is for educational and informational purposes only. It should not be used as a substitute for professional medical advice, diagnosis, or treatment. Always consult with qualified healthcare professionals for medical concerns.

=======
