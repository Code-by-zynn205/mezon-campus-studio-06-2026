"""
ShrimpChain V6 — Real-World 2-Class High-Accuracy Colab T4 Training Script
Classes:
  0: commercial_shrimp (Conveyor belt shrimp: top-down 90 deg + oblique 25-48 deg perspective,
     raw translucent grey Vannamei + cooked orange + dark wet tiger, dense overlap, gloved-hand & pipe occlusion)
  1: seed_shrimp (Static white/cream/indoor nursery tray Post-Larvae 8-40px, high density 55-210 PL)
Hard Negatives:
  Real factory wire gratings, stainless side-rails, rollers, pipes, red plastic crates, bubbles & water glare.
"""

import base64
import glob
import math
import os
import random
import shutil
import subprocess
import time
from pathlib import Path

import cv2
import numpy as np
import yaml

HARD_NEG_B64 = [
    (
        "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAkGBwgHBgkIBwgKCgkLDRYPDQwMDRsUFRAW"
        "IB0iIiAdHx8kKDQsJCYxJx8fLT0tMTU3Ojo6Iys/RD84QzQ5Ojf/2wBDAQoKCg0MDRoP"
        "Dxo3JR8lNzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3"
        "Nzc3Nzf/wAARCABYAFgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQF"
        "BgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEI"
        "I0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNk"
        "ZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLD"
        "xMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEB"
        "AQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJB"
        "UQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZH"
        "SElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaan"
        "qKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oA"
        "DAMBAAIRAxEAPwDyIuRyeQDXRW13aarIQymEhAQD61gXEYEZqJDLEQUUkY6ipYjp0VYM"
        "rnI9aRmyeKwRdTR4YlvxrRhuA6Ag4PU1LQMuGq8rhAxPYU5JdyknjFVNSk2W8hz2pWGj"
        "Dkk812Y9zTFBRgexqEMQeKswZkO3BOe1WApNNzU7QFTggiojE2eBQB0Xw+kKeJIlz9+N"
        "l/SisvQrptN1i2unBCo4z9O9FMlksq7oW47Ve0+yX7NGxOSyA1butIuY2wIyQ3ArStNJ"
        "uooUWaFlYDkVIXMO7tTGuRjZ34zVP7NMw3xMv0ArsBpkh6xnFSR6IW5ENArnELPImY5R"
        "wetNvbhDEPlDA9jXdy+FPtScx4b1AqiPBgSKSO7UjJykg7U7BdHBpdNGcxwwj6pmrI13"
        "UtuxJwqHqqoB/StLV/DM9hlmBKfwuBkH/CsCSNo22kYIplXOls5UuLdCVG4jnjvTpLKR"
        "hmKNfxFY+n3bWzBhjA6g9DXdeH7zSdS2xXEgtpjwNx+VvxpCehyc9k4ASQ5J9BRXrUfh"
        "WDhioYHoaKWpPMjc/sSFgN0YP1qQ6coUB0BA74rdCj1UfjQ3lgfMwIPHHNVYzuzFXS4G"
        "A+RfyqQaXEv3UH5VPbMyXktq4LIBvib27qfcVeDBfvIQPUmmBnx2Cr/CMfSntYRMpUxg"
        "g9sVbeeNf+WkQ9mamG8iXpIuf9lCaAOfv/D3DtAgdD96FxkH6V5/rnhC3uFmmtCInTJa"
        "F+MY64r1m41OErgGQn04GP1rgtf1CCDVZYZWKG5iLKW7kcEUmVG55BJAhdhC+QOtJFI8"
        "DDBNW2kiWcp/ET97FEsaMOopGp1Hhfxxf6YVhZhNbD/llIeB9D2orkFj2Hg0UXFyo+mG"
        "uZQoLLCn+8AP5mq734VdpvUHrt9fwFc611EMnbK35LTDe8cRL/wJiaXMRymtdanGtzaK"
        "0zSKxZehB6U4ajbAfLHKzHruYD/GuYurh3ubc7VGxicqPaphc3J+4z/gKXMUkdBJqLEA"
        "LbZHuzH+WKga9l6+XDF7lRx+ZNYxW5c/MHJPqaDazsemPqaOYOU0Z9RlAybwKe4QgfyF"
        "edeO52n1Ky/eFyAxyT64rthYOR88ij2HNcZ46sY7OeG4V3cFcHI6GjmuNKxyk9ooG4yK"
        "D7mq4V4iA2eaksZGlvY0lO5S3INdrBpVpqFu8cyYbHyOvVTRzWZRyVrbNcSIsfLMwAHv"
        "RWjdaZeaPOHIJQNlJB0NFUmSz0DTpGurcSueSSOKupGmeQDWTosyx2IDEDBPU1ZbUraL"
        "/WXES/VxWWoGtGiKOFX8qkzjvXOP4n02E/NdKf8AdBNVpvGmmjOzznx3VKLMDqyw6k81"
        "G0gPU1w9x44U/wCos5D/AL7YqoPFmo3MgSOKGPPc5NFgO+aUA8GuK+IepW81itrGxMqy"
        "DcMVTu9R1Z0J+1bOP4cCucuUuJ3LXErOxPJY5ppWGU7KQLdxseADya7jSNZtLaOT7TMq"
        "5Hyg965WBI4x82M1HKEzlaGk2Udpc+K9K8lo3LTqRyuziiuFdRyaKoVjX8yZlw8r/TNQ"
        "si5+Y5+tFFAhdkZFNOxeAKKKQDC4A6UqSkHK8UUUAxXmlcY5pmJCOVP40UUhjRC7sB0z"
        "U39nsCN8gx7UUUrjHyafGkTN5hJAzRRRTQj/2Q=="
    ),
    (
        "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAkGBwgHBgkIBwgKCgkLDRYPDQwMDRsUFRAW"
        "IB0iIiAdHx8kKDQsJCYxJx8fLT0tMTU3Ojo6Iys/RD84QzQ5Ojf/2wBDAQoKCg0MDRoP"
        "Dxo3JR8lNzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3"
        "Nzc3Nzf/wAARCABYAFgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQF"
        "BgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEI"
        "I0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNk"
        "ZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLD"
        "xMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEB"
        "AQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJB"
        "UQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZH"
        "SElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaan"
        "qKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oA"
        "DAMBAAIRAxEAPwCgIrb7PuVlkRVAx0JhY8Hr1U0skoUsZJIkYECQ4+6+PklHsRwah82C"
        "AlY4YSkPTLZ3wt16n3/WpnuVgBBWCURAbsRLmWA4II47f56VXMxWIUYmU+WEU7igQ8BX"
        "7xn/AGT1HvWrpl6t3CbW7O7IIUtyWA6g/wC0P161mz37COaOXyCAAz7YgDJERw68dv8A"
        "PQ1XSaaN2aOfbld0pjbl17SD3Hf/APXT5mKw7WNMj08mQOwRj8pJLD6e1YcxkgcTwkA9"
        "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"
    ),
    (
        "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAkGBwgHBgkIBwgKCgkLDRYPDQwMDRsUFRAW"
        "IB0iIiAdHx8kKDQsJCYxJx8fLT0tMTU3Ojo6Iys/RD84QzQ5Ojf/2wBDAQoKCg0MDRoP"
        "Dxo3JR8lNzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3"
        "Nzc3Nzf/wAARCABYAFgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQF"
        "BgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEI"
        "I0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNk"
        "ZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLD"
        "xMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEB"
        "AQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJB"
        "UQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZH"
        "SElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaan"
        "qKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oA"
        "DAMBAAIRAxEAPwDsfF+sHUrsadZtmCM/vGH8Tf4CuVvdcs7e6GmwMXmXhlUE5PpmpLyZ"
        "dKs2kDhp3yFbPA9TzWLpZjmkkm3q7jjIOcVM2XGN9TSG5iWc5duTUd7dJY2rzMMkcKvd"
        "j2FSA81zl9rzJqeI0ieKNTjzBkfXHrSJ3NnQbfzFee7eclD5kp8z92WPO0DFTTSXVy0+"
        "+eQQzDBiBwAvpWTZa9NdWrIIIliDfPlSNx/A8UmkTzTvdyyXh2hiIYgnGfqcnA4pJ2Bm"
        "bfaLfm7Jhgh+znsuCf171h3PkpI0WZFEZwy46muwu7u+t4GLGCRj8q7VIOfXrXMRwLJN"
        "hlOFOWJ/ib/CqAy5GyQHDLu5Cg5dh7DsK0beNYodgZYXIzt64+vqas2VvBIFuJmxJ/EW"
        "/wDrgVUuFcuzIAwY/wB4ZxQ2luGrBLYsTi7i/PFFIsERTJDg+nl5/rRRzoVjQm8QXWp3"
        "e1nklVj8sbjeAPTBrUsrp7RMJbIo7gRlf5Vn6RpZsd0kpDStxkdAK2EZY4muJz+7j7Z+"
        "8fSqqNXtEI36kGs62tvpm4qVeQkYzz9K49LtZpsAO0jnj3NSarfPfXTSFztydoq1oIe6"
        "vSrqrRxpydgGD25A61GyKNjH2a1it4xl2+X8T1NX7aNbeJVX0wKje3jbbuTO3ocnioNS"
        "vVs4Q0nLPkKAf1qUguZ/iCZJnVWPyp90+/f/AArKMxEiuGTauOGdzT0uBe3O5nCADAGM"
        "4FWDbM6nbJH/AMCUD+tWFmVLu4edVSNT5SjOQPvHuarCSVVGYQfqDV4WciLg3Ct7Dimv"
        "A4+9In4sDUu4WKfmu/VCnstFWDGAPvqfwFFO77B8z0COwjlJ2yMoHdgP8a5zxFM86C3t"
        "mCxLxk9Gre1zU4LCFLaQ4eT/AFm08hfQe5rk7w6fczbdKju/OY95QR/KmJGY1nLjjB+n"
        "NdFoFslpZAM6ebKdzfMM+wqpBaSocSTSO46ndwKvxWs79HYD/aNJ6jL+WJwqk+9ctrj3"
        "Et47yRSLEh2ISvGP/r108Fn86rwzHvsFVtThW+HkJNtjU8nGdxpoRyAZh93Ip25iOSfz"
        "ro49CtQBulkb6YFTpotgOoc/VqAucrk0o3GuqbR9MA+YMP8AgdVp9L0xFJWRx9ZBj+VI"
        "dzn+O5I/Cirk9tarJ+7u12npnk0UBcZa2mq+Jb1zDHJMxO53A+VfqeldTaeHrmwh8uOI"
        "oT998jc1d1pFjPpOnx2FrZ2scaHLMrHLn1J71fWKZvvxR/8AATVWbJucFBp0kfAiJPqQ"
        "atx2coOBExP+7mu1W1Ab7i5NV9YvYNCsJLyUL5gGIl9T601EVzhfEl1HpFr9mVlF3KPn"
        "LHG0Ht7GuKCxtKZJ4QxPXZN/jim63rMmp3TSsOAxIJ6knqazYVa4mAPKg5NKTSKsdHa3"
        "GnpxsmT/AHmYirvn2G3JCnjuTWVGTGNgA565GaZkMxx/D2rl9v5GnJ5mk1zp6nIiXPrt"
        "b/CoZ9QsyCDEpHuP8az85z3pmfl6mqVZPoLkGT3flyb7VFjAPDminFQVHyqfXiiq9tEX"
        "Iz6futNtyxaNSp9jVB7MKfunFbG/NKyxlS7kBVGSTXUrmVjDmWCyt5Lq54jQevU+leIe"
        "PvEk2qXZVWwgOFUdAK7P4k+J1mZrS1YiJDg4/wA9a8hu5C0jNnJPrRJ2VikrFdmrWsbf"
        "yoxnr95vr2H4Vn2EXmThj0TnHqe1brQvHGNytjrnHWuStOysjSCuyHJGWz9KYCdpJ71M"
        "4xhcfpTJFAIWuM1I+ij35pH4XBHanSopbHpxSsMtjPeqQDCBkUU/aS4+tFID6iRA7bRm"
        "uS+IHiBNNsmtbdwHP3j6n/61FFeujlR4Rqd41xMxZs85Jz1NZU5Qg8Hd65oorJlM0tOi"
        "8qIEjn7xz+laRvriSMxPJ+7AyRtGfzxmiiuGpJ8xtFKxUViXyeg5NCuS+T255oorMpiK"
        "d0gJA9aBguCB+IoooAFI8wck89KKKKAP/9k="
    ),
    (
        "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAkGBwgHBgkIBwgKCgkLDRYPDQwMDRsUFRAW"
        "IB0iIiAdHx8kKDQsJCYxJx8fLT0tMTU3Ojo6Iys/RD84QzQ5Ojf/2wBDAQoKCg0MDRoP"
        "Dxo3JR8lNzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3"
        "Nzc3Nzf/wAARCABYAFgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQF"
        "BgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEI"
        "I0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNk"
        "ZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLD"
        "xMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEB"
        "AQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJB"
        "UQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZH"
        "SElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaan"
        "qKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oA"
        "DAMBAAIRAxEAPwDkcPGcMrKPcVNbW895MkFrE8srnCogyTXQWhkt1yWLex5rW0zXm0yY"
        "yQRQK7DBYRAE/jWlDPYU6ahy7HdX4Yqt80Zpmr4X0SLw5ah78ol9Py2RnC/3c12Onolw"
        "Q4wUHf1rk7XxRYzzpLf2iSOv3Tk4H4Guig8UaXKuxG8k+hXj9K+ZxGEpYnFvEznfyNFg"
        "8RQpqnyfcauoeS8YSR9oFcbrutR6VcBZH8yOTowIyOvUenNSatdX90S1mFlT/pm4J/LO"
        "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"
        "EwG4cioSVP3l5oortR87azHxOv3TxRRRVoln/9k="
    ),
]


def ensure_deps_and_repo(work_dir="/content"):
    try:
        import ultralytics  # noqa: F401
    except ImportError:
        subprocess.run(["pip", "install", "-q", "ultralytics", "opencv-python-headless"], check=True)

    repo_dir = os.path.join(work_dir, "Shrimp-Counting-Project")
    if not os.path.exists(repo_dir):
        subprocess.run(
            ["git", "clone", "--depth", "1", "https://github.com/nmpstony/Shrimp-Counting-Project.git", repo_dir],
            check=True,
        )
    return repo_dir


def decode_hard_neg_patches():
    patches = []
    for b64_str in HARD_NEG_B64:
        buf = np.frombuffer(base64.b64decode(b64_str), dtype=np.uint8)
        img = cv2.imdecode(buf, cv2.IMREAD_COLOR)
        if img is not None:
            patches.append(img)
    return patches


def extract_base_cutouts(raw_dir):
    raw_paths = sorted(glob.glob(os.path.join(raw_dir, "*.jpg")))
    cutouts = []
    for p in raw_paths:
        img = cv2.imread(p)
        if img is None:
            continue
        h, w = img.shape[:2]
        sc = 320.0 / max(h, w)
        small = cv2.resize(img, (max(16, int(w * sc)), max(16, int(h * sc))), interpolation=cv2.INTER_AREA)
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        blur = cv2.GaussianBlur(gray, (5, 5), 0)
        _, otsu = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
        gc_mask = np.where(otsu > 0, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8)
        gc_mask[:6, :] = cv2.GC_BGD
        gc_mask[-6:, :] = cv2.GC_BGD
        gc_mask[:, :6] = cv2.GC_BGD
        gc_mask[:, -6:] = cv2.GC_BGD
        bgd = np.zeros((1, 65), np.float64)
        fgd = np.zeros((1, 65), np.float64)
        cv2.grabCut(small, gc_mask, None, bgd, fgd, 2, cv2.GC_INIT_WITH_MASK)
        mask = np.where((gc_mask == cv2.GC_FGD) | (gc_mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
        nl, lbl, st, _ = cv2.connectedComponentsWithStats(mask)
        if nl > 1:
            best = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
            mask = (lbl == best).astype(np.uint8) * 255
        ys, xs = np.where(mask > 0)
        if len(xs) < 30:
            continue
        x1, x2 = max(0, int(xs.min()) - 2), min(small.shape[1], int(xs.max()) + 3)
        y1, y2 = max(0, int(ys.min()) - 2), min(small.shape[0], int(ys.max()) + 3)
        rgba = cv2.cvtColor(small[y1:y2, x1:x2], cv2.COLOR_BGR2BGRA)
        rgba[:, :, 3] = cv2.GaussianBlur(mask[y1:y2, x1:x2], (3, 3), 0)
        # Pre-downscale <= 220px for blazing fast dataset generation
        ch, cw = rgba.shape[:2]
        if max(ch, cw) > 220:
            s2 = 220.0 / max(ch, cw)
            rgba = cv2.resize(rgba, (int(cw * s2), int(ch * s2)), interpolation=cv2.INTER_AREA)
        cutouts.append(rgba)
    return cutouts


def morph_shrimp_color(rgba, style, rng):
    out = rgba.copy()
    bgr = out[:, :, :3].astype(np.float32)
    gray = cv2.cvtColor(out[:, :, :3], cv2.COLOR_BGR2GRAY).astype(np.float32)[:, :, None]
    if style == "raw_grey":
        # Tôm thẻ tươi nguyên liệu màu xám bạc / hơi bán trong suốt trên băng tải nhà máy
        tint = np.array([rng.uniform(0.96, 1.06), rng.uniform(0.97, 1.05), rng.uniform(0.88, 0.96)], dtype=np.float32)
        mixed = (0.78 * gray + 0.22 * bgr) * tint * rng.uniform(0.78, 1.12)
        out[:, :, :3] = np.clip(mixed, 0, 255).astype(np.uint8)
        out[:, :, 3] = np.clip(out[:, :, 3].astype(np.float32) * rng.uniform(0.82, 0.98), 0, 255).astype(np.uint8)
    elif style == "cooked_orange":
        # Tôm chín / chần màu cam đỏ trên băng tải Carsoe / Zolim
        base_g = gray / 255.0
        b_ch = np.clip(base_g * rng.uniform(55, 95), 0, 255)
        g_ch = np.clip(base_g * rng.uniform(115, 165), 0, 255)
        r_ch = np.clip(base_g * rng.uniform(210, 255) + 18, 0, 255)
        out[:, :, :3] = np.concatenate([b_ch, g_ch, r_ch], axis=2).astype(np.uint8)
    elif style == "dark_pond":
        # Tôm sú / tôm thẻ sẫm màu bóng ướt
        tint = np.array([rng.uniform(0.75, 0.95), rng.uniform(0.68, 0.85), rng.uniform(0.58, 0.76)], dtype=np.float32)
        out[:, :, :3] = np.clip((0.55 * gray + 0.45 * bgr) * tint * rng.uniform(0.52, 0.78), 0, 255).astype(np.uint8)
    else:
        out[:, :, :3] = np.clip(bgr * rng.uniform(0.85, 1.15), 0, 255).astype(np.uint8)
    return out


def bend_posture(rgba, rng):
    h, w = rgba.shape[:2]
    pad = max(5, int(0.26 * max(h, w)))
    padded = cv2.copyMakeBorder(rgba, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0))
    ph, pw = padded.shape[:2]
    yy, xx = np.meshgrid(np.arange(ph, dtype=np.float32), np.arange(pw, dtype=np.float32), indexing="ij")
    amp = (-1.0 if rng.random() < 0.5 else 1.0) * rng.uniform(0.08, 0.24) * max(h, w)
    if w >= h:
        u = np.clip((xx - pw * 0.5) / max(1.0, w * 0.5), -1.2, 1.2)
        map_x, map_y = xx, yy - amp * (1.0 - u * u)
    else:
        v = np.clip((yy - ph * 0.5) / max(1.0, h * 0.5), -1.2, 1.2)
        map_x, map_y = xx - amp * (1.0 - v * v), yy
    warped = cv2.remap(padded, map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
    ys, xs = np.where(warped[:, :, 3] > 20)
    if len(xs) > 0:
        warped = warped[int(ys.min()):int(ys.max()) + 1, int(xs.min()):int(xs.max()) + 1]
    return warped


def rotate_rgba(rgba, angle):
    h, w = rgba.shape[:2]
    M = cv2.getRotationMatrix2D((w * 0.5, h * 0.5), angle, 1.0)
    c, s = abs(M[0, 0]), abs(M[0, 1])
    nw, nh = int(h * s + w * c), int(h * c + w * s)
    M[0, 2] += nw * 0.5 - w * 0.5
    M[1, 2] += nh * 0.5 - h * 0.5
    rot = cv2.warpAffine(rgba, M, (nw, nh), borderValue=(0, 0, 0, 0))
    ys, xs = np.where(rot[:, :, 3] > 20)
    if len(xs) > 0:
        rot = rot[int(ys.min()):int(ys.max()) + 1, int(xs.min()):int(xs.max()) + 1]
    return rot


def draw_industrial_side_structures(img, hard_negs, rng, belt_x1, belt_x2):
    """Vẽ thanh chắn inox, lưới sắt, con lăn, sọt nhựa ở 2 bên mép ngoài băng chuyền (KHÔNG gán nhãn)."""
    h, w = img.shape[:2]
    if belt_x1 > 30 and hard_negs:
        patch = cv2.resize(rng.choice(hard_negs), (belt_x1, h))
        img[:, :belt_x1] = patch
        # Thanh ray inox/nhựa đen phân cách mép băng tải
        rail_col = rng.choice([(45, 48, 52), (165, 172, 178), (195, 200, 205)])
        cv2.rectangle(img, (max(0, belt_x1 - rng.randint(10, 24)), 0), (belt_x1 + 4, h), rail_col, -1)
    if belt_x2 < w - 30 and hard_negs:
        patch = cv2.resize(rng.choice(hard_negs), (w - belt_x2, h))
        img[:, belt_x2:] = patch
        rail_col = rng.choice([(42, 45, 48), (160, 168, 175), (35, 70, 215)])
        cv2.rectangle(img, (belt_x2 - 4, 0), (min(w, belt_x2 + rng.randint(10, 26)), h), rail_col, -1)


def create_conveyor_canvas(w, h, real_bgs, hard_negs, rng):
    belt_style = rng.choice(["blue_modular", "white_flat", "aqua_wet_flume", "white_flighted", "real_bg"])
    narrow_corridor = rng.random() < 0.48
    bx1 = rng.randint(110, 240) if narrow_corridor else 0
    bx2 = w - rng.randint(110, 240) if narrow_corridor else w

    if belt_style == "real_bg" and real_bgs:
        bg = cv2.resize(rng.choice(real_bgs), (w, h))
    elif belt_style == "blue_modular":
        bg = np.full((h, w, 3), rng.choice([(175, 92, 24), (190, 110, 34), (155, 78, 20)]), dtype=np.uint8)
        # Mắt lưới nhựa xanh băng tải Zolim
        step = rng.randint(14, 24)
        for yy in range(0, h, step):
            cv2.line(bg, (bx1, yy), (bx2, yy), (130, 62, 14), 1)
        for xx in range(bx1, bx2, step):
            cv2.line(bg, (xx, 0), (xx, h), (135, 68, 16), 1)
    elif belt_style == "white_flat":
        val = rng.randint(208, 242)
        bg = np.full((h, w, 3), (val, val + 2, val - 2), dtype=np.uint8)
        for xx in range(bx1, bx2, rng.randint(16, 28)):
            cv2.line(bg, (xx, 0), (xx, h), (val - 12, val - 10, val - 12), 1)
    elif belt_style == "aqua_wet_flume":
        bg = np.full((h, w, 3), rng.choice([(205, 178, 82), (195, 165, 68), (212, 190, 98)]), dtype=np.uint8)
        # Lóa đèn huỳnh quang phản chiếu trên băng tải ướt Intralox
        gx = rng.randint(bx1 + 30, max(bx1 + 40, bx2 - 60))
        overlay = bg.copy()
        cv2.rectangle(overlay, (gx, 0), (min(bx2, gx + rng.randint(50, 130)), h), (248, 248, 245), -1)
        cv2.addWeighted(overlay, rng.uniform(0.22, 0.45), bg, 0.68, 0, bg)
    else:
        val = rng.randint(215, 244)
        bg = np.full((h, w, 3), (val - 4, val, val + 3), dtype=np.uint8)
        # Gờ nâng ngang Carsoe
        for yy in range(rng.randint(15, 70), h, rng.randint(85, 135)):
            cv2.rectangle(bg, (bx1, yy), (bx2, min(h, yy + 10)), (val - 26, val - 22, val - 18), -1)

    draw_industrial_side_structures(bg, hard_negs, rng, bx1, bx2)
    return bg, bx1, bx2


def apply_perspective_to_image_and_ids(img, id_map, hard_negs, rng):
    h, w = img.shape[:2]
    src = np.float32([[0, 0], [w - 1, 0], [w - 1, h - 1], [0, h - 1]])
    top_inset = rng.uniform(0.10, 0.26) * w
    bot_shift = rng.uniform(-0.08, 0.08) * w
    dst = np.float32([
        [top_inset + bot_shift, rng.uniform(0.0, 0.06) * h],
        [w - 1 - top_inset + bot_shift, rng.uniform(0.0, 0.06) * h],
        [min(w - 1, w - 1 + bot_shift * 0.4), h - 1],
        [max(0, bot_shift * 0.4), h - 1],
    ])
    M = cv2.getPerspectiveTransform(src, dst)
    base_bg = cv2.resize(rng.choice(hard_negs), (w, h)) if hard_negs else np.full((h, w, 3), 55, np.uint8)
    warped_img = cv2.warpPerspective(img, M, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_TRANSPARENT, dst=base_bg.copy())
    warped_ids = cv2.warpPerspective(id_map.astype(np.float32), M, (w, h), flags=cv2.INTER_NEAREST, borderValue=0).astype(np.int32)
    return warped_img, warped_ids


def add_unlabeled_occluders_and_glare(img, id_map, rng):
    """Thêm ống thép chắn dọc, bàn tay đeo găng công nhân, bọt nước & đèn pha lóa (cập nhật id_map = 0 vùng bị che)."""
    h, w = img.shape[:2]
    # 22% xác suất có ống thép đen/inox chắn dọc băng chuyền (như Case 4 Carsoe)
    if rng.random() < 0.22:
        px = rng.randint(int(w * 0.28), int(w * 0.72))
        pw = rng.randint(24, 54)
        pcol = rng.choice([(28, 30, 32), (145, 150, 156)])
        cv2.rectangle(img, (px, 0), (px + pw, h), pcol, -1)
        id_map[:, px:px + pw] = 0

    # 24% xác suất có găng tay trắng/xanh của công nhân thò vào phân loại (như Case 5 Zolim)
    if rng.random() < 0.24:
        gx = rng.randint(40, w - 180)
        gy = rng.randint(60, h - 180)
        gcol = rng.choice([(228, 232, 230), (215, 145, 45), (95, 205, 225)])
        mask_g = np.zeros((h, w), dtype=np.uint8)
        cv2.ellipse(mask_g, (gx, gy), (rng.randint(75, 130), rng.randint(36, 58)), rng.uniform(-35, 35), 0, 360, 255, -1)
        img[mask_g > 0] = gcol
        id_map[mask_g > 0] = 0

    # Bọt khí & lóa đèn xưởng
    if rng.random() < 0.55:
        ov = img.copy()
        for _ in range(rng.randint(8, 28)):
            cv2.circle(ov, (rng.randint(15, w - 15), rng.randint(15, h - 15)), rng.randint(4, 15), (246, 246, 244), -1)
        cv2.addWeighted(ov, rng.uniform(0.25, 0.48), img, 0.65, 0, img)


def create_seed_tray_bg(w, h, rng):
    base_v = rng.randint(168, 245)
    bg = np.full((h, w, 3), (base_v - rng.randint(0, 8), base_v, min(255, base_v + rng.randint(0, 6))), dtype=np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    bg += np.sin(xx * 0.02 + yy * 0.02 + rng.uniform(0, 6.28))[:, :, None] * 3.0
    out = np.clip(bg, 0, 255).astype(np.uint8)
    # Viền thành khay lục giác / chữ nhật tối màu không gán nhãn
    if rng.random() < 0.65:
        m = rng.randint(18, 55)
        cv2.rectangle(out, (0, 0), (w, h), (125, 128, 132), m * 2)
    return out


def degrade_like_real_video(img, rng):
    out = img
    if rng.random() < 0.45:
        k = rng.choice([3, 5])
        kern = np.zeros((k, k), np.float32)
        if rng.random() < 0.5:
            kern[k // 2, :] = 1.0 / k
        else:
            kern[:, k // 2] = 1.0 / k
        out = cv2.filter2D(out, -1, kern)
    if rng.random() < 0.65:
        qual = rng.randint(48, 86)
        ok, buf = cv2.imencode(".jpg", out, [int(cv2.IMWRITE_JPEG_QUALITY), qual])
        if ok:
            out = cv2.imdecode(buf, cv2.IMREAD_COLOR)
    return out


def generate_v6_sample(mode, morph_bank, real_bgs, hard_negs, rng, img_size=960):
    w = h = img_size
    if mode == "hard_negative":
        if rng.random() < 0.65 and hard_negs:
            # Ghép 2x2 hoặc kéo giãn trực tiếp mẫu máy móc/lưới inox/con lăn nhà máy thật (0 nhãn!)
            if rng.random() < 0.5:
                img = cv2.resize(rng.choice(hard_negs), (w, h))
            else:
                r1 = np.hstack([cv2.resize(rng.choice(hard_negs), (w // 2, h // 2)) for _ in range(2)])
                r2 = np.hstack([cv2.resize(rng.choice(hard_negs), (w // 2, h // 2)) for _ in range(2)])
                img = np.vstack([r1, r2])
            # Vẽ thêm thanh ray & lưới sắt giả lập
            for x in range(rng.randint(30, 90), w, rng.randint(32, 68)):
                cv2.line(img, (x, 0), (x, h), (185, 190, 195), rng.randint(1, 3))
        else:
            img = create_seed_tray_bg(w, h, rng) if rng.random() < 0.4 else create_conveyor_canvas(w, h, real_bgs, hard_negs, rng)[0]
            for _ in range(rng.randint(12, 35)):
                cv2.circle(img, (rng.randint(20, w - 20), rng.randint(20, h - 20)), rng.randint(5, 18), (248, 248, 246), -1)
        return degrade_like_real_video(img, rng), []

    is_seed = (mode == "seed_tray")
    cls_id = 1 if is_seed else 0
    if is_seed:
        bg = create_seed_tray_bg(w, h, rng)
        bx1, bx2 = 55, w - 55
        total_n = rng.randint(60, 205)
    else:
        bg, bx1, bx2 = create_conveyor_canvas(w, h, real_bgs, hard_negs, rng)
        total_n = rng.randint(22, 54) if mode == "dense_conveyor" else rng.randint(6, 24)

    id_map = np.zeros((h, w), dtype=np.int32)
    orig_areas = {}
    shrimp_style = rng.choices(
        ["raw_grey", "cooked_orange", "dark_pond", "natural"],
        weights=[0.38, 0.30, 0.18, 0.14],
        k=1,
    )[0]
    pool = morph_bank["natural" if is_seed else shrimp_style]

    n_clusters = rng.randint(4, 8) if is_seed else rng.randint(2, 5)
    centers = [(rng.randint(bx1 + 45, max(bx1 + 55, bx2 - 45)), rng.randint(80, h - 80)) for _ in range(n_clusters)]
    mixed_fraud = (mode == "dense_conveyor" and rng.random() < 0.40)

    for idx in range(total_n):
        cut = pool[rng.randrange(len(pool))].copy()
        if is_seed:
            ch, cw = cut.shape[:2]
            if cw >= ch:
                cut = cv2.resize(cut, (max(8, int(cw * 1.3)), max(5, int(ch * 0.68))))
            else:
                cut = cv2.resize(cut, (max(5, int(cw * 0.68)), max(8, int(ch * 1.3))))
            cut[:, :, :3] = np.clip(cut[:, :, :3].astype(np.float32) * rng.uniform(0.36, 0.68), 0, 255).astype(np.uint8)
        elif rng.random() < 0.55:
            cut = bend_posture(cut, rng)

        shrimp = rotate_rgba(cut, rng.uniform(0, 360))
        if is_seed:
            tdiag = rng.uniform(10.0, 38.0)
            min_px, min_area, a_thr = 4, 6, 36
        elif mixed_fraud and idx % 3 == 0:
            tdiag = rng.uniform(36.0, 54.0)
            min_px, min_area, a_thr = 12, 42, 55
        else:
            tdiag = rng.uniform(62.0, 215.0)
            min_px, min_area, a_thr = 16, 55, 55

        cdiag = math.hypot(shrimp.shape[0], shrimp.shape[1])
        if cdiag <= 1.0:
            continue
        sc = tdiag / cdiag
        shrimp = cv2.resize(shrimp, (max(min_px, int(shrimp.shape[1] * sc)), max(min_px, int(shrimp.shape[0] * sc))))
        sh, sw = shrimp.shape[:2]
        avail_w = bx2 - bx1 - 12
        if sw >= avail_w or sh >= h - 20:
            continue

        if rng.random() < (0.50 if is_seed else 0.68):
            ccx, ccy = rng.choice(centers)
            spread = max(22.0, tdiag * rng.uniform(0.38, 0.88))
            x1 = int(np.clip(ccx + rng.uniform(-spread, spread) - sw * 0.5, bx1 + 4, bx2 - sw - 4))
            y1 = int(np.clip(ccy + rng.uniform(-spread, spread) - sh * 0.5, 8, h - sh - 8))
        else:
            x1 = rng.randint(bx1 + 4, max(bx1 + 5, bx2 - sw - 4))
            y1 = rng.randint(8, h - sh - 8)

        amask = shrimp[:, :, 3] > a_thr
        area0 = int(np.sum(amask))
        if area0 < min_area:
            continue

        sid = idx + 1
        alpha = shrimp[:, :, 3:4].astype(np.float32) / 255.0
        roi = bg[y1:y1 + sh, x1:x1 + sw].astype(np.float32)
        bg[y1:y1 + sh, x1:x1 + sw] = np.clip(alpha * shrimp[:, :, :3] + (1.0 - alpha) * roi, 0, 255).astype(np.uint8)
        id_map[y1:y1 + sh, x1:x1 + sw][amask] = sid
        orig_areas[sid] = area0

    if not is_seed and rng.random() < 0.52:
        bg, id_map = apply_perspective_to_image_and_ids(bg, id_map, hard_negs, rng)
    if not is_seed:
        add_unlabeled_occluders_and_glare(bg, id_map, rng)
        bg = degrade_like_real_video(bg, rng)

    # Extract tight visible boxes in single vectorized pass via findContours / bounding slices
    labels = []
    present_ids = np.unique(id_map)
    for sid in present_ids.tolist():
        if sid <= 0 or sid not in orig_areas:
            continue
        ys, xs = np.where(id_map == sid)
        vis_area = len(xs)
        # Sau phép phối cảnh, diện tích có thể co nhẹ ở đầu xa nên chuẩn hóa ngưỡng hợp lý
        if vis_area < max(6 if is_seed else 36, int(0.32 * orig_areas[sid])):
            continue
        x1, x2 = int(xs.min()), int(xs.max()) + 1
        y1, y2 = int(ys.min()), int(ys.max()) + 1
        bw_n = (x2 - x1) / float(w)
        bh_n = (y2 - y1) / float(h)
        if bw_n < 0.0035 or bh_n < 0.0035 or bw_n > 0.52 or bh_n > 0.52:
            continue
        cx_n = ((x1 + x2) * 0.5) / float(w)
        cy_n = ((y1 + y2) * 0.5) / float(h)
        labels.append(f"{cls_id} {cx_n:.6f} {cy_n:.6f} {bw_n:.6f} {bh_n:.6f}")

    return bg, labels


def build_dataset_and_train(work_dir="/content", total_images=1050, epochs=32, dry_run=False):
    t0 = time.time()
    repo_dir = ensure_deps_and_repo(work_dir)
    raw_dir = os.path.join(repo_dir, "Generate Synthetic Dataset", "images", "foreground_raw")
    bg_dir = os.path.join(repo_dir, "Generate Synthetic Dataset", "images", "backgrounds")

    base_cuts = extract_base_cutouts(raw_dir)
    real_bgs = [cv2.imread(p) for p in sorted(glob.glob(os.path.join(bg_dir, "*.jpg"))) if cv2.imread(p) is not None]
    hard_negs = decode_hard_neg_patches()

    rng = random.Random(20261205)
    morph_bank = {
        style: [morph_shrimp_color(c, style, rng) for c in base_cuts]
        for style in ("raw_grey", "cooked_orange", "dark_pond", "natural")
    }
    print(f"[+] Cutouts={len(base_cuts)}x4 styles | RealBGs={len(real_bgs)} | FactoryHardNegs={len(hard_negs)}")

    ds_dir = Path(work_dir) / "shrimp_v6_realworld_2class"
    if ds_dir.exists():
        shutil.rmtree(ds_dir)
    for sp in ("train", "val"):
        (ds_dir / "images" / sp).mkdir(parents=True, exist_ok=True)
        (ds_dir / "labels" / sp).mkdir(parents=True, exist_ok=True)

    modes = (
        ["conveyor_std"] * 34
        + ["dense_conveyor"] * 24
        + ["seed_tray"] * 27
        + ["hard_negative"] * 15
    )

    stats = {"train": 0, "val": 0, "cls0": 0, "cls1": 0, "neg": 0}
    for i in range(total_images):
        sp = "val" if (i % 7 == 0) else "train"
        mode = modes[i % len(modes)]
        img, lbls = generate_v6_sample(mode, morph_bank, real_bgs, hard_negs, rng, img_size=960)
        stem = f"v6_{mode}_{i:04d}"
        cv2.imwrite(str(ds_dir / "images" / sp / f"{stem}.jpg"), img, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
        (ds_dir / "labels" / sp / f"{stem}.txt").write_text("\n".join(lbls), encoding="utf-8")
        stats[sp] += 1
        if not lbls:
            stats["neg"] += 1
        for ln in lbls:
            if ln.startswith("0 "):
                stats["cls0"] += 1
            else:
                stats["cls1"] += 1
        if (i + 1) % 250 == 0:
            print(f"    Generated {i + 1}/{total_images} images ({time.time() - t0:.1f}s)...")

    yaml_path = ds_dir / "data.yaml"
    with open(yaml_path, "w", encoding="utf-8") as f:
        yaml.safe_dump(
            {
                "path": str(ds_dir),
                "train": "images/train",
                "val": "images/val",
                "nc": 2,
                "names": {0: "commercial_shrimp", 1: "seed_shrimp"},
            },
            f,
            sort_keys=False,
        )
    print(f"[+] Dataset V6 ready in {time.time() - t0:.1f}s: {stats}")
    if dry_run:
        return str(yaml_path)

    from ultralytics import YOLO

    model = YOLO("yolo11s.pt")
    results = model.train(
        data=str(yaml_path),
        epochs=epochs,
        imgsz=960,
        batch=12,
        workers=2,
        cache="ram",
        amp=True,
        cos_lr=True,
        mosaic=1.0,
        close_mosaic=8,
        mixup=0.10,
        degrees=180.0,
        scale=0.35,
        fliplr=0.5,
        flipud=0.5,
        hsv_h=0.02,
        hsv_s=0.45,
        hsv_v=0.35,
        project=os.path.join(work_dir, "runs_v6"),
        name="yolo11s_v6_realworld",
        exist_ok=True,
        plots=True,
    )

    best_pt = os.path.join(str(results.save_dir), "weights", "best.pt")
    out_pt = os.path.join(work_dir, "best_yolo11s_v6_realworld.pt")
    shutil.copy2(best_pt, out_pt)

    val_m = YOLO(out_pt).val(data=str(yaml_path), imgsz=960)
    print(
        f"[FINAL V6 METRICS] Precision={val_m.box.mp:.4f} | Recall={val_m.box.mr:.4f} | "
        f"mAP50={val_m.box.map50:.4f} | mAP50-95={val_m.box.map:.4f}"
    )

    # Verify zero false positives on pure hard-negative factory patches
    fp_total = 0
    v6_det = YOLO(out_pt)
    for hn in hard_negs:
        canvas = cv2.resize(hn, (960, 960))
        r = v6_det.predict(canvas, conf=0.25, imgsz=960, verbose=False)[0]
        fp_total += (0 if r.boxes is None else len(r.boxes))
    print(f"[HARD-NEGATIVE CHECK] False positives across {len(hard_negs)} factory rail/grating patches = {fp_total}")

    try:
        from google.colab import files
        files.download(out_pt)
    except Exception as e:
        print("Download note:", e)
    return out_pt


if __name__ == "__main__":
    build_dataset_and_train()
