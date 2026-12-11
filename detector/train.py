"""Fine-tune on labeled images or videos, calibrate, and export an API-ready model."""

import argparse
from collections import Counter, defaultdict
import csv
from dataclasses import dataclass
import hashlib
from io import BytesIO
import json
from pathlib import Path
import random
from statistics import mean
from uuid import uuid4

import numpy as np
from PIL import Image
from scipy.optimize import minimize
from scipy.special import expit
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score

from detector import IMAGE_BASE, VIDEO_BASE, label_indices, load_components
from media import CLIP_SECONDS, clip_starts, pad_clip, read_clip, read_image, video_info

SPLITS = ("train", "validation", "calibration", "test")


@dataclass(frozen=True)
class Example:
    path: Path
    label: int
    source: str


def read_manifest(manifest):
    rows = {split: [] for split in SPLITS}
    groups, hashes = {}, {}
    generated_sources = defaultdict(set)
    with manifest.open(newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        fields = {"path", "label", "split", "group", "source"}
        if not fields.issubset(reader.fieldnames or ()):
            raise ValueError(f"Manifest needs these columns: {', '.join(sorted(fields))}")
        for line, row in enumerate(reader, start=2):
            split, label, group, source = (
                (row[key] or "").strip() for key in ("split", "label", "group", "source")
            )
            label, source = label.lower(), source.lower()
            if split not in rows or label not in {"real", "fake"} or not group or not source:
                raise ValueError(f"Invalid split, label, group or source on CSV line {line}")
            if not row["path"] or not row["path"].strip():
                raise ValueError(f"Missing file path on CSV line {line}")
            path = (manifest.parent / row["path"].strip()).resolve()
            if not path.is_file():
                raise ValueError(f"Missing file on CSV line {line}: {path}")
            if groups.setdefault(group, split) != split:
                raise ValueError(f"Group occurs in multiple splits: {group}")
            with path.open("rb") as sample:
                digest = hashlib.file_digest(sample, "sha256").hexdigest()
            if digest in hashes:
                raise ValueError(f"Duplicate file contents: {hashes[digest]} and {path}")
            hashes[digest] = path
            if label == "fake":
                generated_sources[split].add(source)
            rows[split].append(Example(path, int(label == "fake"), source))
    for split, examples in rows.items():
        if {item.label for item in examples} != {0, 1}:
            raise ValueError(f"{split} must include both real and fake samples")
    seen_sources = set().union(*(generated_sources[split] for split in SPLITS[:-1]))
    if overlap := seen_sources & generated_sources["test"]:
        raise ValueError(f"Reserve the test generators for testing: {', '.join(sorted(overlap))}")
    return rows


def augmented_image(image, rng):
    if rng.random() < 0.5:
        image = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    if rng.random() < 0.5:
        data = BytesIO()
        image.save(data, format="JPEG", quality=rng.randint(45, 95))
        data.seek(0)
        with Image.open(data) as compressed:
            return compressed.convert("RGB")
    return image


def training_sample(example, kind, rng):
    if kind == "image":
        return augmented_image(read_image(example.path), rng)
    duration = video_info(example.path)
    start = rng.uniform(0, max(0, duration - CLIP_SECONDS))
    frames = read_clip(example.path, start)
    if rng.random() < 0.5:
        frames = [frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for frame in frames]
    return pad_clip(frames)


def evaluate_logits(model, processor, rows, kind, device, torch):
    model.eval()
    ai, real = label_indices(model.config)
    results = []
    with torch.inference_mode():
        for example in rows:
            if kind == "image":
                samples = [read_image(example.path)]
            else:
                duration = video_info(example.path)
                samples = (
                    pad_clip(read_clip(example.path, start))
                    for start in clip_starts(duration)
                )
            logits = []
            for sample in samples:
                inputs = processor([sample], return_tensors="pt").to(device)
                out = model(**inputs).logits[0].float()
                logits.append((out[ai] - out[real]).item())
            results.append(mean(logits))
    return np.array(results)


def labels_for(rows):
    return np.array([row.label for row in rows])


def fit_calibration(logits, labels):
    # Constrain the slope to preserve the detector's ordering.
    def objective(params):
        z = params[0] * logits + params[1]
        return np.mean(np.logaddexp(0, z) - labels * z)

    fit = minimize(objective, [1.0, 0.0], bounds=[(0.01, 10.0), (-20.0, 20.0)])
    if not fit.success or not np.isfinite(fit.x).all():
        raise RuntimeError("Calibration did not converge")
    return tuple(float(value) for value in fit.x)


def metrics(rows, scores):
    labels = labels_for(rows)
    predicted = scores >= 0.5
    accepted = (scores <= 0.35) | (scores >= 0.65)
    per_source = defaultdict(list)
    for row, score in zip(rows, scores):
        per_source[("fake" if row.label else "real", row.source)].append(float(score))
    return {
        "count": len(rows),
        "roc_auc": float(roc_auc_score(labels, scores)),
        "average_precision": float(average_precision_score(labels, scores)),
        "brier_score": float(brier_score_loss(labels, scores)),
        "accuracy_at_50": float(np.mean(predicted == labels)),
        "false_positive_rate_at_50": float(np.mean(predicted[labels == 0])),
        "false_negative_rate_at_50": float(np.mean(~predicted[labels == 1])),
        "verdict_coverage": float(np.mean(accepted)),
        "accuracy_on_decided": float(np.mean(predicted[accepted] == labels[accepted]))
        if accepted.any() else None,
        "by_source": {
            f"{label}/{source}": {
                "count": len(values),
                "accuracy_at_50": float(np.mean((np.array(values) >= 0.5) == (label == "fake"))),
            }
            for (label, source), values in sorted(per_source.items())
        },
    }


def run(args):
    import torch

    rng = random.Random(args.seed)
    torch.manual_seed(args.seed)
    kind = args.media_type
    rows = read_manifest(args.manifest)
    if args.output.exists():
        raise ValueError(f"Choose a new output directory: {args.output}")
    source = args.base_model or (IMAGE_BASE if kind == "image" else VIDEO_BASE)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    processor, model = load_components(source, kind, initialize_video_head=kind == "video")
    model.to(device)
    if not args.full:
        model.requires_grad_(False)
        model.classifier.requires_grad_(True)
    ai, real = label_indices(model.config)
    parameters = {name: param for name, param in model.named_parameters() if param.requires_grad}
    optimizer = torch.optim.AdamW(parameters.values(), lr=args.learning_rate)
    scaler = torch.amp.GradScaler("cuda", enabled=device.type == "cuda")
    counts = Counter(item.label for item in rows["train"])
    weights = torch.ones(2, device=device)
    weights[ai] = len(rows["train"]) / (2 * counts[1])
    weights[real] = len(rows["train"]) / (2 * counts[0])
    validation_labels = labels_for(rows["validation"])
    baseline = None
    if kind == "image":
        baseline = evaluate_logits(model, processor, rows["validation"], kind, device, torch)
    best_auc = -1.0
    for epoch in range(1, args.epochs + 1):
        model.train(args.full)
        model.classifier.train()
        shuffled = rng.sample(rows["train"], len(rows["train"]))
        losses = []
        for offset in range(0, len(shuffled), args.batch_size):
            batch = shuffled[offset:offset + args.batch_size]
            samples = [training_sample(item, kind, rng) for item in batch]
            inputs = processor(samples, return_tensors="pt").to(device)
            target = torch.tensor([ai if item.label else real for item in batch], device=device)
            optimizer.zero_grad(set_to_none=True)
            with torch.autocast(device.type, dtype=torch.float16, enabled=device.type == "cuda"):
                losses_per_item = torch.nn.functional.cross_entropy(
                    model(**inputs).logits, target, weight=weights, reduction="none"
                )
                loss = losses_per_item.mean()
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
            losses.append(loss.item())
        validation = evaluate_logits(model, processor, rows["validation"], kind, device, torch)
        auc = float(roc_auc_score(validation_labels, validation))
        print(f"Epoch {epoch}: training loss {mean(losses):.4f}, validation AUROC {auc:.4f}", flush=True)
        if auc > best_auc:
            best_auc, best_epoch = auc, epoch
            best_parameters = {key: value.detach().cpu().clone() for key, value in parameters.items()}

    report = {
        "base_model": str(source),
        "best_epoch": best_epoch,
        "validation_roc_auc": best_auc,
        "split_sizes": {split: len(items) for split, items in rows.items()},
    }
    if baseline is not None:
        report["pretrained_validation_roc_auc"] = float(roc_auc_score(validation_labels, baseline))
    with torch.no_grad():
        for key, parameter in parameters.items():
            parameter.copy_(best_parameters[key])
    calibration_logits = evaluate_logits(model, processor, rows["calibration"], kind, device, torch)
    slope, intercept = fit_calibration(calibration_logits, labels_for(rows["calibration"]))
    test_logits = evaluate_logits(model, processor, rows["test"], kind, device, torch)
    report["held_out_test"] = metrics(rows["test"], expit(slope * test_logits + intercept))

    # Publish the model, calibration, and evaluation as one directory.
    args.output.parent.mkdir(parents=True, exist_ok=True)
    staging = args.output.with_name(f".{args.output.name}-{uuid4().hex}")
    staging.mkdir()
    try:
        model.save_pretrained(staging, safe_serialization=True)
        processor.save_pretrained(staging)
        calibration = {
            "media_type": kind, "model_id": args.output.name, "slope": slope, "intercept": intercept,
        }
        (staging / "calibration.json").write_text(json.dumps(calibration, indent=2) + "\n")
        (staging / "evaluation.json").write_text(json.dumps(report, indent=2) + "\n")
        staging.rename(args.output)
    finally:
        if staging.exists():
            import shutil
            shutil.rmtree(staging)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("media_type", choices=["image", "video"])
    parser.add_argument("manifest", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--base-model")
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--batch-size", type=int, default=2)
    parser.add_argument("--learning-rate", type=float)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--full", action="store_true", help="Fine-tune the full model with more GPU memory")
    args = parser.parse_args()
    if args.learning_rate is None:
        args.learning_rate = 1e-5 if args.full else 3e-4
    if min(args.epochs, args.batch_size, args.learning_rate) <= 0:
        parser.error("epochs, batch size and learning rate must be positive")
    run(args)
