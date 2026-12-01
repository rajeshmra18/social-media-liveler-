from django.core.management.base import BaseCommand
from django.utils import timezone

from posts.models import Story


class Command(BaseCommand):
    help = "Deletes the stories that have expired, together with their files. Run it regularly, for example every hour."

    def handle(self, *args, **options):
        # One by one, so each story's files are removed with it (see models.delete_story_files)
        count = 0
        for story in Story.objects.filter(expires_at__lte=timezone.now()).iterator():
            story.delete()
            count += 1
        self.stdout.write(f"Deleted {count} expired stories.")
