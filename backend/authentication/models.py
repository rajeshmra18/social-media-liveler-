import os
import uuid

import phonenumbers
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models


def profile_photo_path(instance, filename):
    """Each upload gets a random name, so an old photo's address never shows the new one."""
    extension = os.path.splitext(filename)[1].lower()
    return f"profile_photos/{instance.pk}/{uuid.uuid4().hex}{extension}"


class UserManager(BaseUserManager):
    """Creates users that sign in with an email address instead of a username."""

    use_in_migrations = True

    def _create_user(self, email, password, **extra_fields):
        if not email:
            raise ValueError("An email address is required.")
        email = self.normalize_email(email).lower()
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")
        return self._create_user(email, password, **extra_fields)


class User(AbstractUser):
    class Gender(models.TextChoices):
        MALE = "male", "Male"
        FEMALE = "female", "Female"

    username = None
    email = models.EmailField(unique=True)

    # Phone details are required when registering through the API, but optional here
    # so admin accounts made with "createsuperuser" do not need them.
    country_code = models.CharField(
        max_length=2, blank=True, help_text="ISO 3166-1 country of the phone number, e.g. IN"
    )
    phone_number = models.CharField(
        max_length=20, unique=True, null=True, blank=True, help_text="International format, e.g. +919876543210"
    )
    date_of_birth = models.DateField(null=True, blank=True)
    gender = models.CharField(max_length=10, choices=Gender.choices, blank=True)

    # Shown on the profile page and edited from the app
    bio = models.CharField(max_length=500, blank=True)
    profile_photo = models.ImageField(upload_to=profile_photo_path, blank=True)
    # Where earnings are paid out. Only the account owner ever gets this back from the API.
    payout_details = models.CharField(max_length=255, blank=True)
    # A private account's posts are only seen by its followers, and following it needs its approval
    is_private = models.BooleanField(default=False)
    # Set when the owner deleted the account from the app; its personal details are gone (see account_deletion.py)
    deleted_at = models.DateTimeField(null=True, blank=True)
    # Online status in chats: the app says when it is open (every 30 s) and when it closes (chat/presence.py)
    app_open = models.BooleanField(default=False)
    last_seen_at = models.DateTimeField(null=True, blank=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["first_name", "last_name"]

    objects = UserManager()

    def __str__(self):
        return self.email

    @property
    def dialing_code(self):
        """Calling code of the phone number, e.g. "+91"."""
        if not self.phone_number:
            return ""
        try:
            return f"+{phonenumbers.parse(self.phone_number).country_code}"
        except phonenumbers.NumberParseException:
            return ""


class Follow(models.Model):
    """
    One account following another. Following a private account starts as a request (pending) that
    the private account accepts; following a public account is accepted at once.
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Requested"
        ACCEPTED = "accepted", "Following"

    follower = models.ForeignKey(User, on_delete=models.CASCADE, related_name="following_links")
    following = models.ForeignKey(User, on_delete=models.CASCADE, related_name="follower_links")
    status = models.CharField(max_length=8, choices=Status.choices, default=Status.ACCEPTED)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["follower", "following"], name="follow_once"),
            models.CheckConstraint(condition=~models.Q(follower=models.F("following")), name="no_self_follow"),
        ]
        indexes = [
            # Someone's followers, and their incoming requests
            models.Index(fields=["following", "status", "-created_at"], name="follow_followers_idx"),
            # Who someone follows
            models.Index(fields=["follower", "status", "-created_at"], name="follow_following_idx"),
        ]

    def __str__(self):
        return f"{self.follower_id} -> {self.following_id} ({self.status})"


def follower_count(user):
    return Follow.objects.filter(following=user, status=Follow.Status.ACCEPTED).count()


def following_count(user):
    return Follow.objects.filter(follower=user, status=Follow.Status.ACCEPTED).count()


def follow_status(viewer, user):
    """How the viewer stands with this account: "following", "requested" or "none"."""
    if viewer is None or not viewer.is_authenticated or viewer.pk == user.pk:
        return "none"
    link = Follow.objects.filter(follower=viewer, following=user).values_list("status", flat=True).first()
    if link == Follow.Status.ACCEPTED:
        return "following"
    return "requested" if link == Follow.Status.PENDING else "none"


def can_see_posts(viewer, user):
    """
    Anyone sees a public account's posts; a private account's posts are for itself and its followers.
    Neither side of a block sees the other's.
    """
    from chat.models import blocked_either_way

    if viewer is not None and viewer.pk == user.pk:
        return True
    if viewer is not None and viewer.is_authenticated and blocked_either_way(viewer, user):
        return False
    if not user.is_private:
        return True
    return Follow.objects.filter(follower=viewer, following=user, status=Follow.Status.ACCEPTED).exists()


class PasswordResetCode(models.Model):
    """A 6-digit code emailed to a user who forgot their password. Only a hash of the code is saved."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="password_reset_codes")
    code_hash = models.CharField(max_length=64)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    failed_attempts = models.PositiveSmallIntegerField(default=0)
    used = models.BooleanField(default=False)

    def __str__(self):
        return f"Reset code for {self.user.email} ({self.created_at:%Y-%m-%d %H:%M})"
