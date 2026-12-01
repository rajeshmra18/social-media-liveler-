from django.contrib.auth.models import update_last_login
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from chat.models import hidden_from

from . import login_lock
from .account_deletion import delete_account, why_not_delete
from .models import PasswordResetCode, User
from .password_reset import send_reset_code
from .serializers import (
    ForgotPasswordSerializer,
    LoginSerializer,
    ProfileSerializer,
    ProfileUpdateSerializer,
    PublicProfileSerializer,
    RegisterSerializer,
    ResetPasswordSerializer,
    UserSerializer,
)


def auth_response(user, status_code):
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": UserSerializer(user).data}, status=status_code)


class AuthThrottleMixin:
    """Limits how often one address may call this, so accounts cannot be guessed or flooded (see settings)."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"


class RegisterView(AuthThrottleMixin, APIView):
    """POST /api/auth/register/ - creates an account and signs it in."""

    # No token needed, and an old token sent by the app must not block signing up
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        update_last_login(None, user)
        return auth_response(user, status.HTTP_201_CREATED)


class LoginView(AuthThrottleMixin, APIView):
    """
    POST /api/auth/login/ - checks email and password and returns the login token. Five wrong passwords
    for one email from one address lock it for 15 minutes (429), even if the right one comes next.
    """

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        email = str(request.data.get("email", ""))
        if email and login_lock.is_locked("app", request, email):
            return Response({"detail": login_lock.LOCKED_MESSAGE}, status=status.HTTP_429_TOO_MANY_REQUESTS)

        serializer = LoginSerializer(data=request.data, context={"request": request})
        if not serializer.is_valid():
            # A wrong email or password, rather than a field left empty
            if email and "non_field_errors" in serializer.errors:
                login_lock.record_failure("app", request, email)
            raise ValidationError(serializer.errors)
        login_lock.clear("app", request, email)
        user = serializer.validated_data["user"]
        update_last_login(None, user)
        return auth_response(user, status.HTTP_200_OK)


class LogoutView(APIView):
    """POST /api/auth/logout/ - deletes the login token used for this request."""

    def post(self, request):
        request.auth.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    """GET /api/auth/me/ - the signed-in user. The app uses it to check a saved token."""

    def get(self, request):
        return Response(UserSerializer(request.user).data)


class ForgotPasswordView(AuthThrottleMixin, APIView):
    """POST /api/auth/forgot-password/ - emails a 6-digit code to the account, if there is one."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.filter(email__iexact=serializer.validated_data["email"], is_active=True).first()
        if user:
            send_reset_code(user)
        # Same answer whether or not the email has an account, so it cannot be used to look people up
        return Response({"detail": "If an account with that email exists, we have sent a 6-digit code to it."})


class ResetPasswordView(AuthThrottleMixin, APIView):
    """POST /api/auth/reset-password/ - sets a new password using the emailed code."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        with transaction.atomic():
            user.set_password(serializer.validated_data["new_password"])
            user.save(update_fields=["password"])
            PasswordResetCode.objects.filter(user=user).update(used=True)
            # Whoever was signed in with the old password is signed out
            Token.objects.filter(user=user).delete()
        return Response({"detail": "Your password has been changed. Please log in."})


class ProfileMeView(APIView):
    """
    GET /api/profile/me/ - the signed-in user's profile.
    PATCH /api/profile/me/ - changes first_name, last_name, email (with current_password), country_code and
    phone_number, date_of_birth, bio, payout_details, is_private and/or profile_photo (send multipart form
    data when a photo is included).
    """

    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get(self, request):
        return Response(ProfileSerializer(request.user).data)

    def patch(self, request):
        serializer = ProfileUpdateSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(ProfileSerializer(request.user).data)


class DeleteAccountView(APIView):
    """
    POST /api/profile/me/delete/ - {"password": "..."} closes the signed-in account for good (see
    account_deletion.py). Five wrong passwords lock it for 15 minutes, as at sign-in.
    """

    def post(self, request):
        user = request.user
        if login_lock.is_locked("delete", request, user.email):
            return Response({"detail": login_lock.LOCKED_MESSAGE}, status=status.HTTP_429_TOO_MANY_REQUESTS)
        password = str(request.data.get("password", ""))
        if not password or not user.check_password(password):
            login_lock.record_failure("delete", request, user.email)
            return Response({"password": ["That password is not right."]}, status=status.HTTP_400_BAD_REQUEST)
        reason = why_not_delete(user)
        if reason:
            return Response({"detail": reason}, status=status.HTTP_409_CONFLICT)
        login_lock.clear("delete", request, user.email)
        delete_account(user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PublicProfileView(APIView):
    """
    GET /api/profile/<id>/ - someone's profile as others see it: name, photo, bio and the counts of
    posts, followers and following. Answers 404 for an account that does not exist or is closed, or
    that blocked you.
    """

    def get(self, request, pk):
        user = get_object_or_404(User, pk=pk, is_active=True)
        if hidden_from(user, request.user):
            raise NotFound("This account is not available.")
        return Response(PublicProfileSerializer(user, context={"request": request}).data)
