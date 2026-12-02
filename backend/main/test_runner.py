"""
Runs the tests with an empty cache at the start of each one. Sign-in limits and wrong-password counts
are kept in the cache, and without this one test's sign-ins would count against the next.

Passwords are also stored the quick way while testing. The real way is slow on purpose, and the tests
create many accounts. The live server is not affected.
"""
import unittest

from django.core.cache import cache
from django.test import override_settings
from django.test.runner import DiscoverRunner

QUICK_PASSWORDS = override_settings(PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'])


class CacheClearingResult(unittest.TextTestResult):
    def startTest(self, test):
        cache.clear()
        super().startTest(test)


class Runner(DiscoverRunner):
    def setup_test_environment(self, **kwargs):
        super().setup_test_environment(**kwargs)
        QUICK_PASSWORDS.enable()

    def teardown_test_environment(self, **kwargs):
        QUICK_PASSWORDS.disable()
        super().teardown_test_environment(**kwargs)

    def get_resultclass(self):
        return super().get_resultclass() or CacheClearingResult
