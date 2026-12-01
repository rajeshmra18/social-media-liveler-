from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from authentication.models import Follow, User
from chat.models import block_account
from posts.models import Comment, Like, Post

from .models import Notification


def person(email, first):
    return User.objects.create_user(email=email, password="Str0ng-Passw0rd!", first_name=first, last_name="Nair")


class NotificationTestCase(APITestCase):
    def setUp(self):
        self.asha = person("asha@example.com", "Asha")
        self.ben = person("ben@example.com", "Ben")
        self.post = Post.objects.create(author=self.asha, media="posts/x.jpg", media_type="image", caption="Sunset")
        self.sign_in(self.asha)

    def sign_in(self, user):
        token, _ = Token.objects.get_or_create(user=user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")

    def rows(self):
        return self.client.get(reverse("notification-list")).data["results"]

    def unread(self):
        return self.client.get(reverse("notification-unread")).data["unread"]

    def kinds(self):
        return [row["kind"] for row in self.rows()]


class MadeTests(NotificationTestCase):
    def test_a_like_tells_the_author_and_shows_the_post(self):
        self.sign_in(self.ben)
        self.client.post(reverse("post-like", args=[self.post.id]))
        self.sign_in(self.asha)

        row = self.rows()[0]
        self.assertEqual(row["kind"], "like")
        self.assertEqual(row["actor"]["id"], self.ben.pk)
        self.assertEqual(row["post"]["id"], self.post.id)
        self.assertFalse(row["read"])

    def test_a_comment_tells_the_author_with_its_text(self):
        self.sign_in(self.ben)
        self.client.post(reverse("post-comments", args=[self.post.id]), {"text": "Lovely"}, format="json")
        self.sign_in(self.asha)

        row = self.rows()[0]
        self.assertEqual(row["kind"], "comment")
        self.assertEqual(row["comment"], "Lovely")

    def test_a_follow_tells_them_and_says_how_you_stand(self):
        self.sign_in(self.ben)
        self.client.post(reverse("profile-follow", args=[self.asha.pk]))
        self.sign_in(self.asha)

        row = self.rows()[0]
        self.assertEqual(row["kind"], "follow")
        self.assertEqual(row["follow_status"], "none")

        self.client.post(reverse("profile-follow", args=[self.ben.pk]))
        self.assertEqual(self.rows()[0]["follow_status"], "following")

    def test_your_own_like_and_comment_tell_nobody(self):
        Like.objects.create(user=self.asha, post=self.post)
        Comment.objects.create(post=self.post, author=self.asha, text="Mine")

        self.assertEqual(self.rows(), [])

    def test_a_request_turns_into_a_follow_once_accepted(self):
        link = Follow.objects.create(follower=self.ben, following=self.asha, status=Follow.Status.PENDING)
        self.assertEqual(self.kinds(), ["follow_request"])

        self.client.post(reverse("follow-request-accept", args=[link.pk]))
        self.assertEqual(self.kinds(), ["follow"])

    def test_going_public_turns_requests_into_follows(self):
        self.asha.is_private = True
        self.asha.save()
        Follow.objects.create(follower=self.ben, following=self.asha, status=Follow.Status.PENDING)

        self.client.patch(reverse("profile-me"), {"is_private": False}, format="json")
        self.assertEqual(self.kinds(), ["follow"])


class TakenBackTests(NotificationTestCase):
    def test_taking_a_like_back_removes_it(self):
        like = Like.objects.create(user=self.ben, post=self.post)
        self.assertEqual(self.kinds(), ["like"])

        like.delete()
        self.assertEqual(self.rows(), [])

    def test_deleting_a_comment_removes_it(self):
        comment = Comment.objects.create(post=self.post, author=self.ben, text="Hi")
        self.assertEqual(self.kinds(), ["comment"])

        comment.delete()
        self.assertEqual(self.rows(), [])

    def test_unfollowing_or_a_declined_request_removes_it(self):
        link = Follow.objects.create(follower=self.ben, following=self.asha, status=Follow.Status.ACCEPTED)
        link.delete()
        self.assertEqual(self.rows(), [])

        pending = Follow.objects.create(follower=self.ben, following=self.asha, status=Follow.Status.PENDING)
        self.client.delete(reverse("follow-request-decline", args=[pending.pk]))
        self.assertEqual(self.rows(), [])

    def test_deleting_the_post_removes_them(self):
        Like.objects.create(user=self.ben, post=self.post)
        Comment.objects.create(post=self.post, author=self.ben, text="Hi")

        self.post.delete()
        self.assertFalse(Notification.objects.exists())


class ListTests(NotificationTestCase):
    def test_needs_a_token(self):
        self.client.credentials()
        self.assertEqual(self.client.get(reverse("notification-list")).status_code, 401)

    def test_you_only_see_your_own(self):
        Like.objects.create(user=self.ben, post=self.post)
        self.sign_in(self.ben)

        self.assertEqual(self.rows(), [])
        self.assertEqual(self.unread(), 0)

    def test_newest_first(self):
        Like.objects.create(user=self.ben, post=self.post)
        Comment.objects.create(post=self.post, author=self.ben, text="Hi")

        self.assertEqual(self.kinds(), ["comment", "like"])

    def test_reading_clears_the_count_for_you_only(self):
        Like.objects.create(user=self.ben, post=self.post)
        other = Post.objects.create(author=self.ben, media="posts/y.jpg", media_type="image")
        Like.objects.create(user=self.asha, post=other)
        self.assertEqual(self.unread(), 1)

        self.client.post(reverse("notification-read"))

        self.assertEqual(self.unread(), 0)
        self.assertTrue(self.rows()[0]["read"])
        self.sign_in(self.ben)
        self.assertEqual(self.unread(), 1)

    def test_a_block_hides_them_either_way_and_ends_follow_rows(self):
        Like.objects.create(user=self.ben, post=self.post)
        Follow.objects.create(follower=self.ben, following=self.asha, status=Follow.Status.ACCEPTED)

        block_account(self.ben, self.asha)

        self.assertEqual(self.rows(), [])
        self.assertEqual(self.unread(), 0)
        self.assertFalse(Notification.objects.filter(kind="follow").exists())

    def test_a_closed_account_disappears(self):
        Like.objects.create(user=self.ben, post=self.post)
        User.objects.filter(pk=self.ben.pk).update(is_active=False)

        self.assertEqual(self.rows(), [])
        self.assertEqual(self.unread(), 0)

    def test_more_rows_do_not_cost_more_queries(self):
        for number in range(3):
            Like.objects.create(user=person(f"p{number}@example.com", "P"), post=self.post)
        before = self.count_queries()
        Like.objects.create(user=person("more@example.com", "More"), post=self.post)
        self.assertEqual(self.count_queries(), before)

    def count_queries(self):
        with CaptureQueriesContext(connection) as queries:
            self.client.get(reverse("notification-list"))
        return len(queries)
