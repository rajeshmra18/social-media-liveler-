import tempfile

from django.test import override_settings
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from posts.models import Comment, Like, Post

from .models import Follow, User


def person(email, first, last="User", **fields):
    return User.objects.create_user(email=email, password="Str0ng-Passw0rd!", first_name=first, last_name=last, **fields)


@override_settings(MEDIA_ROOT=tempfile.mkdtemp())
class FollowTestCase(APITestCase):
    def setUp(self):
        self.me = person("me@example.com", "Me")
        self.ben = person("ben@example.com", "Ben")
        self.priya = person("priya@example.com", "Priya", is_private=True)
        self.sign_in(self.me)

    def sign_in(self, user):
        token, _ = Token.objects.get_or_create(user=user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")

    def follow(self, user):
        return self.client.post(f"/api/profile/{user.id}/follow/")

    def unfollow(self, user):
        return self.client.delete(f"/api/profile/{user.id}/follow/")

    def profile(self, user):
        return self.client.get(f"/api/profile/{user.id}/").data


class FollowPublicTests(FollowTestCase):
    def test_follow_a_public_account_at_once(self):
        answer = self.follow(self.ben)

        self.assertEqual(answer.status_code, 200)
        self.assertEqual(answer.data["follow_status"], "following")
        self.assertEqual(answer.data["counts"]["followers"], 1)
        self.assertEqual(self.client.get("/api/profile/me/").data["counts"]["following"], 1)

    def test_following_twice_counts_once(self):
        self.follow(self.ben)
        self.follow(self.ben)

        self.assertEqual(Follow.objects.count(), 1)

    def test_unfollow(self):
        self.follow(self.ben)
        answer = self.unfollow(self.ben)

        self.assertEqual(answer.data["follow_status"], "none")
        self.assertEqual(answer.data["counts"]["followers"], 0)

    def test_cannot_follow_yourself(self):
        self.assertEqual(self.follow(self.me).status_code, 400)

    def test_follows_you(self):
        self.sign_in(self.ben)
        self.follow(self.me)
        self.sign_in(self.me)

        self.assertTrue(self.profile(self.ben)["follows_you"])

    def test_missing_or_closed_account(self):
        self.assertEqual(self.client.post("/api/profile/9999/follow/").status_code, 404)
        User.objects.filter(pk=self.ben.pk).update(is_active=False)
        self.assertEqual(self.follow(self.ben).status_code, 404)

    def test_lists_of_followers_and_following(self):
        self.follow(self.ben)
        self.sign_in(self.priya)
        self.follow(self.ben)
        self.sign_in(self.me)

        followers = self.client.get(f"/api/profile/{self.ben.id}/followers/").data
        self.assertEqual([row["name"] for row in followers["results"]], ["Priya User", "Me User"])
        self.assertIsNone(followers["next_cursor"])
        rows = {row["name"]: row for row in followers["results"]}
        self.assertTrue(rows["Me User"]["is_me"])
        self.assertEqual(rows["Priya User"]["follow_status"], "none")
        self.assertNotIn("email", rows["Priya User"])

        following = self.client.get(f"/api/profile/{self.me.id}/following/").data
        self.assertEqual([row["name"] for row in following["results"]], ["Ben User"])
        self.assertEqual(following["results"][0]["follow_status"], "following")

    def test_needs_sign_in(self):
        self.client.credentials()
        self.assertEqual(self.follow(self.ben).status_code, 401)


class FollowPrivateTests(FollowTestCase):
    def test_following_a_private_account_sends_a_request(self):
        answer = self.follow(self.priya)

        self.assertEqual(answer.data["follow_status"], "requested")
        self.assertEqual(answer.data["counts"]["followers"], 0)
        self.assertFalse(answer.data["can_see_posts"])

    def test_take_back_a_request(self):
        self.follow(self.priya)
        self.assertEqual(self.unfollow(self.priya).data["follow_status"], "none")
        self.assertFalse(Follow.objects.exists())

    def test_requests_inbox_accept_and_decline(self):
        self.follow(self.priya)
        self.sign_in(self.ben)
        self.follow(self.priya)
        self.sign_in(self.priya)

        inbox = self.client.get("/api/profile/requests/").data["results"]
        self.assertEqual([row["user"]["name"] for row in inbox], ["Ben User", "Me User"])
        self.assertEqual(self.client.get("/api/profile/me/").data["counts"]["requests"], 2)

        by_name = {row["user"]["name"]: row["id"] for row in inbox}
        accepted = self.client.post(f"/api/profile/requests/{by_name['Me User']}/accept/")
        self.assertEqual(accepted.data, {"requests": 1})
        declined = self.client.delete(f"/api/profile/requests/{by_name['Ben User']}/")
        self.assertEqual(declined.data, {"requests": 0})

        self.sign_in(self.me)
        self.assertEqual(self.profile(self.priya)["follow_status"], "following")
        self.sign_in(self.ben)
        self.assertEqual(self.profile(self.priya)["follow_status"], "none")

    def test_only_the_private_account_can_answer_its_requests(self):
        self.follow(self.priya)
        request_id = Follow.objects.get().id

        self.assertEqual(self.client.post(f"/api/profile/requests/{request_id}/accept/").status_code, 404)
        self.sign_in(self.ben)
        self.assertEqual(self.client.delete(f"/api/profile/requests/{request_id}/").status_code, 404)

    def test_going_public_lets_everyone_who_asked_in(self):
        self.follow(self.priya)
        self.sign_in(self.priya)

        answer = self.client.patch("/api/profile/me/", {"is_private": False}, format="json")

        self.assertEqual(answer.status_code, 200, answer.data)
        self.assertEqual((answer.data["id"], answer.data["is_private"]), (self.priya.id, False))
        self.assertEqual(Follow.objects.get().status, Follow.Status.ACCEPTED)

    def test_switching_private_on_and_off(self):
        answer = self.client.patch("/api/profile/me/", {"is_private": True}, format="json")
        self.assertTrue(answer.data["is_private"])
        self.assertTrue(User.objects.get(pk=self.me.pk).is_private)

    def test_private_lists_are_hidden_from_strangers(self):
        self.assertEqual(self.client.get(f"/api/profile/{self.priya.id}/followers/").status_code, 403)
        Follow.objects.create(follower=self.me, following=self.priya)
        self.assertEqual(self.client.get(f"/api/profile/{self.priya.id}/followers/").status_code, 200)


class PrivatePostsTests(FollowTestCase):
    def setUp(self):
        super().setUp()
        self.secret = Post.objects.create(author=self.priya, media="posts/x.jpg", media_type="image", caption="secret")
        self.open = Post.objects.create(author=self.ben, media="posts/y.jpg", media_type="image", caption="open")

    def captions(self, url, **params):
        return [post["caption"] for post in self.client.get(url, params).data["results"]]

    def test_strangers_do_not_see_private_posts_anywhere(self):
        self.assertEqual(self.captions("/api/posts/"), ["open"])
        self.assertEqual(self.captions("/api/posts/discover/"), ["open"])
        self.assertEqual(self.captions("/api/posts/", author=self.priya.id), [])
        self.assertEqual(self.client.get("/api/search/", {"q": "secret"}).data["posts"], [])

    def test_strangers_cannot_like_comment_or_view_a_private_post(self):
        self.assertEqual(self.client.post(f"/api/posts/{self.secret.id}/like/").status_code, 404)
        self.assertEqual(self.client.post(f"/api/posts/{self.secret.id}/view/").status_code, 404)
        self.assertEqual(
            self.client.post(f"/api/posts/{self.secret.id}/comments/", {"text": "hi"}, format="json").status_code, 404
        )
        self.assertEqual(self.client.get(f"/api/posts/{self.secret.id}/comments/").status_code, 404)
        self.assertFalse(Like.objects.exists() or Comment.objects.exists())

    def test_followers_and_the_owner_see_private_posts(self):
        Follow.objects.create(follower=self.me, following=self.priya)
        self.assertEqual(sorted(self.captions("/api/posts/")), ["open", "secret"])
        self.assertTrue(self.profile(self.priya)["can_see_posts"])

        self.sign_in(self.priya)
        self.assertEqual(self.captions("/api/posts/", author="me"), ["secret"])

    def test_a_request_alone_does_not_show_the_posts(self):
        self.follow(self.priya)
        self.assertEqual(self.captions("/api/posts/"), ["open"])

    def test_likes_on_posts_that_went_private_leave_the_history(self):
        Follow.objects.create(follower=self.me, following=self.priya)
        self.client.post(f"/api/posts/{self.secret.id}/like/")
        Follow.objects.all().delete()

        self.assertEqual(self.client.get("/api/posts/liked/").data["results"], [])
