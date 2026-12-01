import os
from datetime import timedelta

from django.core.management import call_command
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone

from authentication.models import Follow, User

from .models import Story, StoryView
from .tests import PostTestCase, image_file, make_user, sign_in, video_file

TRAY = reverse("story-tray")


def share(client, media=None, **extra):
    return client.post(TRAY, {"media": media or image_file(), **extra}, format="multipart")


class ShareStoryTests(PostTestCase):
    def test_needs_a_token(self):
        self.client.credentials()
        self.assertEqual(self.client.get(TRAY).status_code, 401)
        self.assertEqual(self.client.post(TRAY, {}, format="multipart").status_code, 401)

    def test_photo_story_lasts_24_hours(self):
        response = share(self.client)

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["media_type"], "image")
        self.assertTrue(response.data["media"].startswith("/media/stories/"), response.data["media"])
        self.assertTrue(response.data["is_mine"])
        story = Story.objects.get()
        self.assertAlmostEqual((story.expires_at - story.created_at).total_seconds(), 24 * 3600, delta=5)

    @override_settings(STORY_LIFETIME_HOURS=2)
    def test_how_long_a_story_lasts_is_a_setting(self):
        share(self.client)

        story = Story.objects.get()
        self.assertAlmostEqual((story.expires_at - story.created_at).total_seconds(), 2 * 3600, delta=5)

    def test_video_story(self):
        response = share(self.client, video_file())

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["media_type"], "video")

    def test_a_story_longer_than_30_seconds_is_refused(self):
        response = share(self.client, trim_start=0, trim_end=45)

        self.assertEqual(response.status_code, 400)
        self.assertIn("trim_end", response.data)
        self.assertEqual(Story.objects.count(), 0)

    def test_something_that_is_not_a_photo_or_video_is_refused(self):
        from django.core.files.uploadedfile import SimpleUploadedFile

        response = share(self.client, SimpleUploadedFile("notes.txt", b"hello", content_type="text/plain"))

        self.assertEqual(response.status_code, 400)
        self.assertIn("media", response.data)

    def test_media_is_required(self):
        self.assertEqual(self.client.post(TRAY, {}, format="multipart").status_code, 400)


class TrayTests(PostTestCase):
    def setUp(self):
        super().setUp()
        self.ben = make_user("ben@example.com")
        self.cara = make_user("cara@example.com")
        Follow.objects.create(follower=self.user, following=self.ben)

    def story(self, author, **fields):
        story = Story(author=author, media_type="image", **fields)
        story.media.name = f"stories/{author.id}/x.jpg"
        story.save()
        return story

    def as_user(self, user):
        sign_in(self.client, user)

    def test_shows_your_stories_and_those_you_follow_but_not_strangers(self):
        mine = self.story(self.user)
        bens = self.story(self.ben)
        self.story(self.cara)

        groups = self.client.get(TRAY).data

        self.assertEqual([g["author"]["id"] for g in groups], [self.user.id, self.ben.id])
        self.assertEqual([s["id"] for s in groups[0]["stories"]], [mine.id])
        self.assertEqual([s["id"] for s in groups[1]["stories"]], [bens.id])

    def test_expired_stories_are_hidden(self):
        self.story(self.ben, expires_at=timezone.now() - timedelta(minutes=1))

        self.assertEqual(self.client.get(TRAY).data, [])

    def test_stories_of_one_account_are_oldest_first(self):
        first = self.story(self.ben)
        second = self.story(self.ben)

        stories = self.client.get(TRAY).data[0]["stories"]

        self.assertEqual([s["id"] for s in stories], [first.id, second.id])

    def test_a_private_account_you_do_not_follow_is_hidden(self):
        self.ben.is_private = True
        self.ben.save()
        Follow.objects.filter(follower=self.user).update(status=Follow.Status.PENDING)
        self.story(self.ben)

        self.assertEqual(self.client.get(TRAY).data, [])

    def test_unwatched_accounts_come_before_watched_ones_and_yours_comes_first(self):
        carol = make_user("carol@example.com")
        Follow.objects.create(follower=self.user, following=carol)
        old = self.story(self.ben)
        self.story(carol)
        StoryView.objects.create(user=self.user, story=old)
        self.story(self.user)

        groups = self.client.get(TRAY).data

        self.assertEqual([g["author"]["id"] for g in groups], [self.user.id, carol.id, self.ben.id])
        self.assertEqual([g["has_unseen"] for g in groups], [True, True, False])

    def test_only_the_author_sees_the_view_count(self):
        story = self.story(self.ben)
        StoryView.objects.create(user=self.cara, story=story)
        mine = self.story(self.user)
        StoryView.objects.create(user=self.ben, story=mine)
        StoryView.objects.create(user=self.cara, story=mine)

        groups = {g["author"]["id"]: g for g in self.client.get(TRAY).data}

        self.assertEqual(groups[self.user.id]["stories"][0]["view_count"], 2)
        self.assertIsNone(groups[self.ben.id]["stories"][0]["view_count"])


class WatchAndRemoveTests(PostTestCase):
    def setUp(self):
        super().setUp()
        self.ben = make_user("ben@example.com")
        Follow.objects.create(follower=self.user, following=self.ben)
        self.story = Story(author=self.ben, media_type="image")
        self.story.media.name = "stories/x/x.jpg"
        self.story.save()

    def test_watching_counts_once_per_account(self):
        url = reverse("story-view", args=[self.story.id])

        self.assertEqual(self.client.post(url).status_code, 204)
        self.assertEqual(self.client.post(url).status_code, 204)

        self.assertEqual(self.story.views.count(), 1)
        self.assertTrue(self.client.get(TRAY).data[0]["stories"][0]["seen_by_me"])

    def test_the_author_watching_their_own_story_does_not_count(self):
        sign_in(self.client, self.ben)

        self.client.post(reverse("story-view", args=[self.story.id]))

        self.assertEqual(self.story.views.count(), 0)

    def test_an_expired_story_cannot_be_watched(self):
        Story.objects.filter(pk=self.story.pk).update(expires_at=timezone.now() - timedelta(seconds=1))

        self.assertEqual(self.client.post(reverse("story-view", args=[self.story.id])).status_code, 404)

    def test_only_the_author_can_remove_a_story(self):
        url = reverse("story-detail", args=[self.story.id])

        self.assertEqual(self.client.delete(url).status_code, 403)
        self.assertTrue(Story.objects.filter(pk=self.story.pk).exists())

        sign_in(self.client, self.ben)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertFalse(Story.objects.filter(pk=self.story.pk).exists())

    def test_removing_a_story_removes_its_file(self):
        sign_in(self.client, self.user)
        response = share(self.client)
        story = Story.objects.get(pk=response.data["id"])
        path = story.media.path
        self.assertTrue(os.path.exists(path))

        self.client.delete(reverse("story-detail", args=[story.id]))

        self.assertFalse(os.path.exists(path))


class CleanUpTests(PostTestCase):
    def test_the_command_deletes_expired_stories_with_their_files(self):
        sign_in(self.client, self.user)
        old = Story.objects.get(pk=share(self.client).data["id"])
        fresh = Story.objects.get(pk=share(self.client).data["id"])
        old_path, fresh_path = old.media.path, fresh.media.path
        Story.objects.filter(pk=old.pk).update(expires_at=timezone.now() - timedelta(minutes=1))

        call_command("delete_expired_stories", stdout=open(os.devnull, "w"))

        self.assertEqual(list(Story.objects.values_list("pk", flat=True)), [fresh.pk])
        self.assertFalse(os.path.exists(old_path))
        self.assertTrue(os.path.exists(fresh_path))

    def test_deleting_an_account_removes_its_stories(self):
        sign_in(self.client, self.user)
        share(self.client)

        User.objects.get(pk=self.user.pk).delete()

        self.assertEqual(Story.objects.count(), 0)
