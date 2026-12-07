"""AI health chatbot.

With an Anthropic API key (env ANTHROPIC_API_KEY) it uses Claude and can talk
in any language. Without a key it falls back to a free offline bot that finds
symptoms in the message and uses our own ML model.
"""
import os

import doctors as D
import predictor as P

MODEL = os.environ.get("CHAT_MODEL", "claude-opus-5-5")

LANGUAGES = {
    "en-IN": "English", "hi-IN": "Hindi", "mr-IN": "Marathi", "bn-IN": "Bengali", "ta-IN": "Tamil",
    "te-IN": "Telugu", "gu-IN": "Gujarati", "kn-IN": "Kannada", "ml-IN": "Malayalam", "pa-IN": "Punjabi",
    "ur-IN": "Urdu",
}

SYSTEM_PROMPT = """You are "Health Buddy", the assistant inside a college project website for disease prediction and doctor recommendation in India.

How to help:
- Listen to the user's symptoms, ask one short follow-up question when needed, and explain possible causes in simple words.
- Give safe home-care tips and tell them which kind of doctor to see (General Physician, Dermatologist, ...).
- For minor problems (cold, cough, mild fever, headache, acidity) mention they can book a 20-30 minute online Google Meet consult on this website.
- Never claim a certain diagnosis and never give prescription-only medicine doses. Say a doctor must confirm.
- Emergency signs (chest pain, trouble breathing, fainting, stroke signs, heavy bleeding, suicidal thoughts): tell them to call 108 or go to the nearest hospital now.

Style: reply in {language}, in the script normally used for it (Hinglish is fine if the user writes Hinglish). Keep replies under 120 words, plain sentences, no markdown, no bullet symbols, because the reply may be read aloud."""

_client = None

# Symptoms that together usually mean a simple viral fever / cold.
COMMON_VIRAL = {"high fever", "mild fever", "headache", "cough", "runny nose", "continuous sneezing",
                "throat irritation", "fatigue", "chills", "muscle pain", "congestion", "shivering"}


def _get_client():
    global _client
    if _client is None and os.environ.get("ANTHROPIC_API_KEY"):
        import anthropic
        _client = anthropic.Anthropic()
    return _client


def mode():
    return "claude" if os.environ.get("ANTHROPIC_API_KEY") else "offline"


def reply(history, lang_code="en-IN", about=None):
    """history: list of {"role": "user"|"assistant", "content": str}, last one from the user."""
    language = LANGUAGES.get(lang_code, "English")
    history = [m for m in history if m.get("role") in ("user", "assistant") and m.get("content")][-12:]
    while history and history[0]["role"] != "user":
        history.pop(0)
    if not history:
        return "Please type your question."

    client = _get_client()
    if client is None:
        return offline_reply(history[-1]["content"], lang_code)

    import anthropic
    system = SYSTEM_PROMPT.format(language=language)
    if about:
        system += f"\n\nThe user just got the prediction '{about}' on the website and may ask about it."
    try:
        response = client.beta.messages.create(
            model=MODEL,
            max_tokens=2000,
            system=system,
            messages=history,
            output_config={"effort": "low"},  # short chat replies, keep it fast
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",  # if Claude declines, the API retries on a fallback model
        )
    except anthropic.AuthenticationError:
        return "The AI key is not valid. Ask the admin to check ANTHROPIC_API_KEY. " + offline_reply(history[-1]["content"], lang_code)
    except anthropic.RateLimitError:
        return "The AI is busy right now, please try again in a minute."
    except (anthropic.APIStatusError, anthropic.APIConnectionError):
        return offline_reply(history[-1]["content"], lang_code)

    if response.stop_reason == "refusal":
        return "Sorry, I can't help with that. Please talk to a doctor."
    text = " ".join(b.text for b in response.content if b.type == "text").strip()
    return text or offline_reply(history[-1]["content"], lang_code)


def offline_reply(message, lang_code="en-IN"):
    hindi = lang_code == "hi-IN" or any(w in message.lower() for w in ("hai", "mujhe", "kya", "ho raha", "dard"))
    symptoms = P.extract_symptoms(message)
    emergency_words = ("chest pain", "seene me dard", "breathless", "saans", "unconscious", "behosh", "stroke")
    if any(w in message.lower() for w in emergency_words):
        return ("Ye emergency ho sakti hai. Abhi 108 call karo ya nearest hospital jao."
                if hindi else "This may be an emergency. Call 108 or go to the nearest hospital now.")
    if not symptoms:
        return ("Mujhe apne symptoms batao, jaise: bukhar, sir dard, khansi, pet dard. Main batata hoon kya ho sakta hai."
                if hindi else "Tell me your symptoms, for example: fever, headache, cough, stomach pain. I'll tell you what it could be.")
    if set(symptoms) <= COMMON_VIRAL:
        if hindi:
            return ("Ye aam taur par viral bukhar ya sardi-jukam hota hai. Aaram karo, khoob paani piyo, garam paani ke gararey karo, "
                    "bukhar 100.4°F se upar ho toh paracetamol doctor ki salah se le sakte ho. 3 din me theek na ho, saans phoole "
                    "ya bahut tez bukhar ho toh General Physician ko dikhao. Website pe 20-30 min ka online Google Meet consult bhi book kar sakte ho.")
        return ("This usually is a common viral fever or cold. Rest, drink plenty of fluids and do warm salt-water gargles. "
                "If fever stays above 100.4°F for 3 days, or you feel breathless, see a General Physician. "
                "You can also book a 20-30 min online Google Meet consult on this website.")
    top = P.predict_top(symptoms)
    best = top[0]
    if best["confidence"] < 40 or len(symptoms) < 3:
        guesses = ", ".join(t["name"] for t in top[:2])
        if hindi:
            return (f"Abhi itne symptoms ({', '.join(symptoms)}) se pakka kehna mushkil hai, ho sakta hai {guesses}. "
                    "Aur symptoms batao (kab se, bukhar kitna, dard kahan), ya Predict page pe 3+ symptoms select karo.")
        return (f"With only these symptoms ({', '.join(symptoms)}) it's hard to say; it could be {guesses}. "
                "Tell me more (since when, how high the fever, where it hurts), or pick 3+ symptoms on the Predict page.")
    specialist = D.SPECIALIST.get(best["key"], ("General Physician", ""))[0]
    tips = P.information(best["key"])["precautions"][:2]
    online = best["key"] in D.MILD
    if hindi:
        text = (f"Aapke symptoms ({', '.join(symptoms)}) se {best['name']} ho sakta hai ({best['confidence']}% confidence). "
                f"{specialist} ko dikhana sahi rahega. Abhi ke liye: {', '.join(tips)}. ")
        text += "Chhoti problem hai toh website pe 20-30 min ka online Google Meet consult book kar sakte ho. " if online else ""
        return text + "Ye sirf andaza hai, doctor se confirm zaroor karo."
    text = (f"Based on your symptoms ({', '.join(symptoms)}), it could be {best['name']} ({best['confidence']}% confidence). "
            f"Doctor to see: {specialist}. For now: {', '.join(tips)}. ")
    text += "Since it's usually minor, you can book a 20-30 min online Google Meet consult on this website. " if online else ""
    return text + "This is only a guess, please confirm with a doctor."
