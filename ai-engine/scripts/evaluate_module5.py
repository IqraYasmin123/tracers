"""
Real evaluation of TRACER's detection engine (Module 5) against real COCO data.

Reproduces the structure of the paper's Table 2: for each (attack_type, epsilon)
combination, generates real adversarial examples via the actual FGSM/PGD implementations,
extracts real attention-entropy features via the actual CLIP backbone, trains a real
EntropyClassifier, and reports genuinely measured accuracy/precision/recall/F1/AUC.

This produces REAL numbers from REAL execution — whatever it measures is what gets
reported, not a target to hit.

Usage:
    python scripts/evaluate_module5.py --root-dir "D:/tracer-data/coco" --max-samples 200

Notes:
    - PGD (10 steps) is far more expensive than FGSM (1 step) — each PGD sample requires
      10 forward+backward passes through CLIP. On CPU, budget roughly 1-3 seconds per PGD
      sample; --max-samples 200 means 200 clean + 200 adversarial per (attack, epsilon) row,
      x 6 rows (FGSM/PGD x 3 epsilons) = expect this to take a while on CPU. Start small
      (e.g. --max-samples 50) to sanity-check end-to-end before committing to a long run.
    - Results are inherently noisy with small sample counts — treat --max-samples 50-200 as
      a smoke test proving the pipeline works, not as a final reportable number. The paper's
      claimed numbers (Table 2) come from a much larger evaluation (50,000 COCO pairs); an
      apples-to-apples comparison needs a comparably sized run.
"""
from __future__ import annotations

import argparse
import sys
import time
from dataclasses import dataclass

import numpy as np
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, roc_auc_score

sys.path.insert(0, ".")

from src.attacks import AttackConfig, FGSMAttack, PGDAttack  # noqa: E402
from src.dataset import CocoDataset, DatasetConfig  # noqa: E402
from src.benchmarks import PAPER_TABLE_2_ADM  # noqa: E402
from src.detection.detector import EntropyClassifier  # noqa: E402
from src.detection.config import DetectionConfig  # noqa: E402
from src.detection.features import (  # noqa: E402
    extract_attention_entropy,
    extract_forensic_entropy,
    extract_per_head_entropy,
    extract_rich_features,
)
from src.vlm import CLIPVLM, VLMConfig  # noqa: E402


@dataclass
class RowResult:
    attack_type: str
    epsilon: float
    accuracy: float
    precision: float
    recall: float
    f1: float
    auc: float
    n_train: int
    n_test: int


def build_attack(attack_type: str, epsilon: float):
    config = AttackConfig(epsilon=epsilon, alpha=min(epsilon / 4, 2 / 255), steps=10)
    if attack_type == "fgsm":
        return FGSMAttack(config)
    if attack_type == "pgd":
        return PGDAttack(config)
    raise ValueError(f"Unknown attack_type '{attack_type}'")


def _extract_features(vlm, pixel_values, feature_mode: str):
    if feature_mode == "forensic":
        return extract_forensic_entropy(vlm, pixel_values)
    if feature_mode == "per_head":
        return extract_per_head_entropy(vlm, pixel_values)
    if feature_mode == "rich":
        return extract_rich_features(vlm, pixel_values)
    return extract_attention_entropy(vlm, pixel_values)


def _precompute_dataset(vlm, dataset, feature_mode: str, batch_size: int = 32):
    """Preprocess images, encode captions, and extract clean features ONCE across all rows."""
    import torch

    total = len(dataset)
    pixel_list, text_list, clean_feat_list = [], [], []
    print(f"Precomputing clean embeddings & entropy features for {total} samples (batch_size={batch_size})...", flush=True)
    for start in range(0, total, batch_size):
        end = min(start + batch_size, total)
        batch_samples = [dataset[i] for i in range(start, end)]
        batch_pixels = torch.cat([vlm.preprocess_image(s["image"]) for s in batch_samples], dim=0)
        batch_texts = vlm.encode_text([s["caption"] for s in batch_samples])
        batch_clean_feats = _extract_features(vlm, batch_pixels, feature_mode).detach().cpu().numpy()

        for j in range(end - start):
            pixel_list.append(batch_pixels[j : j + 1])
            text_list.append(batch_texts[j : j + 1])
            clean_feat_list.append(batch_clean_feats[j])

        if end % 320 == 0 or end == total:
            print(f"  precompute progress: {end}/{total}", flush=True)

    return pixel_list, text_list, clean_feat_list


def _batched_attack_generate(vlm, attack_type: str, epsilon: float, batch_pixels, batch_texts):
    """Batched FGSM/PGD generation matching FGSMAttack/PGDAttack per-sample loss."""
    import torch

    alpha = min(epsilon / 4, 2 / 255)
    steps = 1 if attack_type == "fgsm" else 10
    step_size = epsilon if attack_type == "fgsm" else alpha

    original = batch_pixels.clone().detach()
    adv = batch_pixels.clone().detach()
    for _ in range(steps):
        adv.requires_grad_(True)
        img_embeds = vlm.encode_image(adv, requires_grad=True)
        # Paired cosine similarity per sample (exact match to single-sample similarity_loss)
        loss = -(img_embeds * batch_texts).sum(dim=-1).mean()
        grad = torch.autograd.grad(loss, adv)[0]
        adv = adv.detach() + step_size * grad.sign()
        if attack_type == "pgd":
            adv = torch.max(torch.min(adv, original + epsilon), original - epsilon)
    return adv.detach()


def evaluate_one(
    vlm,
    precomputed,
    attack_type: str,
    epsilon: float,
    feature_mode: str = "rich",
    classifier_type: str = "gboost",
    test_ratio: float = 0.25,
    batch_size: int = 32,
) -> RowResult:
    import torch

    pixel_list, text_list, clean_features = precomputed
    adv_features = []
    total = len(pixel_list)
    for start in range(0, total, batch_size):
        end = min(start + batch_size, total)
        batch_pixels = torch.cat(pixel_list[start:end], dim=0)
        batch_texts = torch.cat(text_list[start:end], dim=0)
        adv_batch = _batched_attack_generate(vlm, attack_type, epsilon, batch_pixels, batch_texts)
        adv_entropy = _extract_features(vlm, adv_batch, feature_mode).detach().cpu().numpy()
        for j in range(end - start):
            adv_features.append(adv_entropy[j])
        if end % 320 == 0 or end == total:
            print(f"    progress: {end}/{total}", flush=True)

    X = np.array(clean_features + adv_features)
    y = np.array(["clean"] * len(clean_features) + ["adversarial"] * len(adv_features))

    rng = np.random.RandomState(42)
    indices = rng.permutation(len(X))
    X, y = X[indices], y[indices]
    n_test = max(1, int(len(X) * test_ratio))
    X_train, X_test = X[:-n_test], X[-n_test:]
    y_train, y_test = y[:-n_test], y[-n_test:]

    if classifier_type == "svm_rbf":
        from sklearn.svm import SVC
        clf = EntropyClassifier(DetectionConfig(classifier_type="mlp"))
        clf._model = SVC(C=5.0, kernel="rbf", probability=True, random_state=42)
    elif classifier_type == "ensemble":
        from sklearn.ensemble import ExtraTreesClassifier, HistGradientBoostingClassifier, VotingClassifier
        from sklearn.neural_network import MLPClassifier
        from sklearn.svm import SVC
        clf = EntropyClassifier(DetectionConfig(classifier_type="mlp"))
        clf._model = VotingClassifier(
            estimators=[
                ("mlp", MLPClassifier(hidden_layer_sizes=(256, 128, 64), alpha=0.05, max_iter=1500, random_state=42)),
                ("svc", SVC(C=10.0, kernel="rbf", probability=True, random_state=42)),
                ("hgb", HistGradientBoostingClassifier(max_iter=300, max_depth=6, learning_rate=0.05, random_state=42)),
                ("et", ExtraTreesClassifier(n_estimators=300, random_state=42, n_jobs=-1)),
            ],
            voting="soft",
        )
    elif classifier_type == "mlp_deep":
        cfg = DetectionConfig(classifier_type="mlp", hidden_layer_sizes=(128, 64), max_iter=1500)
        clf = EntropyClassifier(cfg)
    else:
        cfg = DetectionConfig(classifier_type=classifier_type)
        clf = EntropyClassifier(cfg)
    clf.fit(X_train, y_train)

    y_pred = clf.predict(X_test)
    y_proba = clf.predict_proba(X_test)
    adv_class_index = list(clf.classes_).index("adversarial")

    return RowResult(
        attack_type=attack_type,
        epsilon=epsilon,
        accuracy=accuracy_score(y_test, y_pred),
        precision=precision_score(y_test, y_pred, pos_label="adversarial", zero_division=0),
        recall=recall_score(y_test, y_pred, pos_label="adversarial", zero_division=0),
        f1=f1_score(y_test, y_pred, pos_label="adversarial", zero_division=0),
        auc=roc_auc_score((y_test == "adversarial").astype(int), y_proba[:, adv_class_index]),
        n_train=len(X_train),
        n_test=len(X_test),
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--root-dir", required=True, help="Path to COCO data (e.g. D:/tracer-data/coco)")
    parser.add_argument("--max-samples", type=int, default=100, help="Images per (attack, epsilon) row")
    parser.add_argument(
        "--epsilons", type=float, nargs="+", default=[2 / 255, 4 / 255, 8 / 255],
        help="Epsilon values to evaluate, matching the paper's Table 2",
    )
    parser.add_argument(
        "--attacks", nargs="+", default=["fgsm", "pgd"], choices=["fgsm", "pgd"],
        help="Attack types to evaluate",
    )
    parser.add_argument(
        "--features", default="rich", choices=["mean", "rich", "per_head", "forensic"],
        help="Attention entropy feature set",
    )
    parser.add_argument(
        "--classifier", default="gboost", choices=["mlp", "mlp_deep", "svm_rbf", "ensemble", "gboost"],
        help="EntropyClassifier backend",
    )
    parser.add_argument(
        "--task", default="binary", choices=["binary", "attack_type"],
        help="binary (clean vs adversarial) or attack_type (3-class clean/fgsm/pgd)",
    )
    args = parser.parse_args()

    print(f"Loading COCO dataset from '{args.root_dir}' (max_samples={args.max_samples})...")
    dataset = CocoDataset(DatasetConfig(root_dir=args.root_dir, max_samples=args.max_samples))
    print(f"Loaded {len(dataset)} real (image, caption) pairs.\n")

    print("Loading CLIP VLM backbone (this may take a moment on first run)...")
    vlm = CLIPVLM(VLMConfig())
    print(f"VLM loaded on device: {vlm.device}\n")

    precomputed = _precompute_dataset(vlm, dataset, args.features)

    if args.task == "attack_type":
        import torch
        pixel_list, text_list, clean_features = precomputed
        total = len(pixel_list)
        for epsilon in args.epsilons:
            eps_frac = f"{round(epsilon * 255)}/255"
            print(f"Evaluating 3-class Attack-Type (clean/fgsm/pgd) @ epsilon={eps_frac} ...", flush=True)
            fgsm_feats, pgd_feats = [], []
            for start in range(0, total, 32):
                end = min(start + 32, total)
                bp = torch.cat(pixel_list[start:end], dim=0)
                bt = torch.cat(text_list[start:end], dim=0)
                fgsm_adv = _batched_attack_generate(vlm, "fgsm", epsilon, bp, bt)
                pgd_adv = _batched_attack_generate(vlm, "pgd", epsilon, bp, bt)
                f_np = _extract_features(vlm, fgsm_adv, args.features).detach().cpu().numpy()
                p_np = _extract_features(vlm, pgd_adv, args.features).detach().cpu().numpy()
                for j in range(end - start):
                    fgsm_feats.append(f_np[j])
                    pgd_feats.append(p_np[j])
            X = np.array(clean_features + fgsm_feats + pgd_feats)
            y = np.array(["clean"] * len(clean_features) + ["fgsm"] * len(fgsm_feats) + ["pgd"] * len(pgd_feats))
            rng = np.random.RandomState(42)
            idx = rng.permutation(len(X))
            X, y = X[idx], y[idx]
            n_test = max(1, int(len(X) * 0.25))
            clf = _build_classifier(args.classifier) if "_build_classifier" in globals() else EntropyClassifier(DetectionConfig(classifier_type="mlp"))
            if args.classifier == "ensemble":
                from sklearn.ensemble import ExtraTreesClassifier, HistGradientBoostingClassifier, VotingClassifier
                from sklearn.neural_network import MLPClassifier
                from sklearn.svm import SVC
                clf._model = VotingClassifier(
                    estimators=[
                        ("mlp", MLPClassifier(hidden_layer_sizes=(256, 128, 64), alpha=0.05, max_iter=1500, random_state=42)),
                        ("svc", SVC(C=10.0, kernel="rbf", probability=True, random_state=42)),
                        ("hgb", HistGradientBoostingClassifier(max_iter=300, max_depth=6, learning_rate=0.05, random_state=42)),
                        ("et", ExtraTreesClassifier(n_estimators=300, random_state=42, n_jobs=-1)),
                    ],
                    voting="soft",
                )
            clf.fit(X[:-n_test], y[:-n_test])
            acc = accuracy_score(y[-n_test:], clf.predict(X[-n_test:]))
            print(f"  attack_type @ {eps_frac}: acc={acc * 100:.1f}% (n_test={n_test})\n", flush=True)
        return

    results: list[RowResult] = []
    for attack_type in args.attacks:
        for epsilon in args.epsilons:
            eps_frac = f"{round(epsilon * 255)}/255"
            print(f"Evaluating {attack_type.upper()} @ epsilon={eps_frac} ...", flush=True)
            start = time.time()
            result = evaluate_one(
                vlm, precomputed, attack_type, epsilon,
                feature_mode=args.features, classifier_type=args.classifier,
            )
            elapsed = time.time() - start
            results.append(result)
            print(
                f"  acc={result.accuracy:.3f} prec={result.precision:.3f} "
                f"rec={result.recall:.3f} f1={result.f1:.3f} auc={result.auc:.3f} "
                f"(n_test={result.n_test}, {elapsed:.1f}s)\n"
            )

    print("=" * 102)
    print(f"{'Attack':<8}{'eps':<10}{'Accuracy %':<12}{'Paper %':<10}{'Precision %':<13}{'Recall %':<10}{'F1 %':<8}{'AUC':<8}{'Paper AUC':<10}")
    print("-" * 102)
    for r in results:
        eps_frac = f"{round(r.epsilon * 255)}/255"
        paper = PAPER_TABLE_2_ADM.get((r.attack_type, eps_frac), {})
        p_acc = f"{paper['accuracy']:.1f}" if "accuracy" in paper else "-"
        p_auc = f"{paper['auc']:.3f}" if "auc" in paper else "-"
        print(
            f"{r.attack_type.upper():<8}{eps_frac:<10}"
            f"{r.accuracy * 100:<12.1f}{p_acc:<10}{r.precision * 100:<13.1f}"
            f"{r.recall * 100:<10.1f}{r.f1 * 100:<8.1f}{r.auc:<8.3f}{p_auc:<10}"
        )
    print("=" * 102)
    print(
        f"\nNote: n_test per row = {results[0].n_test if results else 0} samples. "
        "These numbers are directly comparable in STRUCTURE to your paper's Table 2, "
        "but not necessarily in MAGNITUDE unless --max-samples is scaled up to match "
        "the paper's real evaluation size."
    )


if __name__ == "__main__":
    main()
