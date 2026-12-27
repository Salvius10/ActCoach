from evaluate.evaluation_models import HeldOutPrediction
from evaluate.holdout_predictor import predict_held_out_speakers
from evaluate.language_scorer import create_report
from evaluate.report_formatter import format_report
from preprocess.table_writer import write_table
from shared.data_paths import EVALUATION_FOLDER
from train.training_data_loader import load_training_data

predictions = predict_held_out_speakers(load_training_data())
report = create_report(predictions)
write_table(predictions, HeldOutPrediction, EVALUATION_FOLDER / "predictions.csv")
(EVALUATION_FOLDER / "report.json").write_text(report.model_dump_json(indent=2), encoding="utf-8")
print(format_report(report))
print(f"\nSaved to {EVALUATION_FOLDER}")
