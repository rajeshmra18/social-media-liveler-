"""
Runs the tests with an empty cache at the start of each one. Sign-in limits and wrong-password counts
are kept in the cache, and without this one test's sign-ins would count against the next.
"""
import unittest

from django.core.cache import cache
from django.test.runner import DiscoverRunner


class CacheClearingResult(unittest.TextTestResult):
    def startTest(self, test):
        cache.clear()
        super().startTest(test)


class Runner(DiscoverRunner):
    def get_resultclass(self):
        return super().get_resultclass() or CacheClearingResult
