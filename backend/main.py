import hashlib
import hmac
import os
from datetime import datetime, timedelta
from typing import Optional
import httpx
from dotenv import load_dotenv
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from jose import JWTError, jwt
from pydantic import BaseModel
from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text, Boolean, create_engine, or_, select
from sqlalchemy.orm import declarative_base, sessionmaker, Session

load_dotenv(".env.local")

ENVIRONMENT = os.getenv("ENVIRONMENT", "development")
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./nexus.db")
if DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)

if ENVIRONMENT == "production" and not os.getenv("DATABASE_URL"):
    raise RuntimeError("DATABASE_URL must be configured for production; serverless SQLite is not persistent.")
if ENVIRONMENT == "production" and not os.getenv("JWT_SECRET"):
    raise RuntimeError("JWT_SECRET must be configured for production.")

SECRET_KEY = os.getenv("JWT_SECRET", "change-this-local-development-secret")
ALGORITHM = "HS256"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {},
    pool_pre_ping=True,
)
SessionLocal = sessionmaker(bind=engine, autoflush=False)
Base = declarative_base()


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    role = Column(String, default="customer")
    phone = Column(String)
    active = Column(Boolean, default=True)
    google_subject = Column(String, unique=True, index=True)
    email_verified = Column(Boolean, default=False)


class Category(Base):
    __tablename__ = "categories"
    id = Column(Integer, primary_key=True)
    name = Column(String, unique=True, nullable=False)
    icon = Column(String, default="Grid2X2")


class Business(Base):
    __tablename__ = "businesses"
    id = Column(Integer, primary_key=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String, nullable=False)
    description = Column(Text)
    location = Column(String)
    category_id = Column(Integer, ForeignKey("categories.id"))
    rating = Column(Float, default=0)
    review_count = Column(Integer, default=0)
    verified = Column(Boolean, default=False)
    active = Column(Boolean, default=True)
    image = Column(String)


class Service(Base):
    __tablename__ = "services"
    id = Column(Integer, primary_key=True)
    business_id = Column(Integer, ForeignKey("businesses.id"), nullable=False)
    name = Column(String, nullable=False)
    description = Column(Text)
    price = Column(Float, nullable=False)
    duration = Column(Integer, default=60)
    active = Column(Boolean, default=True)
    image = Column(String)


class Booking(Base):
    __tablename__ = "bookings"
    id = Column(Integer, primary_key=True)
    customer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    business_id = Column(Integer, ForeignKey("businesses.id"), nullable=False)
    service_id = Column(Integer, ForeignKey("services.id"), nullable=False)
    scheduled_at = Column(DateTime, nullable=False)
    status = Column(String, default="Pending")
    notes = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)


class Review(Base):
    __tablename__ = "reviews"
    id = Column(Integer, primary_key=True)
    customer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    business_id = Column(Integer, ForeignKey("businesses.id"), nullable=False)
    rating = Column(Integer, nullable=False)
    comment = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)


class Message(Base):
    __tablename__ = "messages"
    id = Column(Integer, primary_key=True)
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    recipient_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    body = Column(Text, nullable=False)
    read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class Notification(Base):
    __tablename__ = "notifications"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    title = Column(String, nullable=False)
    body = Column(Text)
    read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class AIConversation(Base):
    __tablename__ = "ai_conversations"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String, nullable=False, default="New conversation")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)


class AIMessage(Base):
    __tablename__ = "ai_messages"
    id = Column(Integer, primary_key=True)
    conversation_id = Column(Integer, ForeignKey("ai_conversations.id"), nullable=False, index=True)
    role = Column(String, nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key=True)
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    action = Column(String, nullable=False)
    target_type = Column(String)
    target_id = Column(Integer)
    ip_address = Column(String)
    details = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)


class Favorite(Base):
    __tablename__ = "favorites"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    business_id = Column(Integer, ForeignKey("businesses.id"), nullable=False)


Base.metadata.create_all(engine)

if DATABASE_URL.startswith("sqlite"):
    with engine.begin() as connection:
        columns = {row[1] for row in connection.exec_driver_sql("PRAGMA table_info(users)").all()}
        if "google_subject" not in columns:
            connection.exec_driver_sql("ALTER TABLE users ADD COLUMN google_subject VARCHAR")
        if "email_verified" not in columns:
            connection.exec_driver_sql("ALTER TABLE users ADD COLUMN email_verified BOOLEAN DEFAULT 0")


class AuthRequest(BaseModel):
    name: Optional[str] = None
    email: str
    password: str
    role: Optional[str] = "customer"


class BookingRequest(BaseModel):
    business_id: int
    service_id: int
    scheduled_at: datetime
    notes: Optional[str] = None


class BookingStatusRequest(BaseModel):
    status: str


class MessageRequest(BaseModel):
    recipient_id: int
    body: str


class ReviewRequest(BaseModel):
    business_id: int
    rating: int
    comment: Optional[str] = None


class AIChatRequest(BaseModel):
    conversation_id: Optional[int] = None
    message: str


class AIConversationRequest(BaseModel):
    title: Optional[str] = None


class GoogleAuthRequest(BaseModel):
    credential: str
    role: Optional[str] = "customer"


class ProfileUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None


def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def hash_password(password: str) -> str:
    salt = os.urandom(16).hex()
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 100000).hex()
    return f"{salt}${digest}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt, digest = stored.split("$", 1)
        candidate = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 100000).hex()
        return hmac.compare_digest(candidate, digest)
    except ValueError:
        return False


def serialize_user(user: User):
    return {"id": user.id, "name": user.name, "email": user.email, "role": user.role, "phone": user.phone, "active": user.active}


def serialize_business(db: Session, business: Business):
    category = db.get(Category, business.category_id)
    owner = db.get(User, business.owner_id)
    return {
        "id": business.id, "name": business.name, "description": business.description,
        "location": business.location, "category": category.name if category else "General",
        "rating": business.rating, "review_count": business.review_count,
        "verified": business.verified, "active": business.active, "image": business.image,
        "owner_id": business.owner_id, "owner_name": owner.name if owner else None,
    }


def get_current_user(authorization: str = Header(default=""), db_session: Session = Depends(db)):
    if not authorization.startswith("Bearer "):
        raise HTTPException(401, "Authentication required")
    token = authorization.split(" ", 1)[1]
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = int(payload["sub"])
    except (JWTError, KeyError, ValueError):
        raise HTTPException(401, "Invalid or expired session")
    user = db_session.get(User, user_id)
    if not user or not user.active:
        raise HTTPException(401, "Account unavailable")
    return user


app = FastAPI(title="NEXUS API", version="1.0", docs_url="/docs" if os.getenv("ENVIRONMENT", "development") != "production" else None,
              redoc_url=None if os.getenv("ENVIRONMENT", "development") == "production" else "/redoc")

allowed_origins = [origin.strip() for origin in os.getenv("ALLOWED_ORIGINS", "http://127.0.0.1:5173,http://localhost:5173").split(",") if origin.strip()]
app.add_middleware(CORSMiddleware, allow_origins=allowed_origins, allow_credentials=True, allow_methods=["GET", "POST", "PATCH", "DELETE"], allow_headers=["Authorization", "Content-Type"])


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Cross-Origin-Opener-Policy"] = "same-origin-allow-popups"
    if os.getenv("ENVIRONMENT") == "production":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


_auth_attempts = {}


@app.middleware("http")
async def auth_rate_limit(request: Request, call_next):
    if request.url.path in ("/api/auth/login", "/api/auth/google"):
        ip = request.client.host if request.client else "unknown"
        key = f"{ip}:{request.url.path}"
        now = datetime.utcnow()
        window = _auth_attempts.get(key)
        if not window or (now - window[0]).total_seconds() > 900:
            window = [now, 0]
            _auth_attempts[key] = window
        window[1] += 1
        if window[1] > 10:
            raise HTTPException(429, "Too many authentication attempts. Try again later.")
    return await call_next(request)


def seed():
    db_session = SessionLocal()
    if db_session.query(User).first():
        db_session.close()
        return
    customer = User(name="Maya Chen", email="maya@nexus.test", password_hash=hash_password("demo123"), role="customer", email_verified=True)
    provider = User(name="Alex Morgan", email="provider@nexus.test", password_hash=hash_password("demo123"), role="business", email_verified=True)
    admin = User(name="Jordan Ellis", email="admin@nexus.test", password_hash=hash_password("demo123"), role="admin", email_verified=True)
    db_session.add_all([customer, provider, admin])
    db_session.flush()
    categories = [Category(name="Home Services", icon="House"), Category(name="Health & Wellness", icon="HeartPulse"), Category(name="Professional", icon="Briefcase"), Category(name="Beauty", icon="Sparkles"), Category(name="Events", icon="CalendarDays")]
    db_session.add_all(categories)
    db_session.flush()
    businesses = [
        Business(owner_id=provider.id, name="Northline Wellness", description="Evidence-led physiotherapy and recovery care in a calm, modern studio.", location="Downtown", category_id=2, rating=4.9, review_count=128, verified=True, active=True, image="https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=900&q=80"),
        Business(owner_id=provider.id, name="Aster & Co. Cleaning", description="Reliable, detail-focused home cleaning for apartments and family homes.", location="North End", category_id=1, rating=4.8, review_count=94, verified=True, active=True, image="https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=900&q=80"),
        Business(owner_id=provider.id, name="Studio Seven", description="Modern interior styling and professional design consultations.", location="Arts District", category_id=3, rating=4.7, review_count=61, verified=True, active=True, image="https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=900&q=80"),
        Business(owner_id=provider.id, name="Common Ground Fitness", description="Small-group coaching built around sustainable strength and mobility.", location="West Loop", category_id=2, rating=4.6, review_count=73, verified=True, active=True, image="https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=900&q=80"),
    ]
    db_session.add_all(businesses)
    db_session.flush()
    db_session.add_all([
        Service(business_id=businesses[0].id, name="Physiotherapy Consultation", description="A 60-minute assessment and personalized recovery plan.", price=95, duration=60, active=True),
        Service(business_id=businesses[0].id, name="Sports Massage", description="Targeted treatment for tension and muscular recovery.", price=78, duration=45, active=True),
        Service(business_id=businesses[1].id, name="Standard Home Cleaning", description="A comprehensive recurring or one-time home clean.", price=120, duration=120, active=True),
        Service(business_id=businesses[2].id, name="Interior Design Consultation", description="A focused session for layout, finishes, and furnishings.", price=150, duration=90, active=True),
        Service(business_id=businesses[3].id, name="Personal Training Session", description="One-on-one coaching tailored to your goals.", price=65, duration=60, active=True),
    ])
    db_session.commit()
    db_session.close()


if ENVIRONMENT != "production" and DATABASE_URL.startswith("sqlite"):
    seed()

ADMIN_EMAIL = "admin@nexus.local"


def ensure_bootstrap_admin():
    password = os.getenv("ADMIN_PASSWORD")
    if not password:
        return

    db_session = SessionLocal()
    try:
        admin = db_session.query(User).filter(User.email == ADMIN_EMAIL).first()
        if admin and admin.role != "admin":
            raise RuntimeError(f"{ADMIN_EMAIL} is already registered without the admin role.")
        if not admin:
            admin = User(
                name="admin",
                email=ADMIN_EMAIL,
                password_hash=hash_password(password),
                role="admin",
                email_verified=True,
            )
            db_session.add(admin)
        elif not verify_password(password, admin.password_hash):
            admin.password_hash = hash_password(password)
        db_session.commit()
    finally:
        db_session.close()


ensure_bootstrap_admin()


@app.post("/api/auth/register")
def register(payload: AuthRequest, db_session: Session = Depends(db)):
    if len(payload.password) < 12:
        raise HTTPException(422, "Password must be at least 12 characters")
    email = payload.email.strip().lower()
    if db_session.query(User).filter(User.email == email).first():
        raise HTTPException(409, "An account with this email already exists")
    role = payload.role if payload.role in ("customer", "business") else "customer"
    user = User(name=payload.name or email.split("@")[0], email=email, password_hash=hash_password(payload.password), role=role, email_verified=True)
    db_session.add(user)
    db_session.flush()
    token = jwt.encode({"sub": str(user.id), "exp": datetime.utcnow() + timedelta(hours=8)}, SECRET_KEY, algorithm=ALGORITHM)
    db_session.commit()
    db_session.add(AuditLog(actor_id=user.id, action="account_created", target_type="user", target_id=user.id))
    db_session.commit()
    return {"access_token": token, "user": serialize_user(user)}


@app.post("/api/auth/login")
def login(payload: AuthRequest, db_session: Session = Depends(db)):
    identifier = payload.email.strip().lower()
    if identifier == "admin":
        user = db_session.query(User).filter(User.email == ADMIN_EMAIL).first()
        if not user:
            user = db_session.query(User).filter(User.role == "admin").order_by(User.id.asc()).first()
    else:
        user = db_session.query(User).filter(User.email == identifier).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(401, "Email or password is incorrect")
    token = jwt.encode({"sub": str(user.id), "exp": datetime.utcnow() + timedelta(hours=8)}, SECRET_KEY, algorithm=ALGORITHM)
    db_session.add(AuditLog(actor_id=user.id, action="password_login", target_type="user", target_id=user.id))
    db_session.commit()
    return {"access_token": token, "user": serialize_user(user)}


@app.post("/api/auth/google")
def google_login(payload: GoogleAuthRequest, db_session: Session = Depends(db)):
    client_id = os.getenv("GOOGLE_CLIENT_ID")
    if not client_id:
        raise HTTPException(503, "Google sign-in is not configured")
    try:
        claims = id_token.verify_oauth2_token(
            payload.credential,
            google_requests.Request(),
            audience=client_id,
        )
    except ValueError:
        raise HTTPException(401, "Google authentication failed")

    if not claims.get("email_verified"):
        raise HTTPException(401, "A verified Google email is required")

    google_subject = claims.get("sub")
    email = (claims.get("email") or "").lower()
    if not google_subject or not email:
        raise HTTPException(401, "Google account information is incomplete")

    user = db_session.query(User).filter(User.google_subject == google_subject).first()
    if not user:
        user = db_session.query(User).filter(User.email == email).first()
        if user:
            if not user.email_verified:
                raise HTTPException(
                    409,
                    "This email belongs to an existing account. Sign in with your password before linking Google.",
                )
        else:
            requested_role = payload.role if payload.role in ("customer", "business") else "customer"
            user = User(
                name=claims.get("name") or email.split("@")[0],
                email=email,
                password_hash=hash_password(os.urandom(32).hex()),
                role=requested_role,
                google_subject=google_subject,
                email_verified=True,
            )
            db_session.add(user)
            db_session.flush()

    if not user.active:
        raise HTTPException(401, "Account unavailable")
    if not user.google_subject:
        user.google_subject = google_subject
    user.email_verified = True
    token = jwt.encode({"sub": str(user.id), "exp": datetime.utcnow() + timedelta(hours=8)}, SECRET_KEY, algorithm=ALGORITHM)
    db_session.add(AuditLog(actor_id=user.id, action="google_login", target_type="user", target_id=user.id))
    db_session.commit()
    return {"access_token": token, "user": serialize_user(user)}


@app.get("/api/me")
def me(user: User = Depends(get_current_user)):
    return serialize_user(user)


@app.patch("/api/me")
def update_me(payload: ProfileUpdate, user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    if payload.name is not None:
        name = payload.name.strip()
        if not name or len(name) > 100:
            raise HTTPException(422, "Name must be between 1 and 100 characters")
        user.name = name
    if payload.phone is not None:
        phone = payload.phone.strip()
        if len(phone) > 40:
            raise HTTPException(422, "Phone number cannot exceed 40 characters")
        user.phone = phone or None
    db_session.add(AuditLog(actor_id=user.id, action="profile_updated", target_type="user", target_id=user.id))
    db_session.commit()
    return serialize_user(user)


@app.post("/api/auth/logout")
def logout(user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    db_session.add(AuditLog(actor_id=user.id, action="logout", target_type="user", target_id=user.id))
    db_session.commit()
    return {"logged_out": True}


@app.get("/api/admin/audit-log")
def audit_log(user: User = Depends(get_current_user), db_session: Session = Depends(db), limit: int = Query(default=100, ge=1, le=500)):
    if user.role != "admin":
        raise HTTPException(403)
    rows = db_session.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit).all()
    return [{
        "id": row.id,
        "actor_id": row.actor_id,
        "action": row.action,
        "target_type": row.target_type,
        "target_id": row.target_id,
        "created_at": row.created_at.isoformat(),
    } for row in rows]


@app.get("/api/categories")
def categories(db_session: Session = Depends(db)):
    return [{"id": c.id, "name": c.name, "icon": c.icon} for c in db_session.query(Category).all()]


@app.get("/api/businesses")
def businesses(q: str = "", location: str = "", category: str = "", db_session: Session = Depends(db)):
    query = db_session.query(Business).filter(Business.active == True)
    if q:
        query = query.filter(or_(Business.name.ilike(f"%{q}%"), Business.description.ilike(f"%{q}%")))
    if location:
        query = query.filter(Business.location.ilike(f"%{location}%"))
    if category:
        category_row = db_session.query(Category).filter(Category.name.ilike(f"%{category}%")).first()
        if category_row:
            query = query.filter(Business.category_id == category_row.id)
    return [serialize_business(db_session, b) for b in query.all()]


@app.get("/api/businesses/{business_id}")
def business_detail(business_id: int, db_session: Session = Depends(db)):
    business = db_session.get(Business, business_id)
    if not business:
        raise HTTPException(404, "Business not found")
    services = db_session.query(Service).filter(Service.business_id == business_id, Service.active == True).all()
    reviews = db_session.query(Review).filter(Review.business_id == business_id).all()
    return {
        **serialize_business(db_session, business),
        "services": [{"id": s.id, "name": s.name, "description": s.description, "price": s.price, "duration": s.duration} for s in services],
        "reviews": [{"id": r.id, "rating": r.rating, "comment": r.comment, "customer": db_session.get(User, r.customer_id).name if db_session.get(User, r.customer_id) else "Customer"} for r in reviews],
    }


@app.get("/api/services")
def services(q: str = "", db_session: Session = Depends(db)):
    query = db_session.query(Service).filter(Service.active == True)
    if q:
        query = query.filter(or_(Service.name.ilike(f"%{q}%"), Service.description.ilike(f"%{q}%")))
    result = []
    for service in query.all():
        business = db_session.get(Business, service.business_id)
        result.append({"id": service.id, "name": service.name, "description": service.description, "price": service.price, "duration": service.duration,
                       "business": serialize_business(db_session, business) if business else None})
    return result


@app.post("/api/bookings")
def create_booking(payload: BookingRequest, user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    if user.role != "customer":
        raise HTTPException(403, "Only customers can create bookings")
    conflicts = db_session.query(Booking).filter(
        Booking.business_id == payload.business_id,
        Booking.scheduled_at == payload.scheduled_at,
        Booking.status.in_(["Pending", "Accepted", "Confirmed", "In Progress"])
    ).first()
    if conflicts:
        raise HTTPException(409, "That time is no longer available")
    booking = Booking(customer_id=user.id, business_id=payload.business_id, service_id=payload.service_id, scheduled_at=payload.scheduled_at, notes=payload.notes)
    db_session.add(booking)
    db_session.flush()
    business = db_session.get(Business, payload.business_id)
    db_session.add(Notification(user_id=business.owner_id if business else user.id, title="New booking request", body=f"{user.name} requested a booking"))
    db_session.commit()
    return serialize_booking(db_session, booking)


def serialize_booking(db_session: Session, booking: Booking):
    business = db_session.get(Business, booking.business_id)
    service = db_session.get(Service, booking.service_id)
    customer = db_session.get(User, booking.customer_id)
    return {"id": booking.id, "customer_id": booking.customer_id, "customer_name": customer.name if customer else "Customer",
            "business_id": booking.business_id, "business_name": business.name if business else "Business",
            "service_id": booking.service_id, "service_name": service.name if service else "Service",
            "price": service.price if service else 0, "scheduled_at": booking.scheduled_at.isoformat(),
            "status": booking.status, "notes": booking.notes, "created_at": booking.created_at.isoformat()}


@app.get("/api/bookings")
def bookings(user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    if user.role == "admin":
        rows = db_session.query(Booking).all()
    elif user.role == "business":
        business = db_session.query(Business).filter(Business.owner_id == user.id).first()
        rows = db_session.query(Booking).filter(Booking.business_id == business.id).all() if business else []
    else:
        rows = db_session.query(Booking).filter(Booking.customer_id == user.id).all()
    return [serialize_booking(db_session, row) for row in rows]


@app.patch("/api/bookings/{booking_id}/status")
def update_booking_status(booking_id: int, payload: BookingStatusRequest, user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    booking = db_session.get(Booking, booking_id)
    if not booking:
        raise HTTPException(404, "Booking not found")
    allowed = ["Pending", "Accepted", "Rejected", "Confirmed", "In Progress", "Completed", "Cancelled"]
    if payload.status not in allowed:
        raise HTTPException(422, "Invalid booking status")
    if user.role == "customer" and booking.customer_id != user.id:
        raise HTTPException(403)
    if user.role == "business":
        business = db_session.query(Business).filter(Business.owner_id == user.id).first()
        if not business or business.id != booking.business_id:
            raise HTTPException(403)
    if user.role == "customer" and payload.status not in ("Cancelled",):
        raise HTTPException(403)
    booking.status = payload.status
    db_session.add(Notification(user_id=booking.customer_id, title="Booking updated", body=f"Your booking is now {payload.status}"))
    db_session.commit()
    return serialize_booking(db_session, booking)


@app.get("/api/messages")
def messages(user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    rows = db_session.query(Message).filter(or_(Message.sender_id == user.id, Message.recipient_id == user.id)).order_by(Message.created_at.desc()).all()
    return [{"id": m.id, "sender_id": m.sender_id, "recipient_id": m.recipient_id, "body": m.body, "read": m.read, "created_at": m.created_at.isoformat()} for m in rows]


@app.post("/api/messages")
def send_message(payload: MessageRequest, user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    if not db_session.get(User, payload.recipient_id):
        raise HTTPException(404, "Recipient not found")
    message = Message(sender_id=user.id, recipient_id=payload.recipient_id, body=payload.body)
    db_session.add(message)
    db_session.add(Notification(user_id=payload.recipient_id, title="New message", body=payload.body[:80]))
    db_session.commit()
    return {"id": message.id, "sender_id": user.id, "recipient_id": payload.recipient_id, "body": message.body, "read": False}


@app.get("/api/notifications")
def notifications(user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    rows = db_session.query(Notification).filter(Notification.user_id == user.id).order_by(Notification.created_at.desc()).all()
    return [{"id": n.id, "title": n.title, "body": n.body, "read": n.read, "created_at": n.created_at.isoformat()} for n in rows]


@app.post("/api/reviews")
def create_review(payload: ReviewRequest, user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    if user.role != "customer" or payload.rating not in range(1, 6):
        raise HTTPException(422, "Valid customer credentials and rating from 1 to 5 are required")
    review = Review(customer_id=user.id, business_id=payload.business_id, rating=payload.rating, comment=payload.comment)
    db_session.add(review)
    db_session.flush()
    business = db_session.get(Business, payload.business_id)
    reviews = db_session.query(Review).filter(Review.business_id == payload.business_id).all()
    business.rating = round(sum(r.rating for r in reviews) / len(reviews), 1)
    business.review_count = len(reviews)
    db_session.commit()
    return {"id": review.id, "rating": review.rating, "comment": review.comment}


@app.post("/api/favorites/{business_id}")
def toggle_favorite(business_id: int, user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    existing = db_session.query(Favorite).filter(Favorite.user_id == user.id, Favorite.business_id == business_id).first()
    if existing:
        db_session.delete(existing)
        db_session.commit()
        return {"favorited": False}
    db_session.add(Favorite(user_id=user.id, business_id=business_id))
    db_session.commit()
    return {"favorited": True}


@app.get("/api/favorites")
def favorites(user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    ids = [f.business_id for f in db_session.query(Favorite).filter(Favorite.user_id == user.id).all()]
    return [serialize_business(db_session, b) for b in db_session.query(Business).filter(Business.id.in_(ids)).all()] if ids else []


@app.get("/api/admin/stats")
def admin_stats(user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    if user.role != "admin":
        raise HTTPException(403)
    return {
        "customers": db_session.query(User).filter(User.role == "customer").count(),
        "businesses": db_session.query(Business).count(),
        "verified": db_session.query(Business).filter(Business.verified == True).count(),
        "pending_verifications": db_session.query(Business).filter(Business.verified == False).count(),
        "bookings": db_session.query(Booking).count(),
        "active_bookings": db_session.query(Booking).filter(Booking.status.in_(["Pending", "Accepted", "Confirmed", "In Progress"])).count(),
        "completed": db_session.query(Booking).filter(Booking.status == "Completed").count(),
    }


_ai_usage = {}


def _authorized_nexus_context(user: User, db_session: Session) -> str:
    if user.role == "customer":
        bookings = db_session.query(Booking).filter(Booking.customer_id == user.id).all()
        booking_data = []
        for booking in bookings:
            business = db_session.get(Business, booking.business_id)
            service = db_session.get(Service, booking.service_id)
            booking_data.append({
                "id": booking.id,
                "status": booking.status,
                "scheduled_at": booking.scheduled_at.isoformat(),
                "business": business.name if business else None,
                "service": service.name if service else None,
            })
        return f"Customer: {user.name}. Authorized booking data: {booking_data}. The assistant must not claim access to other users' records."

    if user.role == "business":
        business = db_session.query(Business).filter(Business.owner_id == user.id).first()
        if not business:
            return f"Business user: {user.name}. No business profile is registered for this account."
        bookings = db_session.query(Booking).filter(Booking.business_id == business.id).all()
        services = db_session.query(Service).filter(Service.business_id == business.id).all()
        reviews = db_session.query(Review).filter(Review.business_id == business.id).all()
        return (
            f"Authorized business: {business.name}. "
            f"Services: {[{'id': s.id, 'name': s.name, 'price': s.price, 'active': s.active} for s in services]}. "
            f"Bookings: {[{'status': b.status, 'scheduled_at': b.scheduled_at.isoformat()} for b in bookings]}. "
            f"Reviews: {[{'rating': r.rating, 'comment': r.comment} for r in reviews]}."
        )

    customers = db_session.query(User).filter(User.role == "customer").count()
    businesses = db_session.query(Business).count()
    verified = db_session.query(Business).filter(Business.verified == True).count()
    pending = db_session.query(Business).filter(Business.verified == False).count()
    bookings = db_session.query(Booking).all()
    status_counts = {}
    for booking in bookings:
        status_counts[booking.status] = status_counts.get(booking.status, 0) + 1
    return (
        f"Administrator platform totals: customers={customers}, businesses={businesses}, verified_businesses={verified}, "
        f"pending_verifications={pending}, bookings={len(bookings)}, booking_statuses={status_counts}. "
        "Use only these aggregated platform records."
    )


@app.get("/api/ai/conversations")
def ai_conversations(user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    rows = db_session.query(AIConversation).filter(AIConversation.user_id == user.id).order_by(AIConversation.updated_at.desc()).all()
    return [{"id": row.id, "title": row.title, "updated_at": row.updated_at.isoformat()} for row in rows]


@app.post("/api/ai/conversations")
def ai_create_conversation(payload: AIConversationRequest, user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    row = AIConversation(user_id=user.id, title=payload.title or "New conversation")
    db_session.add(row)
    db_session.commit()
    return {"id": row.id, "title": row.title, "updated_at": row.updated_at.isoformat()}


@app.get("/api/ai/conversations/{conversation_id}/messages")
def ai_messages(conversation_id: int, user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    conversation = db_session.get(AIConversation, conversation_id)
    if not conversation or conversation.user_id != user.id:
        raise HTTPException(404, "Conversation not found")
    rows = db_session.query(AIMessage).filter(AIMessage.conversation_id == conversation_id).order_by(AIMessage.created_at.asc()).all()
    return [{"id": row.id, "role": row.role, "content": row.content, "created_at": row.created_at.isoformat()} for row in rows]


@app.delete("/api/ai/conversations/{conversation_id}")
def ai_delete_conversation(conversation_id: int, user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    conversation = db_session.get(AIConversation, conversation_id)
    if not conversation or conversation.user_id != user.id:
        raise HTTPException(404, "Conversation not found")
    db_session.query(AIMessage).filter(AIMessage.conversation_id == conversation_id).delete()
    db_session.delete(conversation)
    db_session.commit()
    return {"deleted": True}


@app.post("/api/ai/chat")
async def ai_chat(payload: AIChatRequest, user: User = Depends(get_current_user), db_session: Session = Depends(db)):
    if not payload.message.strip():
        raise HTTPException(422, "Message cannot be empty")

    today = datetime.utcnow().date().isoformat()
    usage_key = f"{user.id}:{today}"
    usage = _ai_usage.get(usage_key, 0)
    if usage >= 20:
        raise HTTPException(429, "Daily AI usage limit reached")

    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(503, "Gemini is not configured. Set GEMINI_API_KEY on the server.")

    conversation = None
    if payload.conversation_id:
        conversation = db_session.get(AIConversation, payload.conversation_id)
        if not conversation or conversation.user_id != user.id:
            raise HTTPException(404, "Conversation not found")
    if not conversation:
        title = payload.message.strip()[:48]
        conversation = AIConversation(user_id=user.id, title=title)
        db_session.add(conversation)
        db_session.flush()

    db_session.add(AIMessage(conversation_id=conversation.id, role="user", content=payload.message.strip()))
    history = db_session.query(AIMessage).filter(AIMessage.conversation_id == conversation.id).order_by(AIMessage.created_at.asc()).limit(20).all()

    role_instruction = {
        "customer": "You are NEXUS's customer assistant. Help the user discover, compare, and book authorized services. Answer booking questions only from the provided context.",
        "business": "You are NEXUS's business assistant. Analyze only the authorized business context and provide operational insights, review summaries, and response drafts.",
        "admin": "You are NEXUS's administrator assistant. Summarize only the provided aggregated platform data and offer administrative insights.",
    }[user.role]
    system_prompt = (
        f"{role_instruction} Never invent businesses, bookings, prices, revenue, reviews, or analytics. "
        "You may describe general platform capabilities. Do not perform payments, bookings, approvals, or administrative actions. "
        f"Authorized NEXUS context: {_authorized_nexus_context(user, db_session)}"
    )
    contents = [{"role": "user", "parts": [{"text": system_prompt}]}]
    for item in history:
        contents.append({"role": "user" if item.role == "user" else "model", "parts": [{"text": item.content}]})

    models = ("gemini-flash-latest",)
    last_error = "Gemini request failed"
    assistant_text = ""
    async with httpx.AsyncClient(timeout=30.0) as client:
        for model in models:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            try:
                response = await client.post(
                    url,
                    headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
                    json={"contents": contents},
                )
            except httpx.RequestError as exc:
                last_error = "Unable to reach Gemini"
                continue
            if response.status_code == 200:
                data = response.json()
                try:
                    assistant_text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
                    break
                except (KeyError, IndexError, TypeError):
                    last_error = "Gemini returned an unexpected response"
                    break
            if response.status_code in (401, 403):
                last_error = "Gemini rejected the server credentials"
                break
            if response.status_code == 429:
                last_error = "Gemini usage limit reached"
                break
            last_error = f"Gemini request failed ({response.status_code})"

    if not assistant_text:
        db_session.rollback()
        raise HTTPException(502, last_error)

    db_session.add(AIMessage(conversation_id=conversation.id, role="assistant", content=assistant_text))
    conversation.updated_at = datetime.utcnow()
    db_session.commit()
    _ai_usage[usage_key] = usage + 1
    return {"conversation_id": conversation.id, "title": conversation.title, "message": {"role": "assistant", "content": assistant_text}}
