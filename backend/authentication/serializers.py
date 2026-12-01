from datetime import date

import phonenumbers
from django.contrib.auth import authenticate, password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from rest_framework import serializers

from chat.models import has_blocked
from notifications.models import Notification

from .models import Follow, User, can_see_posts, follow_status, follower_count, following_count
from .password_reset import CODE_LENGTH, verify_reset_code

# Nobody registering is older than this
MAX_AGE_YEARS = 120


def clean_email(value, user=None):
    """Lower-case, and not taken by another account (the one being edited may keep its own)."""
    value = value.lower()
    taken = User.objects.filter(email__iexact=value)
    if user is not None:
        taken = taken.exclude(pk=user.pk)
    if taken.exists():
        raise serializers.ValidationError("An account with this email already exists.")
    return value


def clean_country_code(value):
    value = value.upper()
    if value not in phonenumbers.SUPPORTED_REGIONS:
        raise serializers.ValidationError("Select a valid country.")
    return value


def clean_phone_number(value, region, user=None):
    """Checks the number against the country and returns it as +<country code><number>."""
    message = "Enter a valid phone number for the selected country."
    try:
        number = phonenumbers.parse(value, region)
    except phonenumbers.NumberParseException:
        raise serializers.ValidationError(message)
    if not phonenumbers.is_valid_number_for_region(number, region):
        raise serializers.ValidationError(message)

    formatted = phonenumbers.format_number(number, phonenumbers.PhoneNumberFormat.E164)
    taken = User.objects.filter(phone_number=formatted)
    if user is not None:
        taken = taken.exclude(pk=user.pk)
    if taken.exists():
        raise serializers.ValidationError("An account with this phone number already exists.")
    return formatted


def clean_date_of_birth(value):
    today = date.today()
    if value > today:
        raise serializers.ValidationError("Date of birth cannot be in the future.")
    if value.year < today.year - MAX_AGE_YEARS:
        raise serializers.ValidationError("Enter a valid date of birth.")
    return value


class UserSerializer(serializers.ModelSerializer):
    dialing_code = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "first_name",
            "last_name",
            "email",
            "country_code",
            "dialing_code",
            "phone_number",
            "date_of_birth",
            "gender",
        ]
        read_only_fields = fields


class RegisterSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(
        write_only=True, max_length=128, trim_whitespace=False, style={"input_type": "password"}
    )
    # ISO 3166-1 alpha-2 code of the country picked in the app, e.g. "IN"
    country_code = serializers.CharField(max_length=2)
    # Number as typed by the user, without the country calling code, e.g. "98765 43210"
    phone_number = serializers.CharField(max_length=30)
    date_of_birth = serializers.DateField()
    gender = serializers.ChoiceField(choices=User.Gender.choices)

    def validate_email(self, value):
        return clean_email(value)

    def validate_country_code(self, value):
        return clean_country_code(value)

    def validate_phone_number(self, value):
        region = str(self.initial_data.get("country_code", "")).upper()
        if region not in phonenumbers.SUPPORTED_REGIONS:
            # The country error is reported on its own field
            return value
        return clean_phone_number(value, region)

    def validate_password(self, value):
        # Use the other typed details so the password cannot be too close to them
        candidate = User(
            first_name=str(self.initial_data.get("first_name", "")),
            last_name=str(self.initial_data.get("last_name", "")),
            email=str(self.initial_data.get("email", "")),
        )
        try:
            password_validation.validate_password(value, user=candidate)
        except DjangoValidationError as error:
            raise serializers.ValidationError(list(error.messages))
        return value

    def validate_date_of_birth(self, value):
        return clean_date_of_birth(value)

    def create(self, validated_data):
        try:
            with transaction.atomic():
                return User.objects.create_user(**validated_data)
        except IntegrityError:
            # Someone else registered the same email or phone number a moment ago
            raise serializers.ValidationError("An account with these details already exists.")


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        user = authenticate(
            request=self.context.get("request"),
            username=attrs["email"].lower(),
            password=attrs["password"],
        )
        if user is None:
            # Same message for a wrong email and a wrong password
            raise serializers.ValidationError("Invalid email or password.")
        attrs["user"] = user
        return attrs


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()


class ResetPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()
    code = serializers.CharField(max_length=CODE_LENGTH)
    new_password = serializers.CharField(
        write_only=True, max_length=128, trim_whitespace=False, style={"input_type": "password"}
    )

    def validate(self, attrs):
        user = User.objects.filter(email__iexact=attrs["email"], is_active=True).first()
        record = verify_reset_code(user, attrs["code"]) if user else None
        if record is None:
            # Same message for an unknown email, a wrong code and an expired code
            raise serializers.ValidationError({"code": ["Invalid or expired code."]})

        # The code is right, so a weak password does not use up the code
        try:
            password_validation.validate_password(attrs["new_password"], user=user)
        except DjangoValidationError as error:
            raise serializers.ValidationError({"new_password": list(error.messages)})

        attrs["user"] = user
        return attrs


# Largest profile photo accepted
MAX_PHOTO_BYTES = 5 * 1024 * 1024
PHOTO_FORMATS = {"JPEG", "PNG", "WEBP"}


class ProfileSerializer(serializers.ModelSerializer):
    """What the profile and edit-profile screens show for the signed-in user."""

    # Address of the photo, relative to the server (e.g. /media/profile_photos/1/ab12.jpg), or null
    profile_photo = serializers.SerializerMethodField()
    counts = serializers.SerializerMethodField()
    # The number without its country calling code or a leading 0, as it is typed in the edit screen, e.g. "9876543210"
    phone_national = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "first_name", "last_name", "email", "bio", "profile_photo", "payout_details", "is_private", "counts",
            "country_code", "phone_number", "phone_national", "date_of_birth",
            # The app shows its admin section to these accounts; the server still checks every request
            "is_staff", "is_superuser",
        ]
        read_only_fields = fields

    def get_profile_photo(self, user):
        return user.profile_photo.url if user.profile_photo else None

    def get_phone_national(self, user):
        if not user.phone_number:
            return ""
        try:
            number = phonenumbers.parse(user.phone_number)
        except phonenumbers.NumberParseException:
            return user.phone_number
        return phonenumbers.national_significant_number(number)

    def get_counts(self, user):
        return {
            "posts": user.posts.count(),
            "following": following_count(user),
            "followers": follower_count(user),
            # Follow requests waiting for this user's answer
            "requests": Follow.objects.filter(following=user, status=Follow.Status.PENDING).count(),
        }


class PublicProfileSerializer(serializers.ModelSerializer):
    """Someone's profile as other people see it: no email and no payout details."""

    name = serializers.SerializerMethodField()
    profile_photo = serializers.SerializerMethodField()
    counts = serializers.SerializerMethodField()
    is_me = serializers.SerializerMethodField()
    # "following", "requested" or "none": how the signed-in user stands with this account
    follow_status = serializers.SerializerMethodField()
    follows_you = serializers.SerializerMethodField()
    # False for a private account the signed-in user does not follow: its posts and lists stay hidden
    can_see_posts = serializers.SerializerMethodField()
    # True when the signed-in user blocked this account: its profile then only offers Unblock
    blocked_by_me = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "name", "first_name", "last_name", "bio", "profile_photo", "is_private", "counts", "is_me",
            "follow_status", "follows_you", "can_see_posts", "blocked_by_me",
        ]
        read_only_fields = fields

    def viewer(self):
        request = self.context.get("request")
        return request.user if request else None

    def get_follow_status(self, user):
        return follow_status(self.viewer(), user)

    def get_follows_you(self, user):
        viewer = self.viewer()
        if viewer is None or viewer.pk == user.pk:
            return False
        return Follow.objects.filter(follower=user, following=viewer, status=Follow.Status.ACCEPTED).exists()

    def get_can_see_posts(self, user):
        return can_see_posts(self.viewer(), user)

    def get_blocked_by_me(self, user):
        viewer = self.viewer()
        if viewer is None or not viewer.is_authenticated or viewer.pk == user.pk:
            return False
        return has_blocked(viewer, user)

    def get_name(self, user):
        return f"{user.first_name} {user.last_name}".strip() or "Liveler user"

    def get_profile_photo(self, user):
        return user.profile_photo.url if user.profile_photo else None

    def get_counts(self, user):
        return {"posts": user.posts.count(), "following": following_count(user), "followers": follower_count(user)}

    def get_is_me(self, user):
        request = self.context.get("request")
        return bool(request and request.user.id == user.id)


class ProfileUpdateSerializer(serializers.ModelSerializer):
    """
    Fields a user may change on their own profile. The email is the login, so changing it also needs the
    current password. A new phone number is checked against the country sent with it, or the saved one.
    """

    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    email = serializers.EmailField(max_length=254)
    current_password = serializers.CharField(write_only=True, required=False, trim_whitespace=False)
    country_code = serializers.CharField(max_length=2)
    phone_number = serializers.CharField(max_length=30)
    date_of_birth = serializers.DateField()
    bio = serializers.CharField(max_length=500, allow_blank=True)
    payout_details = serializers.CharField(max_length=255, allow_blank=True)

    class Meta:
        model = User
        fields = [
            "first_name", "last_name", "email", "current_password", "country_code", "phone_number",
            "date_of_birth", "bio", "payout_details", "profile_photo", "is_private",
        ]

    def validate_email(self, value):
        return clean_email(value, self.instance)

    def validate_country_code(self, value):
        return clean_country_code(value)

    def validate_phone_number(self, value):
        region = str(self.initial_data.get("country_code") or self.instance.country_code).upper()
        if region not in phonenumbers.SUPPORTED_REGIONS:
            raise serializers.ValidationError("Select the country of this number.")
        return clean_phone_number(value, region, self.instance)

    def validate_date_of_birth(self, value):
        return clean_date_of_birth(value)

    def validate(self, attrs):
        password = attrs.pop("current_password", "")
        if "email" in attrs and attrs["email"] != self.instance.email.lower():
            if not password or not self.instance.check_password(password):
                raise serializers.ValidationError(
                    {"current_password": "Enter your current password to change your email."}
                )
        # A new country alone would leave the saved number checked against the wrong country
        if "country_code" in attrs and "phone_number" not in attrs and attrs["country_code"] != self.instance.country_code:
            raise serializers.ValidationError({"phone_number": "Enter the phone number for this country."})
        return attrs

    def validate_profile_photo(self, photo):
        if photo.size > MAX_PHOTO_BYTES:
            raise serializers.ValidationError("The photo must be 5 MB or smaller.")
        # ImageField has already opened the file with Pillow, which tells us the real format
        if photo.image.format not in PHOTO_FORMATS:
            raise serializers.ValidationError("Use a JPEG, PNG or WebP photo.")
        return photo

    def update(self, user, validated_data):
        old_photo = user.profile_photo.name if user.profile_photo else ""
        was_private = user.is_private
        user = super().update(user, validated_data)
        if old_photo and user.profile_photo.name != old_photo:
            user.profile_photo.storage.delete(old_photo)
        # Like Instagram: going public lets everyone who asked to follow in
        if was_private and not user.is_private:
            Follow.objects.filter(following=user, status=Follow.Status.PENDING).update(status=Follow.Status.ACCEPTED)
            Notification.objects.filter(recipient=user, kind=Notification.Kind.FOLLOW_REQUEST).update(
                kind=Notification.Kind.FOLLOW
            )
        return user
