from pathlib import Path

from pydantic import BaseModel
from sklearn.pipeline import Pipeline


class ExportedModel(BaseModel):
    features: list[str]
    classes: list[str]
    mean: list[float]
    scale: list[float]
    coef: list[list[float]]
    intercept: list[float]


def export_model(classifier: Pipeline, feature_names: list[str], model_path: Path) -> None:
    scaler = classifier.named_steps["scaler"]
    regression = classifier.named_steps["regression"]
    exported_model = ExportedModel(
        features=feature_names,
        classes=regression.classes_.tolist(),
        mean=scaler.mean_.tolist(),
        scale=scaler.scale_.tolist(),
        coef=regression.coef_.tolist(),
        intercept=regression.intercept_.tolist(),
    )
    model_path.parent.mkdir(parents=True, exist_ok=True)
    model_path.write_text(exported_model.model_dump_json(), encoding="utf-8")
