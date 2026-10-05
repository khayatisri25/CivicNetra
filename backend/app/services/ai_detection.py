import os
from typing import Optional

from fastapi import HTTPException, UploadFile

MODEL_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "models", "best.pt")

# The trained CivicNetra model has exactly these classes.
CLASS_NAMES = {
    0: "Pothole",
    1: "Damaged Road",
    2: "Manhole",
    3: "Garbage",
}

_model = None


def get_model():
    global _model
    if _model is not None:
        return _model

    if not os.path.exists(MODEL_PATH):
        raise HTTPException(
            status_code=500,
            detail=(
                "YOLO model not found. Copy your Kaggle best.pt file to "
                f"{MODEL_PATH}"
            ),
        )

    try:
        from ultralytics import YOLO
        _model = YOLO(MODEL_PATH)
        return _model
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to load YOLO model: {exc}",
        )


async def detect_issue(file: UploadFile):
    """Run the trained YOLOv8 model on an uploaded image."""
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Please upload an image file.")

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded image is empty.")

    try:
        import numpy as np
        from PIL import Image
        from io import BytesIO

        image = Image.open(BytesIO(data)).convert("RGB")
        image_array = np.array(image)

        model = get_model()
        results = model.predict(
            source=image_array,
            conf=0.25,
            verbose=False,
            device="cpu",
        )

        result = results[0]
        if result.boxes is None or len(result.boxes) == 0:
            return {
                "detected": False,
                "issue_type": None,
                "confidence": 0,
                "description": "No supported civic road/public issue was detected. Please upload a clearer image.",
            }

        # Select the highest-confidence detection.
        best_index = int(result.boxes.conf.argmax().item())
        class_id = int(result.boxes.cls[best_index].item())
        confidence = float(result.boxes.conf[best_index].item())

        issue_type = CLASS_NAMES.get(class_id)
        if issue_type is None:
            # Fall back to the class name embedded in the trained model.
            names = getattr(result, "names", {}) or {}
            issue_type = str(names.get(class_id, f"Class {class_id}")).replace("_", " ")

        descriptions = {
            "Pothole": "A pothole has been detected on the road surface. It may create a safety risk for vehicles and requires repair.",
            "Damaged Road": "Damaged road surface has been detected. The affected section may require inspection and repair.",
            "Manhole": "A manhole-related road hazard has been detected. The location should be inspected for a damaged, missing, or unsafe manhole cover.",
            "Garbage": "Garbage or waste has been detected at this location. Cleanup is recommended to maintain public hygiene.",
        }

        return {
            "detected": True,
            "issue_type": issue_type,
            "confidence": round(confidence * 100, 2),
            "description": descriptions.get(
                issue_type,
                f"{issue_type} has been detected at the reported location.",
            ),
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Image analysis failed: {exc}",
        )
