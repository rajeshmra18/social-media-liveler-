"""
Stops password guessing: after LOGIN_TRIES wrong passwords for one email from one address, that pair is
locked for LOGIN_LOCK_SECONDS. Used by the app's sign-in and the admin panel's, each with its own count.
The counts live in the cache (Redis when REDIS_URL is set, see settings).
"""
import hashlib

from django.core.cache import cache
from rest_framework.throttling import BaseThrottle

LOGIN_TRIES = 5
LOGIN_LOCK_SECONDS = 15 * 60
LOCKED_MESSAGE = "Too many tries. Please wait 15 minutes and try again."


def _key(scope, request, email):
    # The visitor's own address, also behind nginx (see NUM_PROXIES in settings)
    who = f"{email.strip().lower()}|{BaseThrottle().get_ident(request)}"
    return f"{scope}-login:{hashlib.sha256(who.encode()).hexdigest()}"


def is_locked(scope, request, email):
    return cache.get(_key(scope, request, email), 0) >= LOGIN_TRIES


def record_failure(scope, request, email):
    key = _key(scope, request, email)
    cache.add(key, 0, LOGIN_LOCK_SECONDS)
    try:
        cache.incr(key)
    except ValueError:
        # The count ran out between the two lines above
        cache.set(key, 1, LOGIN_LOCK_SECONDS)


def clear(scope, request, email):
    cache.delete(_key(scope, request, email))
