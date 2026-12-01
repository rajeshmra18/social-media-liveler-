from django.urls import reverse

from authentication.models import User

from .models import Post
from .tests import PostTestCase, image_file, make_user


def person(email, first, last, **fields):
    return User.objects.create_user(email=email, password="Str0ng-Passw0rd!", first_name=first, last_name=last, **fields)


class TagAndLocationTests(PostTestCase):
    def test_post_with_location_and_tagged_people(self):
        ben = person("ben@example.com", "Ben", "Cole")
        cara = person("cara@example.com", "Cara", "Dube")

        response = self.publish(location="Kochi, Kerala", tagged_ids=[ben.id, cara.id])

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["location"], "Kochi, Kerala")
        self.assertEqual([t["name"] for t in response.data["tagged"]], ["Ben Cole", "Cara Dube"])
        self.assertEqual(Post.objects.get().tagged_people.count(), 2)

    def test_both_are_optional(self):
        response = self.publish()

        self.assertEqual(response.data["location"], "")
        self.assertEqual(response.data["tagged"], [])

    def test_the_same_account_tagged_twice_counts_once(self):
        ben = person("ben@example.com", "Ben", "Cole")

        response = self.publish(tagged_ids=[ben.id, ben.id])

        self.assertEqual(len(response.data["tagged"]), 1)

    def test_an_unknown_account_is_refused_and_nothing_is_published(self):
        response = self.publish(tagged_ids=[99999])

        self.assertEqual(response.status_code, 400)
        self.assertIn("tagged_ids", response.data)
        self.assertEqual(Post.objects.count(), 0)

    def test_too_many_tags_and_long_location_are_refused(self):
        self.assertEqual(self.publish(tagged_ids=list(range(1, 22))).status_code, 400)
        self.assertEqual(self.publish(location="x" * 101).status_code, 400)

    def test_tags_show_in_the_feed_without_extra_queries(self):
        people = [person(f"p{i}@example.com", "P", str(i)) for i in range(3)]
        for _ in range(2):
            self.publish(tagged_ids=[p.id for p in people])
        with self.assertNumQueries(3):
            response = self.client.get(self.list_url)
        self.assertEqual(len(response.data["results"][0]["tagged"]), 3)


class SearchTests(PostTestCase):
    url = "/api/search/"

    def setUp(self):
        super().setUp()
        self.ben = person("ben@example.com", "Ben", "Cole", bio="Runner")
        self.publish(caption="Morning run #fitness", location="Marine Drive")
        self.publish(caption="Cake time #baking")

    def test_needs_a_token(self):
        self.client.credentials()
        self.assertEqual(self.client.get(self.url, {"q": "a"}).status_code, 401)

    def test_empty_search_finds_nothing(self):
        response = self.client.get(self.url, {"q": "  "})

        self.assertEqual(response.data, {"accounts": [], "posts": []})

    def test_finds_accounts_by_name_in_any_case_and_by_several_words(self):
        for text in ("ben", "COLE", "ben co"):
            accounts = self.client.get(self.url, {"q": text}).data["accounts"]
            self.assertEqual([a["name"] for a in accounts], ["Ben Cole"], text)

        account = self.client.get(self.url, {"q": "ben"}).data["accounts"][0]
        self.assertEqual((account["id"], account["bio"], account["post_count"]), (self.ben.id, "Runner", 0))

    def test_emails_are_not_searched_or_shown(self):
        response = self.client.get(self.url, {"q": "ben@example"})

        self.assertEqual(response.data["accounts"], [])
        self.assertNotIn("email", self.client.get(self.url, {"q": "ben"}).data["accounts"][0])

    def test_inactive_accounts_are_hidden(self):
        User.objects.filter(pk=self.ben.pk).update(is_active=False)

        self.assertEqual(self.client.get(self.url, {"q": "ben"}).data["accounts"], [])

    def test_post_count_shows_how_many_posts_an_account_has(self):
        for _ in range(2):
            Post.objects.create(author=self.ben, media="posts/x.jpg", media_type="image")
        accounts = self.client.get(self.url, {"q": "ben"}).data["accounts"]

        self.assertEqual(accounts[0]["post_count"], 2)

    def test_your_own_account_is_never_found(self):
        self.assertEqual(self.client.get(self.url, {"q": "asha"}).data["accounts"], [])
        self.assertEqual(self.client.get(self.url, {"q": "asha", "type": "accounts"}).data["accounts"], [])

    def test_finds_posts_by_hashtag_with_or_without_the_hash(self):
        for text in ("#fitness", "fitness", "FITNESS"):
            posts = self.client.get(self.url, {"q": text}).data["posts"]
            self.assertEqual([p["caption"] for p in posts], ["Morning run #fitness"], text)

    def test_finds_posts_by_location(self):
        posts = self.client.get(self.url, {"q": "marine"}).data["posts"]

        self.assertEqual(len(posts), 1)
        self.assertEqual(posts[0]["location"], "Marine Drive")

    def test_type_limits_what_is_returned(self):
        accounts_only = self.client.get(self.url, {"q": "ben", "type": "accounts"}).data
        posts_only = self.client.get(self.url, {"q": "run", "type": "posts"}).data

        self.assertEqual((len(accounts_only["accounts"]), accounts_only["posts"]), (1, []))
        self.assertEqual((posts_only["accounts"], len(posts_only["posts"])), ([], 1))

    def test_at_most_twenty_of_each_come_back(self):
        for _ in range(22):
            self.publish(caption="spam #many")

        self.assertEqual(len(self.client.get(self.url, {"q": "many"}).data["posts"]), 20)

    def test_a_percent_sign_is_just_text(self):
        self.assertEqual(self.client.get(self.url, {"q": "%"}).data["posts"], [])


class FeedTypeFilterTests(PostTestCase):
    def test_type_shows_only_videos_or_only_photos(self):
        author = Post.objects.create(author=person("vid@example.com", "Vid", "Maker"), media="posts/a.mp4", media_type="video")
        Post.objects.create(author=author.author, media="posts/b.jpg", media_type="image")

        videos = self.client.get("/api/posts/", {"author": author.author.id, "type": "video"}).data["results"]
        photos = self.client.get("/api/posts/", {"author": author.author.id, "type": "image"}).data["results"]
        both = self.client.get("/api/posts/", {"author": author.author.id, "type": "nonsense"}).data["results"]

        self.assertEqual([post["media_type"] for post in videos], ["video"])
        self.assertEqual([post["media_type"] for post in photos], ["image"])
        self.assertEqual(len(both), 2)
