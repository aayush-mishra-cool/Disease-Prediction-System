"""Doctor recommendation data: which specialist to see for each disease,
how serious the disease is, typical fees, and the online consult panel.

Disease names here are normalised (see main.norm), so keys are lower case
with single spaces.
"""

# disease -> (specialist shown to user, OpenStreetMap healthcare:speciality value)
SPECIALIST = {
    "fungal infection": ("Dermatologist", "dermatology"),
    "allergy": ("Allergist / General Physician", "allergology"),
    "gerd": ("Gastroenterologist", "gastroenterology"),
    "chronic cholestasis": ("Gastroenterologist / Hepatologist", "gastroenterology"),
    "drug reaction": ("General Physician", "general"),
    "peptic ulcer disease": ("Gastroenterologist", "gastroenterology"),
    "aids": ("Infectious Disease Specialist", "infectious_diseases"),
    "diabetes": ("Endocrinologist / Diabetologist", "endocrinology"),
    "gastroenteritis": ("General Physician", "general"),
    "bronchial asthma": ("Pulmonologist", "pulmonology"),
    "hypertension": ("Cardiologist / General Physician", "cardiology"),
    "migraine": ("Neurologist", "neurology"),
    "cervical spondylosis": ("Orthopedic", "orthopaedics"),
    "paralysis (brain hemorrhage)": ("Neurologist (Emergency)", "neurology"),
    "jaundice": ("Hepatologist / Gastroenterologist", "gastroenterology"),
    "malaria": ("General Physician", "general"),
    "chicken pox": ("General Physician / Dermatologist", "general"),
    "dengue": ("General Physician", "general"),
    "typhoid": ("General Physician", "general"),
    "hepatitis a": ("Hepatologist", "gastroenterology"),
    "hepatitis b": ("Hepatologist", "gastroenterology"),
    "hepatitis c": ("Hepatologist", "gastroenterology"),
    "hepatitis d": ("Hepatologist", "gastroenterology"),
    "hepatitis e": ("Hepatologist", "gastroenterology"),
    "alcoholic hepatitis": ("Hepatologist", "gastroenterology"),
    "tuberculosis": ("Pulmonologist", "pulmonology"),
    "common cold": ("General Physician", "general"),
    "pneumonia": ("Pulmonologist", "pulmonology"),
    "dimorphic hemmorhoids(piles)": ("General Surgeon / Proctologist", "surgery"),
    "heart attack": ("Cardiologist (Emergency)", "cardiology"),
    "varicose veins": ("Vascular Surgeon", "vascular_surgery"),
    "hypothyroidism": ("Endocrinologist", "endocrinology"),
    "hyperthyroidism": ("Endocrinologist", "endocrinology"),
    "hypoglycemia": ("Endocrinologist", "endocrinology"),
    "osteoarthristis": ("Orthopedic", "orthopaedics"),
    "arthritis": ("Rheumatologist / Orthopedic", "rheumatology"),
    "(vertigo) paroymsal positional vertigo": ("ENT Specialist", "otolaryngology"),
    "acne": ("Dermatologist", "dermatology"),
    "urinary tract infection": ("Urologist / General Physician", "urology"),
    "psoriasis": ("Dermatologist", "dermatology"),
    "impetigo": ("Dermatologist", "dermatology"),
}

# Low-level diseases: an online consult is offered for these.
MILD = {
    "fungal infection", "allergy", "gerd", "gastroenteritis", "common cold",
    "acne", "migraine", "drug reaction", "impetigo", "psoriasis",
    "urinary tract infection", "chicken pox", "cervical spondylosis",
    "(vertigo) paroymsal positional vertigo", "varicose veins",
}

# Go to hospital now: no online consult, show emergency banner.
EMERGENCY = {"heart attack", "paralysis (brain hemorrhage)"}

# Typical in-clinic consultation fee range in INR (approximate, for guidance only).
FEE_RANGE = {
    "general": (200, 500),
    "dermatology": (400, 900),
    "gastroenterology": (500, 1200),
    "cardiology": (600, 1500),
    "neurology": (600, 1500),
    "pulmonology": (500, 1200),
    "endocrinology": (500, 1200),
    "orthopaedics": (400, 1000),
    "rheumatology": (500, 1200),
    "otolaryngology": (400, 900),
    "urology": (500, 1200),
    "surgery": (400, 1000),
    "vascular_surgery": (600, 1500),
    "allergology": (400, 900),
    "infectious_diseases": (500, 1200),
}

# Online consult panel. These are SAMPLE doctors for the demo: replace them
# with the real doctors who join your platform.
ONLINE_DOCTORS = [
    {"id": 1, "name": "Dr. A. Sharma (Demo)", "speciality": "General Physician",
     "fee": 299, "hours": [("09:00", "13:00"), ("17:00", "21:00")]},
    {"id": 2, "name": "Dr. R. Verma (Demo)", "speciality": "Dermatologist",
     "fee": 449, "hours": [("11:00", "14:00"), ("18:00", "20:00")]},
    {"id": 3, "name": "Dr. S. Iyer (Demo)", "speciality": "Gastroenterologist",
     "fee": 499, "hours": [("10:00", "12:00"), ("16:00", "19:00")]},
    {"id": 4, "name": "Dr. N. Khan (Demo)", "speciality": "General Physician",
     "fee": 249, "hours": [("07:00", "10:00"), ("20:00", "23:00")]},
]

SLOT_MINUTES = 20
