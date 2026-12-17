import os
from datetime import datetime

import joblib
import numpy as np
import pandas as pd
from flask import Flask, jsonify, render_template, request
from flask_cors import CORS

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIR = os.path.join(BASE_DIR, "..", "frontend")

app = Flask(
    __name__,
    template_folder=FRONTEND_DIR,
    static_folder=FRONTEND_DIR,
    static_url_path="/static"
)
CORS(app)

MODEL_PATH = os.path.join(BASE_DIR, "best_model_frp.pkl")
METADATA_PATH = os.path.join(BASE_DIR, "frp_metadata.pkl")


EMPTY_LABELS = {"Peat": "Bukan gambut", "Region": "Di luar wilayah fokus"}
ISLAND_NAMES = {1000000: "Sumatra", 2000000: "Kalimantan", 3000000: "Sulawesi", 4000000: "Papua"}


def display_value(column, value):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return value
    if column == "Peat" and number == 1:
        return "Gambut"
    if column == "Island" and int(number) in ISLAND_NAMES:
        return ISLAND_NAMES[int(number)]
    return value


def load_artifact(path, description):
    if not os.path.isfile(path):
        raise FileNotFoundError(
            f"{description} tidak ditemukan: {path}. "
            "Jalankan sel ekspor di notebook lalu pindahkan file hasilnya ke folder backend."
        )
    return joblib.load(path)


metadata = load_artifact(METADATA_PATH, "Metadata model")
BEST_MODEL = metadata["best_model"]

MODEL_FILES = {
    "KNN": "model_knn.pkl",
    "Random Forest": "model_random_forest.pkl",
    "XGBoost": "model_xgboost.pkl",
}
MODELS = {}
for _name, _file in MODEL_FILES.items():
    if _file and os.path.isfile(os.path.join(BASE_DIR, _file)):
        MODELS[_name] = joblib.load(os.path.join(BASE_DIR, _file))
if BEST_MODEL not in MODELS:
    MODELS[BEST_MODEL] = load_artifact(MODEL_PATH, "Model klasifikasi")
MODEL_NAMES = sorted(MODELS)

FEATURES = metadata["features"]
CATEGORICAL = [c for c in metadata["categorical_features"] if c in FEATURES]
CLASS_ORDER = metadata["class_order"]
OPTIONS = metadata["options"]
DTYPES = metadata.get("dtypes", {})
LOOKUP = {c: {str(v): v for v in OPTIONS[c]} for c in CATEGORICAL}

LON_MIN, LON_MAX = 94.0, 142.0
LAT_MIN, LAT_MAX = -12.0, 7.0


class InputError(ValueError):
    pass


def read_number(payload, key, label, low, high):
    try:
        value = float(payload.get(key))
    except (TypeError, ValueError):
        raise InputError(f"{label} harus berupa angka.")
    if not low <= value <= high:
        raise InputError(f"{label} harus berada di antara {low} dan {high}.")
    return value


def build_row(payload):
    try:
        tanggal = datetime.strptime(str(payload.get("tanggal", "")), "%Y-%m-%d")
    except ValueError:
        raise InputError("Tanggal tidak valid.")

    longitude = read_number(payload, "longitude", "Bujur", LON_MIN, LON_MAX)
    latitude = read_number(payload, "latitude", "Lintang", LAT_MIN, LAT_MAX)

    row = {}
    recap = {
        "Tanggal terdeteksi": tanggal.strftime("%d-%m-%Y"),
        "Bulan": tanggal.month,
        "Hari ke- dalam tahun": tanggal.timetuple().tm_yday,
        "Koordinat (bujur, lintang)": f"{longitude:.4f}, {latitude:.4f}"
    }

    for column in FEATURES:
        if column == "POINT_X":
            row[column] = longitude
        elif column == "POINT_Y":
            row[column] = latitude
        elif column == "MIN_acq_mnt":
            row[column] = tanggal.month
        elif column == "MIN_yday":
            row[column] = tanggal.timetuple().tm_yday
        elif column in CATEGORICAL:
            chosen = str(payload.get(column, "")).strip()
            if chosen == "":
                row[column] = np.nan
                recap[column] = EMPTY_LABELS.get(column, "Tidak diketahui")
            elif chosen in LOOKUP[column]:
                row[column] = LOOKUP[column][chosen]
                recap[column] = display_value(column, chosen)
            else:
                raise InputError(f"Nilai {column} tidak dikenali: {chosen}")
        else:
            row[column] = np.nan

    frame = pd.DataFrame([row], columns=FEATURES)
    for column in FEATURES:
        dtype = DTYPES.get(column)
        if dtype in {"object", "float64", "float32"}:
            try:
                frame[column] = frame[column].astype(dtype)
            except (TypeError, ValueError):
                pass
    return frame, recap


def class_name(raw, name):
    if name == "XGBoost":
        return CLASS_ORDER[int(raw)]
    return str(raw)


def run_model(name, frame):
    chosen = MODELS[name]
    prediction = class_name(chosen.predict(frame)[0], name)
    probabilities = None
    if hasattr(chosen, "predict_proba"):
        values = chosen.predict_proba(frame)[0]
        labels = CLASS_ORDER if name == "XGBoost" else [str(c) for c in chosen.classes_]
        probabilities = {label: float(p) for label, p in zip(labels, values)}
    return prediction, probabilities


@app.route("/", methods=["GET"])
def home():
    return render_template("index.html")


@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "application": "FRP Days",
        "model": BEST_MODEL,
        "features": FEATURES
    })


@app.route("/options", methods=["GET"])
def options():
    return jsonify({
        "features": FEATURES,
        "categorical": CATEGORICAL,
        "options": {c: [str(v) for v in OPTIONS[c]] for c in CATEGORICAL},
        "class_order": CLASS_ORDER,
        "q_low": metadata.get("q_low"),
        "q_high": metadata.get("q_high"),
        "best_model": BEST_MODEL,
        "models": MODEL_NAMES,
        "evaluation": metadata.get("evaluation", []),
        "prediksi_2019": metadata.get("prediksi_2019", {}),
        "periode": metadata.get("periode", {})
    })


@app.route("/predict", methods=["POST"])
def predict():
    try:
        payload = request.get_json(silent=True)
        if not payload:
            return jsonify({"error": "Data input tidak ditemukan."}), 400

        frame, recap = build_row(payload)
        chosen_name = str(payload.get("metode") or BEST_MODEL)
        if chosen_name not in MODELS:
            raise InputError(f"Metode tidak dikenali: {chosen_name}")

        prediction, probabilities = run_model(chosen_name, frame)

        comparison = []
        for name in MODEL_NAMES:
            if name == chosen_name:
                result = prediction
            else:
                result, _ = run_model(name, frame)
            comparison.append({"model": name, "prediction": result, "best": name == BEST_MODEL})

        response = {
            "prediction": prediction,
            "model": chosen_name,
            "input": recap,
            "comparison": comparison,
            "q_low": metadata.get("q_low"),
            "q_high": metadata.get("q_high")
        }
        if probabilities:
            response["probabilities"] = probabilities

        return jsonify(response)

    except InputError as error:
        return jsonify({"error": str(error)}), 400
    except Exception as error:
        app.logger.exception("Kesalahan saat melakukan prediksi")
        return jsonify({"error": str(error)}), 500


if __name__ == "__main__":
    app.run(debug=True)
