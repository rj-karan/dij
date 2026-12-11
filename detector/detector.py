"""Model loading, score calculation, and the upload response contract."""

import json
import math
import os
from pathlib import Path
from statistics import mean

from media import CLIP_FRAMES, clip_starts, pad_clip, read_clip, read_image, video_info

IMAGE_BASE = "bendavidsteel/openfake-swinv2-base"
VIDEO_BASE = "MCG-NJU/videomae-base-finetuned-kinetics"
AI_LABELS = {"fake", "ai", "ai_generated", "synthetic"}
REAL_LABELS = {"real", "authentic", "human"}


def label_indices(config):
    labels = {str(label).lower().replace("-", "_").replace(" ", "_"): int(index)
              for index, label in config.id2label.items()}
    if config.num_labels == 2 and labels.keys() & AI_LABELS and labels.keys() & REAL_LABELS:
        return next(labels[label] for label in labels if label in AI_LABELS), next(
            labels[label] for label in labels if label in REAL_LABELS
        )
    raise ValueError("The detector requires two explicit classes: real and fake")


def probability(logit, slope=1.0, intercept=0.0):
    value = slope * logit + intercept
    if not math.isfinite(value):
        raise ValueError("Model produced an invalid score")
    return 1 / (1 + math.exp(-max(-100, min(100, value))))


def response(score, *, kind, method, model, calibrated, segments=None):
    verdict = "likely_ai" if score >= 0.65 else "likely_real" if score <= 0.35 else "uncertain"
    ai_percentage = round(score * 100, 2)
    result = {
        "media_type": kind,
        "ai_percentage": ai_percentage,
        "real_percentage": round(100 - ai_percentage, 2),
        "verdict": verdict,
        "method": method,
        "model": model,
        "calibrated": calibrated,
    }
    if segments is not None:
        result["segments"] = segments
    return result


def load_components(source, kind, *, initialize_video_head=False):
    from transformers import (
        AutoImageProcessor, AutoModelForImageClassification,
        VideoMAEForVideoClassification, VideoMAEImageProcessor,
    )

    if kind == "image":
        processor = AutoImageProcessor.from_pretrained(source, use_fast=False)
        model = AutoModelForImageClassification.from_pretrained(source, use_safetensors=True)
    else:
        processor = VideoMAEImageProcessor.from_pretrained(source)
        options = {}
        if initialize_video_head:
            options = {
                "num_labels": 2, "id2label": {0: "real", 1: "fake"},
                "label2id": {"real": 0, "fake": 1}, "ignore_mismatched_sizes": True,
            }
        model = VideoMAEForVideoClassification.from_pretrained(
            source, use_safetensors=True, **options
        )
    label_indices(model.config)
    if kind == "video" and model.config.num_frames != CLIP_FRAMES:
        raise ValueError(f"Expected a {CLIP_FRAMES}-frame video model")
    return processor, model


class BinaryModel:
    def __init__(self, source, kind, device):
        import torch

        self.torch = torch
        self.source = str(source)
        self.kind = kind
        self.device = device
        self.processor, self.model = load_components(source, kind)
        self.model.to(device).eval()
        self.ai_index, self.real_index = label_indices(self.model.config)
        calibration_path = Path(source) / "calibration.json"
        self.calibrated = calibration_path.is_file()
        self.slope = 0.5 if self.source == IMAGE_BASE else 1.0
        self.intercept = 0.0
        if self.calibrated:
            data = json.loads(calibration_path.read_text())
            self.slope, self.intercept = float(data["slope"]), float(data["intercept"])
            if data["media_type"] != kind or self.slope <= 0 or not all(
                map(math.isfinite, (self.slope, self.intercept))
            ):
                raise ValueError("Invalid calibration for this model")
            self.source = data.get("model_id", Path(source).name)
        elif Path(source).is_dir():
            self.source = Path(source).name

    def logits(self, samples):
        with self.torch.inference_mode():
            inputs = self.processor(samples, return_tensors="pt").to(self.device)
            logits = self.model(**inputs).logits.float()
        return (logits[:, self.ai_index] - logits[:, self.real_index]).cpu().tolist()

    def score(self, logit):
        return probability(logit, self.slope, self.intercept)


class Detector:
    def __init__(self):
        import torch

        device = os.getenv("DETECT_DEVICE") or ("cuda" if torch.cuda.is_available() else "cpu")
        self.image = BinaryModel(os.getenv("IMAGE_MODEL", IMAGE_BASE), "image", device)
        video_source = os.getenv("VIDEO_MODEL")
        self.video = BinaryModel(video_source, "video", device) if video_source else None

    def analyze(self, path):
        image = read_image(path, optional=True)
        if image is not None:
            score = self.image.score(self.image.logits([image])[0])
            return response(score, kind="image", method="image_classifier",
                            model=self.image.source, calibrated=self.image.calibrated)

        duration = video_info(path)
        segments = []
        values = []
        for start in clip_starts(duration):
            frames = read_clip(path, start)
            if self.video:
                value = self.video.logits([pad_clip(frames)])[0]
            else:
                sampled = frames[::4]
                value = mean(self.image.score(logit) for logit in self.image.logits(sampled))
            values.append(value)
            segments.append({
                "start_seconds": round(start, 3),
                "ai_percentage": round(100 * (probability(value) if self.video else value), 2),
            })
        if self.video:
            return response(self.video.score(mean(values)), kind="video",
                            method="temporal_video_classifier", model=self.video.source,
                            calibrated=self.video.calibrated, segments=segments)
        return response(mean(values), kind="video", method="frame_baseline",
                        model=self.image.source, calibrated=False, segments=segments)
