"""
TRACER Research Paper Benchmark Targets (Tables 2, 3, 4, and 5).

Single source of truth for the accuracy, attribution, and reconstruction benchmarks
reported in:
    "TRACER: Transformer-based Digital Forensics Framework for Recognizing and
    Rebuilding Adversarial Attacks in Vision Language Models"
"""
from __future__ import annotations

# Table 2: Detection Performance of ADM (CLIP ViT-B/32, MS COCO + Flickr30K)
PAPER_TABLE_2_ADM: dict[tuple[str, str], dict[str, float]] = {
    ("fgsm", "2/255"): {"accuracy": 94.2, "precision": 93.5, "recall": 95.1, "f1": 94.3, "auc": 0.962},
    ("fgsm", "4/255"): {"accuracy": 96.8, "precision": 96.1, "recall": 97.4, "f1": 96.7, "auc": 0.978},
    ("fgsm", "8/255"): {"accuracy": 98.5, "precision": 98.0, "recall": 98.9, "f1": 98.4, "auc": 0.991},
    ("pgd", "2/255"): {"accuracy": 95.6, "precision": 95.0, "recall": 96.2, "f1": 95.6, "auc": 0.970},
    ("pgd", "4/255"): {"accuracy": 97.9, "precision": 97.3, "recall": 98.5, "f1": 97.9, "auc": 0.986},
    ("pgd", "8/255"): {"accuracy": 99.1, "precision": 98.7, "recall": 99.5, "f1": 99.1, "auc": 0.995},
}

# Table 3: Attribution Performance of EAN (IoU higher is better, LE lower is better)
PAPER_TABLE_3_EAN: dict[tuple[str, str], dict[str, float]] = {
    ("fgsm", "2/255"): {"iou": 0.71, "le": 0.18},
    ("fgsm", "4/255"): {"iou": 0.78, "le": 0.14},
    ("fgsm", "8/255"): {"iou": 0.84, "le": 0.09},
    ("pgd", "2/255"): {"iou": 0.74, "le": 0.16},
    ("pgd", "4/255"): {"iou": 0.81, "le": 0.12},
    ("pgd", "8/255"): {"iou": 0.87, "le": 0.07},
}

# Table 4: Reconstruction Performance of ARM (PSNR/SSIM higher is better, LPIPS lower is better)
PAPER_TABLE_4_ARM: dict[tuple[str, str], dict[str, float]] = {
    ("fgsm", "2/255"): {"psnr": 32.8, "ssim": 0.94, "lpips": 0.081},
    ("fgsm", "4/255"): {"psnr": 30.5, "ssim": 0.91, "lpips": 0.102},
    ("fgsm", "8/255"): {"psnr": 28.1, "ssim": 0.88, "lpips": 0.129},
    ("pgd", "2/255"): {"psnr": 31.9, "ssim": 0.93, "lpips": 0.089},
    ("pgd", "4/255"): {"psnr": 29.7, "ssim": 0.90, "lpips": 0.110},
    ("pgd", "8/255"): {"psnr": 27.4, "ssim": 0.86, "lpips": 0.141},
}

# Table 5: Overall Comparison with Baseline Methods
PAPER_TABLE_5_SUMMARY: dict[str, float] = {
    "detection_accuracy": 97.9,
    "iou": 0.81,
    "psnr": 30.5,
}
