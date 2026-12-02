from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import User, utcnow
from app.services.security import hash_device_key

_TOUCH_AFTER_SECONDS = 60


def get_or_create_user(db: Session, device_key: str) -> User:
    key_hash = hash_device_key(device_key)
    user = db.scalar(select(User).where(User.key_hash == key_hash))

    if user is None:
        user = User(key_hash=key_hash)
        db.add(user)
        try:
            db.commit()
        except IntegrityError:
            # Two first requests with the same key raced; the other one won.
            db.rollback()
            user = db.scalar(select(User).where(User.key_hash == key_hash))
            if user is None:
                raise
        return user

    now = utcnow()
    if (now - user.last_seen_at).total_seconds() > _TOUCH_AFTER_SECONDS:
        user.last_seen_at = now
        db.commit()
    return user