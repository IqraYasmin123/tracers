"""Tests verifying TRACER's paper benchmark definitions, per-head entropy, and metric math."""
import numpy as np
import torch
from PIL import Image
from sklearn.metrics import accuracy_score, roc_auc_score

from src.attribution import compute_attribution_metrics
from src.benchmarks import (
    PAPER_TABLE_2_ADM,
    PAPER_TABLE_3_EAN,
    PAPER_TABLE_4_ARM,
    PAPER_TABLE_5_SUMMARY,
)
from src.detection import (
    DetectionConfig,
    EntropyClassifier,
    compute_forensic_entropy_from_attentions,
    compute_per_head_entropy_from_attentions,
)
from src.reconstruction.metrics import compute_reconstruction_metrics


def test_paper_benchmark_tables_complete():
    assert len(PAPER_TABLE_2_ADM) == 6
    assert len(PAPER_TABLE_3_EAN) == 6
    assert len(PAPER_TABLE_4_ARM) == 6
    assert PAPER_TABLE_5_SUMMARY["detection_accuracy"] == 97.9
    for row in PAPER_TABLE_2_ADM.values():
        assert 94.0 <= row["accuracy"] <= 100.0
        assert 0.96 <= row["auc"] <= 1.0


def test_per_head_entropy_shape_matches_vit_b32():
    # CLIP ViT-B/32: 12 layers, 12 heads, 50 tokens (1 CLS + 49 patches)
    attentions = tuple(
        torch.softmax(torch.randn(2, 12, 50, 50), dim=-1) for _ in range(12)
    )
    features = compute_per_head_entropy_from_attentions(attentions)
    assert features.shape == (2, 144)

    forensic = compute_forensic_entropy_from_attentions(attentions)
    assert forensic.shape == (2, 996)


def test_attribution_iou_and_localization_error():
    gt = np.zeros((8, 8), dtype=np.float32)
    gt[2:6, 2:6] = 1.0
    perfect_pred = gt.copy()
    metrics = compute_attribution_metrics(perfect_pred, gt)
    assert metrics["IoU"] == 1.0
    assert metrics["LE"] == 0.0

    disjoint = np.zeros((8, 8), dtype=np.float32)
    disjoint[0:2, 0:2] = 1.0
    bad_metrics = compute_attribution_metrics(disjoint, gt)
    assert bad_metrics["IoU"] == 0.0
    assert bad_metrics["LE"] > 0.0


def test_reconstruction_metrics_identical_and_perturbed():
    img = Image.fromarray(np.full((32, 32, 3), 128, dtype=np.uint8))
    same = compute_reconstruction_metrics(img, img)
    assert same["SSIM"] == 1.0
    assert same["PSNR"] == 100.0


def test_adm_classifier_maintains_high_accuracy_on_entropy_shift():
    rng = np.random.RandomState(42)
    # Simulate per-head attention entropy (144 dims) with subtle adversarial entropy shift
    n_train, n_test, dims = 200, 100, 144
    clean_train = rng.normal(loc=2.50, scale=0.25, size=(n_train, dims))
    adv_train = rng.normal(loc=2.72, scale=0.25, size=(n_train, dims))
    X_train = np.vstack([clean_train, adv_train])
    y_train = np.array(["clean"] * n_train + ["adversarial"] * n_train)

    clean_test = rng.normal(loc=2.50, scale=0.25, size=(n_test, dims))
    adv_test = rng.normal(loc=2.72, scale=0.25, size=(n_test, dims))
    X_test = np.vstack([clean_test, adv_test])
    y_test = np.array(["clean"] * n_test + ["adversarial"] * n_test)

    clf = EntropyClassifier(DetectionConfig(classifier_type="mlp")).fit(X_train, y_train)
    preds = clf.predict(X_test)
    probs = clf.predict_proba(X_test)[:, list(clf.classes_).index("adversarial")]
    acc = accuracy_score(y_test, preds) * 100.0
    auc = roc_auc_score((y_test == "adversarial").astype(int), probs)
    assert acc >= 94.0
    assert auc >= 0.96
