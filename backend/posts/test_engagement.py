import tempfile
from datetime import timedelta
from unittest.mock import patch

from django.test import override_settings
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from authentication.models import User

from .engagement import DAILY_LIKE_LIMIT
from .models import Comment, DailyLikes, Like, Post, PostView


@override_settings(MEDIA_ROOT=tempfile.mkdtemp())
class EngagementTestCase(APITestCase):
    def make_user(self, email, first="Test"):
        return User.objects.create_user(email=email, password="x-Pass-12345", first_name=first, last_name="User")

    def sign_in(self, user):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.create(user=user).key}")

    def make_post(self, author, caption=""):
        return Post.objects.create(author=author, media="posts/x.jpg", media_type="image", caption=caption)

    def setUp(self):
        self.me = self.make_user("me@example.com", "Me")
        self.other = self.make_user("other@example.com", "Other")
        self.sign_in(self.me)


class LikeTests(EngagementTestCase):
    def test_like_and_unlike(self):
        post = self.make_post(self.other)
        answer = self.client.post(f"/api/posts/{post.id}/like/")
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(answer.data, {"liked": True, "like_count": 1, "likes_left_today": DAILY_LIKE_LIMIT - 1})

        feed = self.client.get("/api/posts/").data["results"][0]
        self.assertTrue(feed["liked_by_me"])
        self.assertEqual(feed["like_count"], 1)

        answer = self.client.delete(f"/api/posts/{post.id}/like/")
        self.assertEqual(answer.data["liked"], False)
        self.assertEqual(answer.data["like_count"], 0)
        # Taking a like back does not give it back
        self.assertEqual(answer.data["likes_left_today"], DAILY_LIKE_LIMIT - 1)
        self.assertFalse(self.client.get("/api/posts/").data["results"][0]["liked_by_me"])

    def test_liking_twice_costs_one_like(self):
        post = self.make_post(self.other)
        self.client.post(f"/api/posts/{post.id}/like/")
        answer = self.client.post(f"/api/posts/{post.id}/like/")
        self.assertEqual(answer.data["like_count"], 1)
        self.assertEqual(answer.data["likes_left_today"], DAILY_LIKE_LIMIT - 1)
        self.assertEqual(Like.objects.count(), 1)

    def test_daily_limit(self):
        posts = [self.make_post(self.other) for _ in range(DAILY_LIKE_LIMIT + 1)]
        for post in posts[:DAILY_LIKE_LIMIT]:
            self.assertEqual(self.client.post(f"/api/posts/{post.id}/like/").status_code, 200)
        answer = self.client.post(f"/api/posts/{posts[-1].id}/like/")
        self.assertEqual(answer.status_code, 429)
        self.assertIn("midnight UTC", answer.data["detail"])
        self.assertFalse(Like.objects.filter(post=posts[-1]).exists())
        self.assertEqual(self.client.get("/api/posts/likes-left/").data["likes_left_today"], 0)

    def test_unliking_does_not_free_a_like(self):
        posts = [self.make_post(self.other) for _ in range(DAILY_LIKE_LIMIT + 1)]
        for post in posts[:DAILY_LIKE_LIMIT]:
            self.client.post(f"/api/posts/{post.id}/like/")
        self.client.delete(f"/api/posts/{posts[0].id}/like/")
        self.assertEqual(self.client.post(f"/api/posts/{posts[-1].id}/like/").status_code, 429)

    def test_new_likes_on_the_next_utc_day(self):
        post = self.make_post(self.other)
        DailyLikes.objects.create(user=self.me, day=timezone.now().date(), used=DAILY_LIKE_LIMIT)
        self.assertEqual(self.client.post(f"/api/posts/{post.id}/like/").status_code, 429)
        tomorrow = timezone.now() + timedelta(days=1)
        with patch("posts.engagement.timezone.now", return_value=tomorrow):
            self.assertEqual(self.client.post(f"/api/posts/{post.id}/like/").status_code, 200)

    def test_others_likes_count_but_are_not_mine(self):
        post = self.make_post(self.other)
        Like.objects.create(user=self.other, post=post)
        result = self.client.get("/api/posts/").data["results"][0]
        self.assertEqual(result["like_count"], 1)
        self.assertFalse(result["liked_by_me"])

    def test_missing_post(self):
        self.assertEqual(self.client.post("/api/posts/9999/like/").status_code, 404)

    def test_needs_sign_in(self):
        post = self.make_post(self.other)
        self.client.credentials()
        self.assertEqual(self.client.post(f"/api/posts/{post.id}/like/").status_code, 401)


class ViewTests(EngagementTestCase):
    def test_each_account_counts_once(self):
        post = self.make_post(self.other)
        self.assertEqual(self.client.post(f"/api/posts/{post.id}/view/").data, {"view_count": 1})
        self.assertEqual(self.client.post(f"/api/posts/{post.id}/view/").data, {"view_count": 1})
        self.sign_in(self.make_user("third@example.com"))
        self.assertEqual(self.client.post(f"/api/posts/{post.id}/view/").data, {"view_count": 2})
        self.assertEqual(self.client.get("/api/posts/").data["results"][0]["view_count"], 2)

    def test_own_views_do_not_count(self):
        post = self.make_post(self.me)
        self.assertEqual(self.client.post(f"/api/posts/{post.id}/view/").data, {"view_count": 0})
        self.assertFalse(PostView.objects.exists())

    def test_views_do_not_use_likes(self):
        post = self.make_post(self.other)
        self.client.post(f"/api/posts/{post.id}/view/")
        self.assertEqual(self.client.get("/api/posts/likes-left/").data["likes_left_today"], DAILY_LIKE_LIMIT)

    def test_count_follows_a_deleted_account(self):
        post = self.make_post(self.me)
        PostView.objects.create(user=self.other, post=post)
        self.other.delete()
        post.refresh_from_db()
        self.assertEqual(post.view_count, 0)

    def test_missing_post_and_sign_in(self):
        self.assertEqual(self.client.post("/api/posts/9999/view/").status_code, 404)
        post = self.make_post(self.other)
        self.client.credentials()
        self.assertEqual(self.client.post(f"/api/posts/{post.id}/view/").status_code, 401)


class LikeHistoryTests(EngagementTestCase):
    def test_newest_like_first(self):
        first = self.make_post(self.other, "first")
        second = self.make_post(self.other, "second")
        self.client.post(f"/api/posts/{first.id}/like/")
        self.client.post(f"/api/posts/{second.id}/like/")
        result = self.client.get("/api/posts/liked/").data
        self.assertEqual([item["post"]["caption"] for item in result["results"]], ["second", "first"])
        self.assertTrue(result["results"][0]["post"]["liked_by_me"])
        self.assertIn("liked_at", result["results"][0])
        self.assertIsNone(result["next_cursor"])

    def test_unliked_and_other_peoples_likes_are_left_out(self):
        mine = self.make_post(self.other)
        theirs = self.make_post(self.me)
        self.client.post(f"/api/posts/{mine.id}/like/")
        self.client.delete(f"/api/posts/{mine.id}/like/")
        Like.objects.create(user=self.other, post=theirs)
        self.assertEqual(self.client.get("/api/posts/liked/").data["results"], [])

    def test_query_count_does_not_grow_with_the_page(self):
        for _ in range(5):
            Like.objects.create(user=self.me, post=self.make_post(self.other))
        # token, the likes, their posts with authors, the posts' tagged people
        with self.assertNumQueries(4):
            self.assertEqual(len(self.client.get("/api/posts/liked/").data["results"]), 5)

    def test_likes_left_says_when_they_come_back(self):
        answer = self.client.get("/api/posts/likes-left/").data
        self.assertEqual(answer["daily_limit"], DAILY_LIKE_LIMIT)
        self.assertTrue(answer["resets_at"].endswith("T00:00:00Z"))


class CommentTests(EngagementTestCase):
    def test_add_and_list(self):
        post = self.make_post(self.other)
        answer = self.client.post(f"/api/posts/{post.id}/comments/", {"text": "  Nice one  "}, format="json")
        self.assertEqual(answer.status_code, 201)
        self.assertEqual(answer.data["comment"]["text"], "Nice one")
        self.assertEqual(answer.data["comment"]["author"]["name"], "Me User")
        self.assertTrue(answer.data["comment"]["can_delete"])
        self.assertEqual(answer.data["comment_count"], 1)

        self.client.post(f"/api/posts/{post.id}/comments/", {"text": "Second"}, format="json")
        listed = self.client.get(f"/api/posts/{post.id}/comments/").data
        self.assertEqual([item["text"] for item in listed["results"]], ["Nice one", "Second"])
        self.assertIsNone(listed["next_cursor"])
        self.assertEqual(self.client.get("/api/posts/").data["results"][0]["comment_count"], 2)

    def test_comments_do_not_use_likes(self):
        post = self.make_post(self.other)
        self.client.post(f"/api/posts/{post.id}/comments/", {"text": "Hi"}, format="json")
        self.assertEqual(self.client.get("/api/posts/likes-left/").data["likes_left_today"], DAILY_LIKE_LIMIT)

    def test_empty_and_long_comments_refused(self):
        post = self.make_post(self.other)
        self.assertEqual(self.client.post(f"/api/posts/{post.id}/comments/", {"text": "   "}, format="json").status_code, 400)
        long = "x" * 501
        self.assertEqual(self.client.post(f"/api/posts/{post.id}/comments/", {"text": long}, format="json").status_code, 400)
        self.assertEqual(Comment.objects.count(), 0)

    def test_pages_of_twenty(self):
        post = self.make_post(self.other)
        Comment.objects.bulk_create([Comment(post=post, author=self.other, text=f"c{n}") for n in range(25)])
        first = self.client.get(f"/api/posts/{post.id}/comments/").data
        self.assertEqual(len(first["results"]), 20)
        second = self.client.get(f"/api/posts/{post.id}/comments/", {"cursor": first["next_cursor"]}).data
        self.assertEqual(len(second["results"]), 5)

    def test_delete_own_comment(self):
        post = self.make_post(self.other)
        comment_id = self.client.post(f"/api/posts/{post.id}/comments/", {"text": "Hi"}, format="json").data["comment"]["id"]
        answer = self.client.delete(f"/api/posts/{post.id}/comments/{comment_id}/")
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(answer.data["comment_count"], 0)
        self.assertFalse(Comment.objects.exists())

    def test_post_author_can_delete_any_comment_on_it(self):
        post = self.make_post(self.me)
        comment = Comment.objects.create(post=post, author=self.other, text="Hi")
        self.assertTrue(self.client.get(f"/api/posts/{post.id}/comments/").data["results"][0]["can_delete"])
        self.assertEqual(self.client.delete(f"/api/posts/{post.id}/comments/{comment.id}/").status_code, 200)

    def test_cannot_delete_someone_elses_comment_on_someone_elses_post(self):
        third = self.make_user("third@example.com")
        post = self.make_post(self.other)
        comment = Comment.objects.create(post=post, author=third, text="Hi")
        self.assertFalse(self.client.get(f"/api/posts/{post.id}/comments/").data["results"][0]["can_delete"])
        self.assertEqual(self.client.delete(f"/api/posts/{post.id}/comments/{comment.id}/").status_code, 403)
        self.assertTrue(Comment.objects.filter(pk=comment.pk).exists())

    def test_counts_follow_a_deleted_account(self):
        post = self.make_post(self.me)
        Like.objects.create(user=self.other, post=post)
        Comment.objects.create(post=post, author=self.other, text="Hi")
        post.refresh_from_db()
        self.assertEqual((post.like_count, post.comment_count), (1, 1))
        self.other.delete()
        post.refresh_from_db()
        self.assertEqual((post.like_count, post.comment_count), (0, 0))
