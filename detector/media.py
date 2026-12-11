"""Bounded image and video decoding shared by training and serving."""

import json
import math
import subprocess

from PIL import Image, ImageOps, UnidentifiedImageError

IMAGE_FORMATS = {"JPEG", "PNG", "WEBP", "BMP", "TIFF", "GIF"}
VIDEO_FORMATS = "mov,matroska,webm,avi,mpegts"
Image.MAX_IMAGE_PIXELS = 25_000_000
CLIP_COUNT = 3
CLIP_SECONDS = 2
CLIP_FPS = 8
CLIP_FRAMES = CLIP_SECONDS * CLIP_FPS
FRAME_SIZE = 256


class InvalidMedia(ValueError):
    pass


def read_image(path, *, optional=False):
    try:
        with Image.open(path) as image:
            if image.format not in IMAGE_FORMATS:
                if optional:
                    return None
                raise InvalidMedia("Unsupported image format")
            if image.width * image.height > Image.MAX_IMAGE_PIXELS:
                raise InvalidMedia("Image exceeds 25 megapixels")
            if getattr(image, "is_animated", False):
                raise InvalidMedia("Convert animated images to MP4 before uploading")
            return ImageOps.exif_transpose(image).convert("RGB")
    except UnidentifiedImageError as exc:
        if optional:
            return None
        raise InvalidMedia("Unsupported or unreadable image") from exc
    except (OSError, Image.DecompressionBombError) as exc:
        raise InvalidMedia("Image could not be decoded or is too large") from exc


def ffmpeg_output(command, timeout):
    try:
        return subprocess.run(
            command, check=True, capture_output=True, timeout=timeout
        ).stdout
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as exc:
        raise InvalidMedia("Video could not be decoded within the processing limits") from exc


def video_info(path):
    raw = ffmpeg_output([
        "ffprobe", "-v", "error", "-protocol_whitelist", "file",
        "-format_whitelist", VIDEO_FORMATS, "-select_streams", "V:0",
        "-show_entries", "stream=duration,width,height:format=duration",
        "-of", "json", str(path),
    ], timeout=8)
    try:
        info = json.loads(raw)
        stream = info["streams"][0]
        duration_value = stream.get("duration")
        if not duration_value or duration_value == "N/A":
            duration_value = info["format"]["duration"]
        duration = float(duration_value)
        pixels = int(stream["width"]) * int(stream["height"])
    except (ValueError, TypeError, KeyError, IndexError) as exc:
        raise InvalidMedia("Expected a supported video with a readable duration") from exc
    if not math.isfinite(duration) or not 0 < duration <= 600:
        raise InvalidMedia("Video must be between 0 and 600 seconds")
    if not 0 < pixels <= 4096 * 2160:
        raise InvalidMedia("Video exceeds the supported frame size")
    return duration


def clip_starts(duration):
    final_start = max(0.0, duration - CLIP_SECONDS)
    count = min(CLIP_COUNT, max(1, math.ceil(duration / CLIP_SECONDS)))
    if count == 1:
        return [0.0]
    return [final_start * index / (count - 1) for index in range(count)]


def read_clip(path, start):
    raw = ffmpeg_output([
        "ffmpeg", "-nostdin", "-v", "error", "-protocol_whitelist", "file",
        "-format_whitelist", VIDEO_FORMATS, "-ss", f"{start:.6f}",
        "-t", str(CLIP_SECONDS), "-threads", "2", "-i", str(path),
        "-map", "0:V:0", "-an", "-sn", "-filter_threads", "1",
        "-vf", f"fps={CLIP_FPS}:round=up,scale={FRAME_SIZE}:{FRAME_SIZE}",
        "-frames:v", str(CLIP_FRAMES), "-threads", "1",
        "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1",
    ], timeout=15)
    frame_bytes = FRAME_SIZE * FRAME_SIZE * 3
    if not raw or len(raw) % frame_bytes:
        raise InvalidMedia("No usable video frames in the selected clip")
    frames = [
        Image.frombytes("RGB", (FRAME_SIZE, FRAME_SIZE), raw[offset:offset + frame_bytes])
        for offset in range(0, len(raw), frame_bytes)
    ]
    return frames


def pad_clip(frames):
    return frames + [frames[-1]] * (CLIP_FRAMES - len(frames))
