"""
Serves uploaded files (profile photos, post photos and videos) while developing.

Django's own development file server ignores the "Range" header, so a phone cannot start a video
until the whole file has arrived (iPhones refuse to play it at all). This one answers range requests
with 206 Partial Content, which is what video players need to start playing at once and to skip around.
In production the web server or cloud storage does this job.
"""
import mimetypes
import os
import re

from django.conf import settings
from django.core.exceptions import SuspiciousFileOperation
from django.http import Http404, HttpResponse, StreamingHttpResponse
from django.utils._os import safe_join
from django.utils.http import http_date

RANGE_HEADER = re.compile(r"^bytes=(\d*)-(\d*)$")
CHUNK_SIZE = 64 * 1024


def _read_part(path, start, end):
    """Yields the bytes start..end (both included) of the file in small pieces."""
    with open(path, "rb") as file:
        file.seek(start)
        remaining = end - start + 1
        while remaining > 0:
            chunk = file.read(min(CHUNK_SIZE, remaining))
            if not chunk:
                break
            remaining -= len(chunk)
            yield chunk


def serve_media(request, path):
    try:
        full_path = safe_join(settings.MEDIA_ROOT, path)
    except (ValueError, SuspiciousFileOperation):
        # A path that climbs out of the media folder
        raise Http404("Not found.")
    if not os.path.isfile(full_path):
        raise Http404("Not found.")

    size = os.path.getsize(full_path)
    content_type = mimetypes.guess_type(full_path)[0] or "application/octet-stream"
    start, end, status = 0, size - 1, 200

    requested = RANGE_HEADER.match(request.headers.get("Range", "").strip())
    if requested:
        first, last = requested.groups()
        if first == "" and last == "":
            requested = None
        elif first == "":
            # "bytes=-500": the last 500 bytes
            start, end, status = max(size - int(last), 0), size - 1, 206
        else:
            start, end, status = int(first), min(int(last) if last else size - 1, size - 1), 206
        if requested and (start > end or start >= size):
            response = HttpResponse(status=416)
            response["Content-Range"] = f"bytes */{size}"
            return response

    response = StreamingHttpResponse(_read_part(full_path, start, end), status=status, content_type=content_type)
    response["Content-Length"] = str(end - start + 1)
    response["Accept-Ranges"] = "bytes"
    response["Last-Modified"] = http_date(os.path.getmtime(full_path))
    # File names are random and never reused, so a phone can keep a file for good
    response["Cache-Control"] = "public, max-age=31536000, immutable"
    if status == 206:
        response["Content-Range"] = f"bytes {start}-{end}/{size}"
    return response
