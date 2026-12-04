from datetime import timedelta
from types import SimpleNamespace

from django.urls import reverse
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.exceptions import ValidationError
from rest_framework.test import APITestCase

from authentication.models import Follow, User

from posts.models import Comment, Post, Story
from posts.serializers import PostCreateSerializer

from .models import TYPING_SECONDS, Block, Conversation, Message


def person(email, first="Asha", **fields):
    return User.objects.create_user(email=email, password="Str0ng-Passw0rd!", first_name=first, last_name="Nair", **fields)


class ChatTestCase(APITestCase):
    def setUp(self):
        self.asha = person("asha@example.com", "Asha")
        self.ben = person("ben@example.com", "Ben")
        self.cara = person("cara@example.com", "Cara")
        self.sign_in(self.asha)

    def sign_in(self, user):
        token, _ = Token.objects.get_or_create(user=user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")

    def start(self, other):
        return self.client.post(reverse("chat-start"), {"user_id": other.pk}, format="json")

    def send(self, conversation_id, text="Hello"):
        return self.client.post(reverse("chat-messages", args=[conversation_id]), {"text": text}, format="json")

    def messages(self, conversation_id, **params):
        return self.client.get(reverse("chat-messages", args=[conversation_id]), params)

    def chat_with(self, other):
        return self.start(other).data["id"]


class StartTests(ChatTestCase):
    def test_needs_a_token(self):
        self.client.credentials()
        self.assertEqual(self.client.get(reverse("chat-list")).status_code, 401)
        self.assertEqual(self.start(self.ben).status_code, 401)

    def test_one_conversation_for_a_pair_whoever_starts_it(self):
        first = self.start(self.ben).data["id"]
        self.sign_in(self.ben)

        self.assertEqual(self.start(self.asha).data["id"], first)
        self.assertEqual(Conversation.objects.count(), 1)

    def test_a_conversation_without_messages_stays_out_of_the_list(self):
        self.start(self.ben)

        self.assertEqual(self.client.get(reverse("chat-list")).data["results"], [])

    def test_you_cannot_message_yourself_or_nobody(self):
        self.assertEqual(self.start(self.asha).status_code, 400)
        self.assertEqual(self.client.post(reverse("chat-start"), {}, format="json").status_code, 400)
        self.assertEqual(self.client.post(reverse("chat-start"), {"user_id": 99999}, format="json").status_code, 404)

    def test_a_suspended_account_cannot_be_started_with(self):
        User.objects.filter(pk=self.ben.pk).update(is_active=False)

        self.assertEqual(self.start(self.ben).status_code, 404)


class PrivateAccountTests(ChatTestCase):
    def setUp(self):
        super().setUp()
        self.priv = person("priv@example.com", "Priya", is_private=True)

    def test_a_stranger_cannot_message_a_private_account(self):
        answer = self.start(self.priv)

        self.assertEqual(answer.status_code, 403)
        self.assertIn("private", answer.data["detail"])

    def test_a_follow_request_is_not_enough(self):
        Follow.objects.create(follower=self.asha, following=self.priv, status=Follow.Status.PENDING)

        self.assertEqual(self.start(self.priv).status_code, 403)

    def test_a_follower_can(self):
        Follow.objects.create(follower=self.asha, following=self.priv, status=Follow.Status.ACCEPTED)

        self.assertEqual(self.send(self.chat_with(self.priv)).status_code, 201)

    def test_anyone_can_answer_a_private_account_that_wrote_to_them(self):
        self.sign_in(self.priv)
        chat = self.chat_with(self.asha)
        self.send(chat)

        self.sign_in(self.asha)
        self.assertEqual(self.send(chat).status_code, 201)

    def test_going_private_stops_new_messages_from_strangers(self):
        chat = self.chat_with(self.ben)
        self.send(chat)
        User.objects.filter(pk=self.ben.pk).update(is_private=True)

        answer = self.send(chat)

        self.assertEqual(answer.status_code, 403)
        self.assertFalse(self.messages(chat).data["conversation"]["can_send"])


class MessageTests(ChatTestCase):
    def test_send_and_read_on_both_sides(self):
        chat = self.chat_with(self.ben)

        sent = self.send(chat, "  Hi Ben  ")
        self.assertEqual(sent.status_code, 201)
        self.assertEqual(sent.data["text"], "Hi Ben")
        self.assertTrue(sent.data["from_me"])

        self.sign_in(self.ben)
        received = self.messages(chat).data["results"]
        self.assertEqual([m["text"] for m in received], ["Hi Ben"])
        self.assertFalse(received[0]["from_me"])

    def test_blank_and_too_long_messages_are_refused(self):
        chat = self.chat_with(self.ben)

        self.assertEqual(self.send(chat, "   ").status_code, 400)
        self.assertEqual(self.send(chat, "x" * 2001).status_code, 400)
        self.assertEqual(Message.objects.count(), 0)

    def test_outsiders_cannot_reach_a_conversation(self):
        chat = self.chat_with(self.ben)
        self.send(chat, "Secret")

        self.sign_in(self.cara)
        self.assertEqual(self.messages(chat).status_code, 404)
        self.assertEqual(self.send(chat).status_code, 404)
        self.assertEqual(self.client.post(reverse("chat-read", args=[chat])).status_code, 404)

    def test_staff_cannot_read_other_peoples_messages(self):
        chat = self.chat_with(self.ben)
        boss = person("boss@example.com", "Bo", is_staff=True, is_superuser=True)

        self.sign_in(boss)

        self.assertEqual(self.messages(chat).status_code, 404)

    def test_a_suspended_account_cannot_be_written_to(self):
        chat = self.chat_with(self.ben)
        User.objects.filter(pk=self.ben.pk).update(is_active=False)

        self.assertEqual(self.send(chat).status_code, 403)

    def test_paging_through_older_and_newer_messages(self):
        chat = self.chat_with(self.ben)
        for number in range(35):
            self.send(chat, f"m{number}")

        latest = self.messages(chat).data
        self.assertEqual(len(latest["results"]), 30)
        self.assertTrue(latest["has_more"])
        self.assertEqual(latest["results"][-1]["text"], "m34")

        older = self.messages(chat, before=latest["results"][0]["id"]).data
        self.assertEqual([m["text"] for m in older["results"]], [f"m{n}" for n in range(5)])
        self.assertFalse(older["has_more"])

        last_id = latest["results"][-1]["id"]
        self.assertEqual(self.messages(chat, after=last_id).data["results"], [])
        self.send(chat, "new")
        self.assertEqual([m["text"] for m in self.messages(chat, after=last_id).data["results"]], ["new"])


class ListTests(ChatTestCase):
    def rows(self):
        return self.client.get(reverse("chat-list")).data["results"]

    def test_latest_first_with_last_text_and_unread_count(self):
        with_ben = self.chat_with(self.ben)
        with_cara = self.chat_with(self.cara)
        self.send(with_ben, "To Ben")
        self.send(with_cara, "To Cara")
        self.sign_in(self.ben)
        self.send(with_ben, "Reply one")
        self.send(with_ben, "Reply two")

        self.sign_in(self.asha)
        rows = self.rows()

        self.assertEqual([row["id"] for row in rows], [with_ben, with_cara])
        self.assertEqual(rows[0]["other"]["name"], "Ben Nair")
        self.assertEqual(rows[0]["last_text"], "Reply two")
        self.assertFalse(rows[0]["last_from_me"])
        self.assertEqual(rows[0]["unread"], 2)
        self.assertTrue(rows[1]["last_from_me"])
        self.assertEqual(rows[1]["unread"], 0)

    def test_opening_a_chat_marks_it_read_for_me_only(self):
        chat = self.chat_with(self.ben)
        self.send(chat, "Hi")
        self.sign_in(self.ben)
        self.send(chat, "Hi back")

        self.sign_in(self.asha)
        self.assertEqual(self.client.post(reverse("chat-read", args=[chat])).status_code, 204)

        self.assertEqual(self.rows()[0]["unread"], 0)
        self.sign_in(self.ben)
        self.assertEqual(self.rows()[0]["unread"], 1)

    def test_deleting_an_account_removes_its_chats(self):
        self.send(self.chat_with(self.ben))

        self.ben.delete()

        self.assertEqual(Conversation.objects.count(), 0)
        self.assertEqual(Message.objects.count(), 0)


class TypingTests(ChatTestCase):
    def setUp(self):
        super().setUp()
        self.chat = self.chat_with(self.ben)

    def typing(self, **body):
        return self.client.post(reverse("chat-typing", args=[self.chat]), body, format="json")

    def ben_sees_typing(self):
        self.sign_in(self.ben)
        seen = self.messages(self.chat).data["conversation"]["other_typing"]
        self.sign_in(self.asha)
        return seen

    def test_the_other_person_sees_it_but_you_do_not(self):
        self.assertEqual(self.typing().status_code, 204)

        self.assertTrue(self.ben_sees_typing())
        self.assertFalse(self.messages(self.chat).data["conversation"]["other_typing"])

    def test_it_stops_when_you_say_so(self):
        self.typing()
        self.assertEqual(self.typing(typing=False).status_code, 204)

        self.assertFalse(self.ben_sees_typing())

    def test_it_stops_when_the_message_is_sent(self):
        self.typing()
        self.send(self.chat)

        self.assertFalse(self.ben_sees_typing())

    def test_it_runs_out_when_the_app_goes_quiet(self):
        self.typing()
        old = timezone.now() - timedelta(seconds=TYPING_SECONDS + 1)
        Conversation.objects.filter(pk=self.chat).update(low_typing_at=old, high_typing_at=old)

        self.assertFalse(self.ben_sees_typing())

    def test_only_the_two_people_can_say_it(self):
        self.sign_in(self.cara)

        self.assertEqual(self.typing().status_code, 404)

    def test_you_cannot_type_to_someone_you_cannot_message(self):
        User.objects.filter(pk=self.ben.pk).update(is_private=True)

        self.assertEqual(self.typing().status_code, 403)
        self.assertFalse(self.ben_sees_typing())


class ChatOptionsTestCase(ChatTestCase):
    def setUp(self):
        super().setUp()
        self.chat = self.chat_with(self.ben)
        self.send(self.chat, "First")

    def change(self, conversation_id=None, **body):
        return self.client.patch(reverse("chat-detail", args=[conversation_id or self.chat]), body, format="json")

    def delete_chat(self):
        return self.client.delete(reverse("chat-detail", args=[self.chat]))

    def block(self):
        return self.client.post(reverse("chat-block", args=[self.chat]))

    def unblock(self):
        return self.client.delete(reverse("chat-block", args=[self.chat]))

    def my_chats(self):
        return self.client.get(reverse("chat-list")).data["results"]

    def as_ben(self):
        self.sign_in(self.ben)


class PinTests(ChatOptionsTestCase):
    def test_a_pinned_chat_stays_on_top_even_when_others_are_newer(self):
        other = self.chat_with(self.cara)
        self.send(other, "Newer")
        self.assertEqual(self.my_chats()[0]["id"], other)

        self.assertTrue(self.change(pinned=True).data["pinned"])

        chats = self.my_chats()
        self.assertEqual([chat["id"] for chat in chats], [self.chat, other])
        self.assertTrue(chats[0]["pinned"])
        self.assertFalse(chats[1]["pinned"])

    def test_unpinning_puts_it_back_in_order(self):
        other = self.chat_with(self.cara)
        self.send(other, "Newer")
        self.change(pinned=True)
        self.change(pinned=False)

        self.assertEqual(self.my_chats()[0]["id"], other)

    def test_a_pin_is_yours_alone(self):
        self.change(pinned=True)
        self.as_ben()

        self.assertFalse(self.my_chats()[0]["pinned"])


class MuteTests(ChatOptionsTestCase):
    def test_muting_shows_in_your_list_only(self):
        self.assertTrue(self.change(muted=True).data["muted"])
        self.assertTrue(self.my_chats()[0]["muted"])

        self.as_ben()
        self.assertFalse(self.my_chats()[0]["muted"])

    def test_unmuting(self):
        self.change(muted=True)
        self.change(muted=False)

        self.assertFalse(self.my_chats()[0]["muted"])

    def test_changing_one_leaves_the_other(self):
        self.change(muted=True)
        self.change(pinned=True)

        chat = self.my_chats()[0]
        self.assertTrue(chat["muted"])
        self.assertTrue(chat["pinned"])

    def test_only_true_or_false_is_taken(self):
        self.assertEqual(self.change(muted="yes").status_code, 400)
        self.assertEqual(self.change(pinned=1).status_code, 400)

    def test_someone_elses_chat_cannot_be_changed(self):
        self.sign_in(self.cara)

        self.assertEqual(self.change(muted=True).status_code, 404)
        self.assertEqual(self.delete_chat().status_code, 404)
        self.assertEqual(self.block().status_code, 404)


class DeleteTests(ChatOptionsTestCase):
    def test_it_leaves_your_list_and_your_messages(self):
        self.assertEqual(self.delete_chat().status_code, 204)

        self.assertEqual(self.my_chats(), [])
        self.assertEqual(self.messages(self.chat).data["results"], [])

    def test_the_other_person_keeps_their_copy(self):
        self.delete_chat()
        self.as_ben()

        self.assertEqual(len(self.my_chats()), 1)
        self.assertEqual(len(self.messages(self.chat).data["results"]), 1)

    def test_a_new_message_brings_it_back_without_the_old_ones(self):
        self.delete_chat()
        self.as_ben()
        self.send(self.chat, "Still there?")
        self.sign_in(self.asha)

        chat = self.my_chats()[0]
        self.assertEqual(chat["last_text"], "Still there?")
        self.assertEqual(chat["unread"], 1)
        self.assertEqual([m["text"] for m in self.messages(self.chat).data["results"]], ["Still there?"])

    def test_unread_messages_from_before_are_not_counted(self):
        self.as_ben()
        self.send(self.chat, "Unread one")
        self.sign_in(self.asha)
        self.delete_chat()
        self.as_ben()
        self.send(self.chat, "Unread two")
        self.sign_in(self.asha)

        self.assertEqual(self.my_chats()[0]["unread"], 1)

    def test_its_pin_and_mute_do_not_come_back(self):
        self.change(pinned=True, muted=True)
        self.delete_chat()
        self.send(self.chat, "Again")

        chat = self.my_chats()[0]
        self.assertFalse(chat["pinned"])
        self.assertFalse(chat["muted"])


class BlockTests(ChatOptionsTestCase):
    def test_neither_person_can_send_after_a_block(self):
        self.assertTrue(self.block().data["blocked_by_me"])

        self.assertEqual(self.send(self.chat).status_code, 403)
        self.as_ben()
        self.assertEqual(self.send(self.chat).status_code, 403)

    def test_the_blocked_person_is_not_told_who_blocked_them(self):
        self.block()
        self.as_ben()

        conversation = self.messages(self.chat).data["conversation"]
        self.assertFalse(conversation["can_send"])
        self.assertFalse(conversation["blocked_by_me"])
        self.assertEqual(conversation["blocked_reason"], "This account is not available.")

    def test_the_blocked_person_cannot_open_a_chat_or_type(self):
        self.block()
        self.as_ben()

        self.assertEqual(self.start(self.asha).status_code, 403)
        self.assertEqual(self.client.post(reverse("chat-typing", args=[self.chat])).status_code, 403)

    def test_you_can_still_open_someone_you_blocked_to_unblock_them(self):
        self.block()

        response = self.start(self.ben)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["blocked_by_me"])
        self.assertFalse(response.data["can_send"])

    def test_your_list_says_who_you_blocked(self):
        self.block()
        self.assertTrue(self.my_chats()[0]["blocked_by_me"])

        self.as_ben()
        self.assertFalse(self.my_chats()[0]["blocked_by_me"])

    def test_unblocking_lets_both_send_again(self):
        self.block()

        self.assertFalse(self.unblock().data["blocked_by_me"])
        self.assertEqual(self.send(self.chat).status_code, 201)
        self.as_ben()
        self.assertEqual(self.send(self.chat).status_code, 201)

    def test_blocking_twice_is_harmless(self):
        self.block()

        self.assertEqual(self.block().status_code, 200)

    def test_only_your_own_block_can_be_lifted(self):
        self.block()
        self.as_ben()
        self.unblock()

        self.assertEqual(self.send(self.chat).status_code, 403)


class BlockEverywhereTests(ChatOptionsTestCase):
    """Asha blocks Ben. Both directions are checked, because neither should see the other."""

    def post_by(self, author, caption="Sunset", **fields):
        return Post.objects.create(author=author, media="posts/x.jpg", media_type="image", caption=caption, **fields)

    def story_by(self, author):
        story = Story(author=author, media_type="image")
        story.media.name = "stories/x.jpg"
        story.save()
        return story

    def both_ways(self):
        """Runs the check once as Asha looking at Ben, once as Ben looking at Asha."""
        for me, other in ((self.asha, self.ben), (self.ben, self.asha)):
            self.sign_in(me)
            yield me, other

    def feed(self, **params):
        return [post["id"] for post in self.client.get(reverse("post-list"), params).data["results"]]

    def test_posts_are_hidden_from_feed_discover_and_search_both_ways(self):
        mine, bens = self.post_by(self.asha, "Sunset one"), self.post_by(self.ben, "Sunset two")
        self.block()

        for me, other in self.both_ways():
            theirs = bens if other == self.ben else mine
            self.assertNotIn(theirs.id, self.feed())
            self.assertEqual(self.feed(author=other.pk), [])
            discover = self.client.get(reverse("post-discover")).data["results"]
            self.assertNotIn(theirs.id, [post["id"] for post in discover])
            found = self.client.get("/api/search/", {"q": "Sunset", "type": "posts"}).data["posts"]
            self.assertNotIn(theirs.id, [post["id"] for post in found])

    def test_their_posts_cannot_be_liked_viewed_or_commented_on(self):
        mine, bens = self.post_by(self.asha), self.post_by(self.ben)
        self.block()

        for me, other in self.both_ways():
            theirs = bens if other == self.ben else mine
            self.assertEqual(self.client.post(reverse("post-like", args=[theirs.id])).status_code, 404)
            self.assertEqual(self.client.post(reverse("post-view", args=[theirs.id])).status_code, 404)
            comments = reverse("post-comments", args=[theirs.id])
            self.assertEqual(self.client.get(comments).status_code, 404)
            self.assertEqual(self.client.post(comments, {"text": "Hi"}, format="json").status_code, 404)

    def test_their_comments_are_hidden_on_someone_elses_post(self):
        post = self.post_by(self.cara)
        Comment.objects.create(post=post, author=self.asha, text="From Asha")
        Comment.objects.create(post=post, author=self.ben, text="From Ben")
        Comment.objects.create(post=post, author=self.cara, text="From Cara")
        self.block()

        url = reverse("post-comments", args=[post.id])
        self.assertEqual(
            [comment["text"] for comment in self.client.get(url).data["results"]], ["From Asha", "From Cara"]
        )
        self.sign_in(self.ben)
        self.assertEqual(
            [comment["text"] for comment in self.client.get(url).data["results"]], ["From Ben", "From Cara"]
        )
        self.sign_in(self.cara)
        self.assertEqual(len(self.client.get(url).data["results"]), 3)

    def test_their_tag_is_hidden_and_they_cannot_be_tagged(self):
        form = PostCreateSerializer(context={"request": SimpleNamespace(user=self.asha)})
        post = self.post_by(self.cara)
        post.tagged_people.set([self.ben, self.cara])
        self.block()

        tagged = self.client.get(reverse("post-list")).data["results"][0]["tagged"]
        self.assertEqual([person["id"] for person in tagged], [self.cara.pk])
        with self.assertRaises(ValidationError):
            form.validate_tagged_ids([self.ben.pk])
        self.assertEqual(form.validate_tagged_ids([self.cara.pk]), [self.cara.pk])

    def test_their_stories_are_hidden_both_ways(self):
        Follow.objects.create(follower=self.asha, following=self.ben, status=Follow.Status.ACCEPTED)
        Follow.objects.create(follower=self.ben, following=self.asha, status=Follow.Status.ACCEPTED)
        mine, bens = self.story_by(self.asha), self.story_by(self.ben)
        self.block()

        for me, other in self.both_ways():
            theirs = bens if other == self.ben else mine
            tray = self.client.get(reverse("story-tray")).data
            self.assertNotIn(other.pk, [group["author"]["id"] for group in tray])
            self.assertEqual(self.client.post(reverse("story-view", args=[theirs.id])).status_code, 404)

    def test_blocking_ends_follows_and_requests_both_ways(self):
        Follow.objects.create(follower=self.asha, following=self.ben, status=Follow.Status.ACCEPTED)
        Follow.objects.create(follower=self.ben, following=self.asha, status=Follow.Status.PENDING)
        Follow.objects.create(follower=self.ben, following=self.cara, status=Follow.Status.ACCEPTED)
        self.block()

        self.assertEqual(list(Follow.objects.values_list("follower", "following")), [(self.ben.pk, self.cara.pk)])

    def test_unblocking_does_not_bring_follows_back_but_shows_posts_again(self):
        Follow.objects.create(follower=self.asha, following=self.ben, status=Follow.Status.ACCEPTED)
        post = self.post_by(self.ben)
        self.block()
        self.unblock()

        self.assertFalse(Follow.objects.filter(follower=self.asha, following=self.ben).exists())
        self.assertIn(post.id, self.feed())

    def test_neither_can_follow_the_other(self):
        self.block()

        self.assertEqual(self.client.post(reverse("profile-follow", args=[self.ben.pk])).status_code, 403)
        self.sign_in(self.ben)
        self.assertEqual(self.client.post(reverse("profile-follow", args=[self.asha.pk])).status_code, 404)
        self.assertFalse(Follow.objects.exists())

    def test_the_blocked_person_cannot_find_or_open_the_blocker(self):
        self.block()
        self.sign_in(self.ben)

        found = self.client.get("/api/search/", {"q": "Asha", "type": "accounts"}).data["accounts"]
        self.assertEqual(found, [])
        response = self.client.get(reverse("profile-public", args=[self.asha.pk]))
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.data["detail"], "This account is not available.")

    def test_the_blocker_can_still_find_them_to_unblock(self):
        self.block()

        found = self.client.get("/api/search/", {"q": "Ben", "type": "accounts"}).data["accounts"]
        self.assertEqual([account["id"] for account in found], [self.ben.pk])
        profile = self.client.get(reverse("profile-public", args=[self.ben.pk])).data
        self.assertTrue(profile["blocked_by_me"])
        self.assertFalse(profile["can_see_posts"])

    def test_two_people_who_blocked_each_other_can_each_still_unblock(self):
        self.block()
        Block.objects.create(blocker=self.ben, blocked=self.asha)

        for me, other in self.both_ways():
            self.assertEqual(self.client.get(reverse("profile-public", args=[other.pk])).status_code, 200)
            found = self.client.get("/api/search/", {"q": other.first_name, "type": "accounts"}).data["accounts"]
            self.assertEqual([account["id"] for account in found], [other.pk])

    def test_follow_lists_are_closed_and_they_leave_other_lists(self):
        Follow.objects.create(follower=self.ben, following=self.cara, status=Follow.Status.ACCEPTED)
        Follow.objects.create(follower=self.asha, following=self.cara, status=Follow.Status.ACCEPTED)
        self.block()

        for me, other in self.both_ways():
            self.assertEqual(self.client.get(reverse("profile-followers", args=[other.pk])).status_code, 404)
            rows = self.client.get(reverse("profile-followers", args=[self.cara.pk])).data["results"]
            self.assertEqual([row["id"] for row in rows], [me.pk])

    def test_people_outside_the_block_still_see_both(self):
        self.post_by(self.ben)
        self.block()
        self.sign_in(self.cara)

        self.assertEqual(len(self.feed()), 1)
        self.assertEqual(self.client.get(reverse("profile-public", args=[self.ben.pk])).status_code, 200)
        self.assertEqual(self.client.get(reverse("profile-public", args=[self.asha.pk])).status_code, 200)


class UnreadPeopleTests(ChatTestCase):
    """The number on the Chat tab: how many people wrote something you have not read yet."""

    def people(self):
        return self.client.get(reverse("chat-unread")).data["people"]

    def write_to_asha(self, sender, text="Hi"):
        self.sign_in(sender)
        chat = self.chat_with(self.asha)
        self.send(chat, text)
        self.sign_in(self.asha)
        return chat

    def test_needs_a_token(self):
        self.client.credentials()
        self.assertEqual(self.client.get(reverse("chat-unread")).status_code, 401)

    def test_counts_people_not_messages(self):
        self.assertEqual(self.people(), 0)
        self.write_to_asha(self.ben, "One")
        self.write_to_asha(self.ben, "Two")
        self.write_to_asha(self.cara)

        self.assertEqual(self.people(), 2)

    def test_your_own_messages_do_not_count(self):
        self.send(self.chat_with(self.ben))

        self.assertEqual(self.people(), 0)

    def test_reading_a_chat_takes_that_person_off(self):
        chat = self.write_to_asha(self.ben)
        self.write_to_asha(self.cara)

        self.client.post(reverse("chat-read", args=[chat]))

        self.assertEqual(self.people(), 1)

    def test_muted_and_deleted_chats_and_blocked_people_do_not_count(self):
        muted = self.write_to_asha(self.ben)
        self.client.patch(reverse("chat-detail", args=[muted]), {"muted": True}, format="json")
        self.assertEqual(self.people(), 0)

        deleted = self.write_to_asha(self.cara)
        self.client.delete(reverse("chat-detail", args=[deleted]))
        self.assertEqual(self.people(), 0)

        dina = person("dina@example.com", "Dina")
        blocked = self.write_to_asha(dina)
        self.client.post(reverse("chat-block", args=[blocked]))
        self.assertEqual(self.people(), 0)


class SeenTests(ChatTestCase):
    """The "Seen" under your newest message once the other person has read it, as on Instagram."""

    def setUp(self):
        super().setUp()
        self.chat = self.chat_with(self.ben)

    def seen(self):
        return self.messages(self.chat).data["conversation"]["seen"]

    def last_seen(self):
        return self.client.get(reverse("chat-list")).data["results"][0]["last_seen"]

    def ben_reads(self):
        self.sign_in(self.ben)
        self.client.post(reverse("chat-read", args=[self.chat]))
        self.sign_in(self.asha)

    def test_not_seen_until_they_open_the_chat(self):
        self.send(self.chat, "Hi")

        self.assertIsNone(self.seen())
        self.assertFalse(self.last_seen())

    def test_seen_once_they_read_it(self):
        first = self.send(self.chat, "Hi").data["id"]
        self.ben_reads()

        seen = self.seen()
        self.assertEqual(seen["message_id"], first)
        self.assertIsNotNone(seen["at"])
        self.assertTrue(self.last_seen())

    def test_a_newer_message_is_not_seen_yet(self):
        first = self.send(self.chat, "Hi").data["id"]
        self.ben_reads()
        self.send(self.chat, "Are you there?")

        self.assertEqual(self.seen()["message_id"], first)
        self.assertFalse(self.last_seen())

    def test_reading_their_messages_does_not_mark_yours_seen(self):
        self.send(self.chat, "Hi")
        self.sign_in(self.ben)
        self.send(self.chat, "Hey")
        self.sign_in(self.asha)
        self.client.post(reverse("chat-read", args=[self.chat]))

        self.assertIsNone(self.seen())
        # The newest message is Ben's, so the list has no "Seen" to show
        self.assertFalse(self.last_seen())
        self.sign_in(self.ben)
        self.assertEqual(self.seen()["message_id"], self.messages(self.chat).data["results"][-1]["id"])


class PresenceTests(ChatTestCase):
    def setUp(self):
        super().setUp()
        self.chat = self.chat_with(self.ben)
        self.send(self.chat, "Hi")

    def ben_says(self, online):
        self.sign_in(self.ben)
        response = self.client.post(reverse("chat-presence"), {"online": online}, format="json")
        self.assertEqual(response.status_code, 204)
        self.sign_in(self.asha)

    def summary(self):
        return self.messages(self.chat).data["conversation"]

    def in_list(self):
        return self.client.get(reverse("chat-list")).data["results"][0]["online"]

    def test_needs_a_token(self):
        self.client.credentials()
        self.assertEqual(self.client.post(reverse("chat-presence"), {"online": True}).status_code, 401)

    def test_never_opened_is_offline_with_no_last_seen(self):
        self.assertFalse(self.summary()["other_online"])
        self.assertIsNone(self.summary()["other_last_seen"])
        self.assertFalse(self.in_list())

    def test_online_while_the_app_is_open(self):
        self.ben_says(True)

        self.assertTrue(self.summary()["other_online"])
        self.assertTrue(self.in_list())

    def test_closing_the_app_leaves_last_seen(self):
        self.ben_says(True)
        self.ben_says(False)

        summary = self.summary()
        self.assertFalse(summary["other_online"])
        self.assertIsNotNone(summary["other_last_seen"])
        self.assertFalse(self.in_list())

    def test_a_phone_gone_quiet_counts_as_offline(self):
        self.ben_says(True)
        User.objects.filter(pk=self.ben.pk).update(last_seen_at=timezone.now() - timedelta(seconds=71))

        self.assertFalse(self.summary()["other_online"])
        self.assertFalse(self.in_list())

    def test_hidden_across_a_block_either_way(self):
        self.ben_says(True)
        Block.objects.create(blocker=self.ben, blocked=self.asha)

        self.assertFalse(self.summary()["other_online"])
        self.assertIsNone(self.summary()["other_last_seen"])
        self.assertFalse(self.in_list())

        Block.objects.all().delete()
        Block.objects.create(blocker=self.asha, blocked=self.ben)
        self.assertFalse(self.summary()["other_online"])
        self.assertFalse(self.in_list())

    def test_a_closed_account_shows_nothing(self):
        self.ben_says(True)
        User.objects.filter(pk=self.ben.pk).update(is_active=False)

        self.assertFalse(self.summary()["other_online"])
        self.assertIsNone(self.summary()["other_last_seen"])


class EditAndUnsendTests(ChatTestCase):
    def setUp(self):
        super().setUp()
        self.chat = self.chat_with(self.ben)
        self.mine = self.send(self.chat, "Helo").data["id"]

    def url(self, message_id=None):
        return reverse("chat-message", args=[self.chat, message_id or self.mine])

    def edit(self, text="Hello", message_id=None):
        return self.client.patch(self.url(message_id), {"text": text}, format="json")

    def unsend(self, message_id=None):
        return self.client.delete(self.url(message_id))

    def age(self, minutes):
        Message.objects.filter(pk=self.mine).update(created_at=timezone.now() - timedelta(minutes=minutes))

    def changed_at(self):
        return self.messages(self.chat).data["conversation"]["changed_at"]

    def test_edit_changes_the_text_for_both_and_marks_it(self):
        response = self.edit("Hello")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["text"], "Hello")
        self.assertTrue(response.data["edited"])

        self.sign_in(self.ben)
        [message] = self.messages(self.chat).data["results"]
        self.assertEqual(message["text"], "Hello")
        self.assertTrue(message["edited"])
        self.assertIsNotNone(self.changed_at())

    def test_unsend_removes_it_for_both(self):
        self.assertEqual(self.unsend().status_code, 204)

        self.sign_in(self.ben)
        self.assertEqual(self.messages(self.chat).data["results"], [])
        self.assertIsNotNone(self.changed_at())

    def test_the_list_shows_the_message_before_or_drops_an_empty_chat(self):
        self.unsend()
        self.assertEqual(self.client.get(reverse("chat-list")).data["results"], [])

        first = self.send(self.chat, "First").data["id"]
        second = self.send(self.chat, "Second").data["id"]
        self.unsend(second)
        row = self.client.get(reverse("chat-list")).data["results"][0]
        self.assertEqual(row["last_text"], "First")
        self.assertEqual(Conversation.objects.get(pk=self.chat).last_message_at, Message.objects.get(pk=first).created_at)

    def test_only_in_the_first_five_minutes(self):
        self.age(5)
        self.assertEqual(self.edit().status_code, 403)
        self.assertEqual(self.unsend().status_code, 403)
        self.assertEqual(Message.objects.get(pk=self.mine).text, "Helo")

    def test_never_someone_elses_message(self):
        self.sign_in(self.ben)
        self.assertEqual(self.edit().status_code, 403)
        self.assertEqual(self.unsend().status_code, 403)
        self.assertTrue(Message.objects.filter(pk=self.mine).exists())

    def test_outsiders_cannot_reach_it(self):
        self.sign_in(self.cara)
        self.assertEqual(self.edit().status_code, 404)
        self.assertEqual(self.unsend().status_code, 404)

    def test_an_edit_needs_text(self):
        self.assertEqual(self.edit("   ").status_code, 400)
        self.assertEqual(self.edit("x" * 2001).status_code, 400)

    def test_no_edit_after_a_block_but_unsend_still_works(self):
        Block.objects.create(blocker=self.ben, blocked=self.asha)
        self.assertEqual(self.edit().status_code, 403)
        self.assertEqual(self.unsend().status_code, 204)

    def test_the_same_text_is_not_an_edit(self):
        response = self.edit("Helo")
        self.assertFalse(response.data["edited"])
        self.assertIsNone(self.changed_at())
