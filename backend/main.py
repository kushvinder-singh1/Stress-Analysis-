from datetime import datetime
from hashlib import sha256
from pathlib import Path
from typing import Dict, List, Optional

import numpy as np
import nltk
from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from nltk.sentiment import SentimentIntensityAnalyzer
from pydantic import BaseModel, conint
from sklearn.linear_model import LogisticRegression
from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text, create_engine, func
from sqlalchemy.orm import Session, declarative_base, relationship, sessionmaker
import secrets


class StressResponse(BaseModel):
    q1: conint(ge=0, le=4)
    q2: conint(ge=0, le=4)
    q3: conint(ge=0, le=4)
    q4: conint(ge=0, le=4)
    q5: conint(ge=0, le=4)
    q6: conint(ge=0, le=4)
    q7: conint(ge=0, le=4)
    q8: conint(ge=0, le=4)
    q9: conint(ge=0, le=4)
    q10: conint(ge=0, le=4)
    sleep_trouble: conint(ge=0, le=4) = 0
    headaches_fatigue: conint(ge=0, le=4) = 0
    overwhelmed_exams: conint(ge=0, le=4) = 0
    lonely_unsupported: conint(ge=0, le=4) = 0
    irritated_frustrated: conint(ge=0, le=4) = 0
    location: Optional[str] = None
    text_response: Optional[str] = None
    user_id: Optional[int] = None


class StressPrediction(BaseModel):
    user_id: Optional[int]
    score: int
    level: str
    symptom_score: int
    model_version: str


class FeedbackResponse(BaseModel):
    level: str
    recommendations: List[str]


class DashboardItem(BaseModel):
    level: str
    count: int


class GISItem(BaseModel):
    location: str
    stress: float
    lat: float
    lng: float


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    token: str
    username: str
    role: str
    user_id: int


BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "stress.db"
DATABASE_URL = f"sqlite:///{DB_PATH.as_posix()}"
engine = create_engine(
    DATABASE_URL, connect_args={"check_same_thread": False}
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    role = Column(String, default="student")
    location = Column(String, default="College")
    created_at = Column(DateTime, default=datetime.utcnow)
    responses = relationship("StressResponseDB", back_populates="user")
    predictions = relationship("StressPredictionDB", back_populates="user")


class StressResponseDB(Base):
    __tablename__ = "stress_responses"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    q1 = Column(Integer, nullable=False)
    q2 = Column(Integer, nullable=False)
    q3 = Column(Integer, nullable=False)
    q4 = Column(Integer, nullable=False)
    q5 = Column(Integer, nullable=False)
    q6 = Column(Integer, nullable=False)
    q7 = Column(Integer, nullable=False)
    q8 = Column(Integer, nullable=False)
    q9 = Column(Integer, nullable=False)
    q10 = Column(Integer, nullable=False)
    sleep_trouble = Column(Integer, default=0)
    headaches_fatigue = Column(Integer, default=0)
    overwhelmed_exams = Column(Integer, default=0)
    lonely_unsupported = Column(Integer, default=0)
    irritated_frustrated = Column(Integer, default=0)
    score = Column(Integer, nullable=False)
    symptom_score = Column(Integer, nullable=False)
    sentiment_score = Column(Float, default=0.0)
    location = Column(String, default="College")
    text_response = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    user = relationship("User", back_populates="responses")


class StressPredictionDB(Base):
    __tablename__ = "stress_predictions"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    score = Column(Integer, nullable=False)
    level = Column(String, nullable=False)
    symptom_score = Column(Integer, nullable=False)
    model_version = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    user = relationship("User", back_populates="predictions")


Base.metadata.create_all(bind=engine)


def hash_password(raw: str) -> str:
    return sha256(raw.encode("utf-8")).hexdigest()


DEFAULT_USERS = {
    "student": {"password": "student123", "role": "student", "location": "Hostel A"},
    "admin": {"password": "admin123", "role": "admin", "location": "College"},
}

LOCATION_COORDS = {
    "College": (31.2530, 75.7050),
    "Hostel A": (31.2485, 75.7075),
    "Hostel B": (31.2498, 75.7002),
    "Library": (31.2512, 75.7091),
    "City Center": (31.2400, 75.7030),
}


def ensure_default_users():
    with SessionLocal() as db:
        for username, config in DEFAULT_USERS.items():
            if not db.query(User).filter_by(username=username).first():
                db.add(
                    User(
                        username=username,
                        password_hash=hash_password(config["password"]),
                        role=config["role"],
                        location=config["location"],
                    )
                )
        db.commit()


ensure_default_users()

try:
    nltk.data.find("sentiment/vader_lexicon.zip")
except LookupError:
    nltk.download("vader_lexicon")

sentiment_analyzer = SentimentIntensityAnalyzer()

app = FastAPI(title="Stress Assessment API")

origins = [
    "http://127.0.0.1:5173",
    "http://localhost:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

model = LogisticRegression(multi_class="ovr", max_iter=200)
model_trained = False
active_tokens: Dict[str, Dict[str, int]] = {}
security = HTTPBearer(auto_error=False)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def classify_stress(score: int) -> str:
    if score <= 13:
        return "Low"
    if score <= 26:
        return "Moderate"
    return "High"


def train_model():
    global model_trained
    x_values = []
    y_values = []
    for total in range(0, 41):
        if total <= 13:
            label = 0
        elif total <= 26:
            label = 1
        else:
            label = 2
        x_values.append([total])
        y_values.append(label)
    x = np.array(x_values)
    y = np.array(y_values)
    model.fit(x, y)
    model_trained = True


train_model()


def compute_score(payload: StressResponse) -> int:
    return (
        payload.q1
        + payload.q2
        + payload.q3
        + payload.q4
        + payload.q5
        + payload.q6
        + payload.q7
        + payload.q8
        + payload.q9
        + payload.q10
    )


def compute_symptom_score(payload: StressResponse) -> int:
    return (
        payload.sleep_trouble
        + payload.headaches_fatigue
        + payload.overwhelmed_exams
        + payload.lonely_unsupported
        + payload.irritated_frustrated
    )


def get_level_from_model(score: int) -> str:
    if not model_trained:
        return classify_stress(score)
    level_idx = model.predict(np.array([[score]]))[0]
    if level_idx == 0:
        return "Low"
    if level_idx == 1:
        return "Moderate"
    if level_idx == 2:
        return "High"
    return classify_stress(score)


def generate_recommendations(payload: StressResponse, level: str) -> List[str]:
    suggestions = []
    if level == "Low":
        suggestions.append("Maintain your current coping strategies and keep a balanced routine.")
    elif level == "Moderate":
        suggestions.append("Schedule short breaks, deep breathing sessions, or light exercise each day.")
    else:
        suggestions.append("Seek support from a counselor or trusted mentor and prioritize rest immediately.")

    if payload.sleep_trouble >= 3:
        suggestions.append("Establish a consistent sleep schedule and limit screen time one hour before bed.")
    if payload.headaches_fatigue >= 3:
        suggestions.append("Hydrate regularly and add quick stretching sessions during study or work blocks.")
    if payload.overwhelmed_exams >= 3:
        suggestions.append("Break tasks into smaller blocks and follow a written plan with realistic deadlines.")
    if payload.lonely_unsupported >= 3:
        suggestions.append("Reach out to a peer, family member, or support group to share how you feel.")
    if payload.irritated_frustrated >= 3:
        suggestions.append("Practice mindfulness or journaling for 5 minutes daily to release frustrations.")

    if payload.text_response:
        suggestions.append(
            "You noted: '{}' — consider discussing this with someone you trust.".format(
                payload.text_response
            )
        )

    if not suggestions:
        suggestions.append("Keep monitoring your stress and repeat the survey weekly.")

    return suggestions


def get_sentiment_score(text: Optional[str]) -> float:
    if not text:
        return 0.0
    scores = sentiment_analyzer.polarity_scores(text)
    return scores.get("compound", 0.0)


def create_session_token(user: User) -> str:
    token = secrets.token_hex(16)
    active_tokens[token] = {"user_id": user.id, "role": user.role}
    return token


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Not authenticated")
    session_data = active_tokens.get(credentials.credentials)
    if not session_data:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    user = db.get(User, session_data["user_id"])
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


def get_admin_user(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user


@app.post("/auth/login", response_model=LoginResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    ensure_default_users()
    user = db.query(User).filter_by(username=payload.username).first()
    if not user:
        default = DEFAULT_USERS.get(payload.username)
        if default and default["password"] == payload.password:
            user = User(
                username=payload.username,
                password_hash=hash_password(payload.password),
                role=default["role"],
                location=default["location"],
            )
            db.add(user)
            db.commit()
            db.refresh(user)
    if not user or user.password_hash != hash_password(payload.password):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_session_token(user)
    return LoginResponse(
        token=token,
        username=user.username,
        role=user.role,
        user_id=user.id,
    )


@app.post("/submit_responses", response_model=StressPrediction)
def submit_responses(
    payload: StressResponse,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StressPrediction:
    score = compute_score(payload)
    symptom_score = compute_symptom_score(payload)
    level = get_level_from_model(score)
    sentiment_score = get_sentiment_score(payload.text_response)
    record = StressResponseDB(
        user_id=current_user.id,
        q1=payload.q1,
        q2=payload.q2,
        q3=payload.q3,
        q4=payload.q4,
        q5=payload.q5,
        q6=payload.q6,
        q7=payload.q7,
        q8=payload.q8,
        q9=payload.q9,
        q10=payload.q10,
        sleep_trouble=payload.sleep_trouble,
        headaches_fatigue=payload.headaches_fatigue,
        overwhelmed_exams=payload.overwhelmed_exams,
        lonely_unsupported=payload.lonely_unsupported,
        irritated_frustrated=payload.irritated_frustrated,
        score=score,
        symptom_score=symptom_score,
        sentiment_score=sentiment_score,
        location=payload.location or current_user.location,
        text_response=payload.text_response,
    )
    prediction_record = StressPredictionDB(
        user_id=current_user.id,
        score=score,
        level=level,
        symptom_score=symptom_score,
        model_version="logreg_v2",
    )
    db.add(record)
    db.add(prediction_record)
    db.commit()
    return StressPrediction(
        user_id=current_user.id,
        score=score,
        level=level,
        symptom_score=symptom_score,
        model_version="logreg_v2",
    )


@app.get("/prediction/me", response_model=List[StressPrediction])
def get_my_predictions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[StressPrediction]:
    rows = (
        db.query(StressPredictionDB)
        .filter(StressPredictionDB.user_id == current_user.id)
        .order_by(StressPredictionDB.created_at.desc())
        .limit(20)
        .all()
    )
    return [
        StressPrediction(
            user_id=row.user_id,
            score=row.score,
            level=row.level,
            symptom_score=row.symptom_score,
            model_version=row.model_version,
        )
        for row in rows
    ]


@app.get("/dashboard", response_model=List[DashboardItem])
def get_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[DashboardItem]:
    query = db.query(
        StressPredictionDB.level,
        func.count(StressPredictionDB.id).label("count"),
    )
    if current_user.role != "admin":
        query = query.filter(StressPredictionDB.user_id == current_user.id)
    query = query.group_by(StressPredictionDB.level)
    results = query.all()
    level_counts = {row.level: row.count for row in results}
    return [
        DashboardItem(level="Low", count=level_counts.get("Low", 0)),
        DashboardItem(level="Moderate", count=level_counts.get("Moderate", 0)),
        DashboardItem(level="High", count=level_counts.get("High", 0)),
    ]


@app.get("/gis", response_model=List[GISItem])
def get_gis(
    _: User = Depends(get_admin_user),
    db: Session = Depends(get_db),
) -> List[GISItem]:
    rows = (
        db.query(
            StressResponseDB.location,
            func.avg(StressResponseDB.score).label("avg_score"),
        )
        .group_by(StressResponseDB.location)
        .all()
    )
    gis_points: List[GISItem] = []
    for row in rows:
        if not row.location:
            continue
        lat, lng = LOCATION_COORDS.get(row.location, (31.25, 75.70))
        gis_points.append(
            GISItem(
                location=row.location,
                stress=round(row.avg_score or 0, 2),
                lat=lat,
                lng=lng,
            )
        )
    if not gis_points:
        for location, coords in LOCATION_COORDS.items():
            lat, lng = coords
            gis_points.append(
                GISItem(location=location, stress=0.0, lat=lat, lng=lng)
            )
    return gis_points


@app.get("/")
def root():
    return {"message": "Stress Assessment API is running"}


@app.post("/feedback", response_model=FeedbackResponse)
def feedback(
    payload: StressResponse,
    current_user: User = Depends(get_current_user),
) -> FeedbackResponse:
    level = get_level_from_model(compute_score(payload))
    recommendations = generate_recommendations(payload, level)
    return FeedbackResponse(level=level, recommendations=recommendations)


