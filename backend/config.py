import os
from dotenv import load_dotenv

load_dotenv()

SECRET_KEY = os.getenv("SECRET_KEY", "change-this-in-production")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", 10080))
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")

UPLOAD_DIR = "uploads"
DATA_DIR = "data"

ASSESSMENT_TIME_LIMIT = 120  # seconds

BANKING_QUESTIONS = [
    {
        "id": 1,
        "category": "compliance",
        "question": "What does AML stand for in banking compliance?",
        "options": [
            "Asset Management Ledger",
            "Anti-Money Laundering",
            "Automated Monetary Limits",
            "Annual Monetary Legislation"
        ],
        "correct": 1,
        "explanation": "AML stands for Anti-Money Laundering — a set of laws, regulations and procedures intended to prevent criminals from disguising illegally obtained funds as legitimate income."
    },
    {
        "id": 2,
        "category": "risk",
        "question": "Which risk category involves the possibility of loss due to failed internal processes, people, or systems?",
        "options": [
            "Credit Risk",
            "Market Risk",
            "Operational Risk",
            "Liquidity Risk"
        ],
        "correct": 2,
        "explanation": "Operational Risk is the risk of loss resulting from inadequate or failed internal processes, people and systems, or from external events."
    },
    {
        "id": 3,
        "category": "regulation",
        "question": "What is the primary purpose of the Basel III framework?",
        "options": [
            "To standardize banking fees globally",
            "To strengthen bank capital requirements and risk management",
            "To unify currency exchange rates",
            "To regulate cryptocurrency markets"
        ],
        "correct": 1,
        "explanation": "Basel III is a global regulatory framework that strengthens bank capital requirements, introduces new regulatory requirements on bank liquidity and bank leverage."
    },
    {
        "id": 4,
        "category": "kyc",
        "question": "KYC (Know Your Customer) procedures are primarily designed to:",
        "options": [
            "Improve customer satisfaction scores",
            "Verify customer identity and assess risk of illegal activities",
            "Increase cross-selling opportunities",
            "Streamline loan approval processes"
        ],
        "correct": 1,
        "explanation": "KYC is the process of verifying a customer's identity and assessing potential risks. It is a critical component in preventing fraud, money laundering and terrorist financing."
    },
    {
        "id": 5,
        "category": "ethics",
        "question": "A colleague asks you to approve a transaction you believe is unusual. What should you do first?",
        "options": [
            "Approve it immediately to maintain good relations",
            "Ignore it — it is not your responsibility",
            "Document and escalate it through the proper reporting channel",
            "Discuss it openly in the office to get more opinions"
        ],
        "correct": 2,
        "explanation": "Employees have a duty to report suspicious activities through proper channels (e.g., a Compliance Officer or SAR system). This is a core part of risk culture."
    },
    {
        "id": 6,
        "category": "data",
        "question": "Under GDPR, a bank's customer has the right to:",
        "options": [
            "Demand unlimited credit based on their data",
            "Request erasure of their personal data ('right to be forgotten')",
            "Access another customer's account data",
            "Override internal credit scoring models"
        ],
        "correct": 1,
        "explanation": "GDPR grants individuals the 'right to erasure' — allowing them to request the deletion of their personal data under certain conditions."
    }
]
