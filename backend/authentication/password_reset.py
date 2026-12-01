import hashlib
import hmac
import logging
import secrets
from datetime import timedelta

from django.conf import settings
from django.core.mail import send_mail
from django.db.models import F
from django.utils import timezone

from .models import PasswordResetCode

logger = logging.getLogger(__name__)

CODE_LENGTH = 6
CODE_LIFETIME = timedelta(minutes=15)
# A new code is not sent again within this time, so the form cannot be used to flood an inbox
RESEND_COOLDOWN = timedelta(seconds=60)
# After this many wrong guesses the code stops working, even if the next guess is right
MAX_WRONG_ATTEMPTS = 5


def _hash_code(user, code):
    key = settings.SECRET_KEY.encode()
    return hmac.new(key, f"{user.pk}:{code}".encode(), hashlib.sha256).hexdigest()


def send_reset_code(user):
    """Emails a new code to the user. Returns False when a code was sent less than a minute ago."""
    now = timezone.now()
    if PasswordResetCode.objects.filter(user=user, created_at__gt=now - RESEND_COOLDOWN).exists():
        return False

    code = f"{secrets.randbelow(10 ** CODE_LENGTH):0{CODE_LENGTH}d}"
    # Only the newest code works
    PasswordResetCode.objects.filter(user=user, used=False).update(used=True)
    PasswordResetCode.objects.create(
        user=user, code_hash=_hash_code(user, code), expires_at=now + CODE_LIFETIME
    )

    minutes = int(CODE_LIFETIME.total_seconds() // 60)
    try:
        send_mail(
            subject="Your Liveler password reset code",
            message=(
                f"Hi {user.first_name or 'there'},\n\n"
                f"Your Liveler password reset code is {code}\n\n"
                f"It works for {minutes} minutes. If you did not ask to reset your password, "
                "you can ignore this email.\n"
            ),
            from_email=None,
            recipient_list=[user.email],
        )
    except Exception:
        # The caller answers the same way whether or not an email went out
        logger.exception("Could not send the password reset email to user %s", user.pk)
    return True


def verify_reset_code(user, code):
    """Returns the matching reset code record, or None. A wrong guess counts against the code."""
    record = (
        PasswordResetCode.objects.filter(user=user, used=False, expires_at__gt=timezone.now())
        .order_by("-created_at")
        .first()
    )
    if record is None or record.failed_attempts >= MAX_WRONG_ATTEMPTS:
        return None
    if hmac.compare_digest(record.code_hash, _hash_code(user, code)):
        return record
    PasswordResetCode.objects.filter(pk=record.pk).update(failed_attempts=F("failed_attempts") + 1)
    return None
