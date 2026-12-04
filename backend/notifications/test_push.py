from unittest import mock

from django.test import override_settings
from django.urls import reverse

from authentication.models import Follow
from chat.models import ChatPreference, Conversation, block_account
from posts.models import Comment, Like

from .tests import NotificationTestCase, person

ON = {"ONESIGNAL_APP_ID": "app-id", "ONESIGNAL_REST_API_KEY": "secret", "PUSH_MESSAGE_TEXT": True}


@override_settings(**ON)
class PushTestCase(NotificationTestCase):
    def setUp(self):
        super().setUp()
        patcher = mock.patch("notifications.push._start")
        self.start = patcher.start()
        self.addCleanup(patcher.stop)

    def sent(self, action):
        """What pushes the action sends, once its change is saved."""
        self.start.reset_mock()
        with self.captureOnCommitCallbacks(execute=True):
            action()
        return [call.args[0] for call in self.start.call_args_list]

    def message(self, sender, to, text="Hello"):
        conversation = Conversation.between(sender, to)
        self.sign_in(sender)
        response = self.client.post(reverse("chat-messages", args=[conversation.pk]), {"text": text}, format="json")
        self.assertEqual(response.status_code, 201)
        return conversation


class ActivityPushTests(PushTestCase):
    def test_a_like_pushes_to_the_author_by_account_id(self):
        [push] = self.sent(lambda: Like.objects.create(user=self.ben, post=self.post))

        self.assertEqual(push["app_id"], "app-id")
        self.assertEqual(push["target_channel"], "push")
        self.assertEqual(push["include_aliases"], {"external_id": [f"liveler-{self.asha.pk}"]})
        self.assertEqual(push["contents"], {"en": "Ben Nair liked your post."})
        self.assertEqual(push["data"], {"kind": "like", "user_id": self.ben.pk, "post_id": self.post.pk})

    def test_comment_follow_and_request_texts(self):
        [comment] = self.sent(lambda: Comment.objects.create(post=self.post, author=self.ben, text="Lovely"))
        self.assertEqual(comment["contents"]["en"], "Ben Nair commented: Lovely")

        [follow] = self.sent(
            lambda: Follow.objects.create(follower=self.ben, following=self.asha, status=Follow.Status.ACCEPTED)
        )
        self.assertEqual(follow["contents"]["en"], "Ben Nair started following you.")

        carl = person("carl@example.com", "Carl")
        [request] = self.sent(
            lambda: Follow.objects.create(follower=carl, following=self.asha, status=Follow.Status.PENDING)
        )
        self.assertEqual(request["contents"]["en"], "Carl Nair asked to follow you.")
        self.assertEqual(request["data"]["kind"], "follow_request")

    def test_your_own_like_sends_nothing(self):
        self.assertEqual(self.sent(lambda: Like.objects.create(user=self.asha, post=self.post)), [])

    def test_nothing_across_a_block(self):
        block_account(self.asha, self.ben)
        self.assertEqual(self.sent(lambda: Like.objects.create(user=self.ben, post=self.post)), [])

    def test_nothing_to_a_closed_account(self):
        self.asha.is_active = False
        self.asha.save()
        self.assertEqual(self.sent(lambda: Like.objects.create(user=self.ben, post=self.post)), [])

    @override_settings(ONESIGNAL_APP_ID="", ONESIGNAL_REST_API_KEY="")
    def test_nothing_until_onesignal_is_set_up(self):
        self.assertEqual(self.sent(lambda: Like.objects.create(user=self.ben, post=self.post)), [])


class MessagePushTests(PushTestCase):
    def test_a_message_pushes_its_text_under_the_senders_name(self):
        conversation = None

        def send():
            nonlocal conversation
            conversation = self.message(self.ben, self.asha, "See you at 6")

        [push] = self.sent(send)
        self.assertEqual(push["include_aliases"], {"external_id": [f"liveler-{self.asha.pk}"]})
        self.assertEqual(push["headings"], {"en": "Ben Nair"})
        self.assertEqual(push["contents"], {"en": "See you at 6"})
        self.assertEqual(
            push["data"], {"kind": "message", "conversation_id": conversation.pk, "name": "Ben Nair"}
        )
        self.assertEqual(push["android_group"], f"chat-{conversation.pk}")

    @override_settings(PUSH_MESSAGE_TEXT=False)
    def test_the_text_can_be_kept_off_the_push(self):
        [push] = self.sent(lambda: self.message(self.ben, self.asha, "Secret plan"))
        self.assertEqual(push["contents"], {"en": "Sent you a message."})

    def test_long_text_is_cut(self):
        [push] = self.sent(lambda: self.message(self.ben, self.asha, "word " * 100))
        self.assertLessEqual(len(push["contents"]["en"]), 180)
        self.assertTrue(push["contents"]["en"].endswith("…"))

    def test_a_muted_chat_sends_nothing(self):
        conversation = Conversation.between(self.ben, self.asha)
        ChatPreference.objects.create(conversation=conversation, user=self.asha, muted=True)

        self.assertEqual(self.sent(lambda: self.message(self.ben, self.asha)), [])
        # Muting is Asha's alone: Ben still hears from her
        self.assertEqual(len(self.sent(lambda: self.message(self.asha, self.ben))), 1)

    def test_a_refused_message_sends_nothing(self):
        block_account(self.asha, self.ben)
        conversation = Conversation.between(self.ben, self.asha)
        self.sign_in(self.ben)

        def send():
            response = self.client.post(
                reverse("chat-messages", args=[conversation.pk]), {"text": "Hi"}, format="json"
            )
            self.assertEqual(response.status_code, 403)

        self.assertEqual(self.sent(send), [])


@override_settings(**ON)
class DeliveryTests(NotificationTestCase):
    def test_a_failed_push_is_only_logged(self):
        from . import push

        with mock.patch("urllib.request.urlopen", side_effect=OSError("no network")):
            with self.assertLogs("notifications.push", level="WARNING"):
                push._post({"app_id": "app-id"})

    def test_it_signs_in_with_the_rest_api_key(self):
        from . import push

        with mock.patch("urllib.request.urlopen") as urlopen:
            urlopen.return_value.__enter__.return_value.read.return_value = b'{"id": "abc"}'
            push._post({"app_id": "app-id"})

        request = urlopen.call_args.args[0]
        self.assertEqual(request.full_url, "https://api.onesignal.com/notifications")
        self.assertEqual(request.get_header("Authorization"), "Key secret")
