const form = document.getElementById("predictForm");
const analyzeBtn = document.getElementById("analyzeBtn");
const buttonText = document.getElementById("buttonText");
const clearBtn = document.getElementById("clearBtn");
const errorMessage = document.getElementById("errorMessage");
const resultSection = document.getElementById("resultSection");
const resultEmpty = document.getElementById("resultEmpty");
const categoricalBox = document.getElementById("categoricalFields");

const fieldLabels = {
  Peat: "Lahan gambut (Peat)",
  Island: "Pulau (Island)",
  Region: "Wilayah fokus (Region)",
  FIRST_subst_r: "Wilayah pemrosesan (FIRST_subst_r)",
  landcover: "Tutupan lahan (landcover)"
};

const emptyLabels = {
  Peat: "Bukan gambut",
  Region: "Di luar wilayah fokus"
};

const islandNames = {
  1000000: "Sumatra",
  2000000: "Kalimantan",
  3000000: "Sulawesi",
  4000000: "Papua"
};

const landcoverNames = {
  10: "Lahan pertanian tadah hujan",
  11: "Lahan pertanian dengan tutupan herba",
  12: "Lahan pertanian dengan tutupan pohon atau semak",
  20: "Lahan pertanian irigasi atau pascabanjir",
  30: "Campuran lahan pertanian dan vegetasi alami",
  40: "Campuran vegetasi alami dan lahan pertanian",
  50: "Hutan berdaun lebar hijau sepanjang tahun",
  80: "Hutan berdaun jarum yang menggugurkan daun",
  100: "Campuran tutupan pohon, semak, dan vegetasi herba",
  110: "Campuran vegetasi herba dengan pohon dan semak",
  120: "Semak belukar",
  130: "Padang rumput",
  150: "Vegetasi jarang",
  160: "Hutan tergenang air tawar atau payau",
  170: "Hutan tergenang air asin",
  190: "Area perkotaan atau permukiman",
  210: "Badan air atau perairan"
};

function optionText(column, value) {
  if (value === "" || value === null || value === undefined) return value;

  if (column === "Peat" && Number(value) === 1) {
    return "Gambut";
  }

  if (column === "Island" && islandNames[Number(value)]) {
    return islandNames[Number(value)];
  }

  if (column === "landcover") {
    const num = Number(value);
    const description = landcoverNames[num];
    return description ? `${value} - ${description}` : value;
  }

  return value;
}

const classInfo = {
  Rendah: ["low", "Kejadian diperkirakan termasuk kelas keparahan rendah."],
  Sedang: ["mid", "Kejadian diperkirakan termasuk kelas keparahan sedang."],
  Tinggi: ["high", "Kejadian diperkirakan termasuk kelas keparahan tinggi."]
};

const numberId = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3 });
const percentId = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

const classColor = { Rendah: "#2c7bb6", Sedang: "#e08a1e", Tinggi: "#d7191c" };
let lastPoint = null;
let resultMap = null;
let resultMarker = null;

function showOnMap(lat, lon, label) {
  if (typeof L === "undefined") return;
  const color = classColor[label] || "#b8431a";
  if (!resultMap) {
    resultMap = L.map("resultMap");
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 18,
      attribution: "Tiles &copy; Esri"
    }).addTo(resultMap);
  }
  if (resultMarker) resultMarker.remove();
  resultMarker = L.circleMarker([lat, lon], {
    radius: 11, color: "#ffffff", weight: 2, fillColor: color, fillOpacity: 0.95
  }).addTo(resultMap);
  resultMarker.bindPopup(`<b>${label}</b><br>${lat.toFixed(4)}, ${lon.toFixed(4)}`).openPopup();
  resultMap.invalidateSize();
  resultMap.setView([lat, lon], 8);
}

function buildSelects(meta) {
  categoricalBox.innerHTML = "";
  meta.categorical.forEach((column) => {
    const field = document.createElement("div");
    field.className = "field";
    const label = document.createElement("label");
    label.setAttribute("for", column);
    label.textContent = fieldLabels[column] || column;
    const select = document.createElement("select");
    select.id = column;
    select.name = column;
    const empty = document.createElement("option");
    empty.value = "";
    empty.textContent = emptyLabels[column] || "Tidak diketahui";
    select.appendChild(empty);
    (meta.options[column] || []).forEach((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = optionText(column, value);
      select.appendChild(option);
    });
    field.append(label, select);
    categoricalBox.appendChild(field);
  });
}

function fillThresholds(meta) {
  if (meta.q_low == null || meta.q_high == null) return;
  const low = numberId.format(meta.q_low);
  const high = numberId.format(meta.q_high);
  document.getElementById("descLow").textContent = `FRP_Days ≤ ${low} (sepertiga terbawah data latih 2014–2017).`;
  document.getElementById("descMid").textContent = `FRP_Days di atas ${low} sampai ${high}.`;
  document.getElementById("descHigh").textContent = `FRP_Days > ${high} (sepertiga teratas data latih).`;
}

function fillEvaluation(meta) {
  const rows = meta.evaluation || [];
  if (!rows.length) return;
  const body = document.querySelector("#evalTable tbody");
  body.innerHTML = "";
  rows.forEach((row) => {
    const tr = document.createElement("tr");
    if (row.Model === meta.best_model) tr.className = "best";
    [row.Model, row.Accuracy, row.Precision_macro, row.Recall_macro, row.F1_macro].forEach((value, i) => {
      const td = document.createElement("td");
      td.textContent = i === 0 ? value : Number(value).toFixed(4);
      tr.appendChild(td);
    });
    body.appendChild(tr);
  });
  const counts = meta.prediksi_2019 || {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const note = document.getElementById("evalNote");
  note.textContent = total
    ? `Evaluasi pada data uji 2018 dengan F1-macro sebagai metrik utama. Model terpilih: ${meta.best_model}. Prediksi 2019 mencakup ${numberId.format(total)} kejadian.`
    : `Evaluasi pada data uji 2018 dengan F1-macro sebagai metrik utama. Model terpilih: ${meta.best_model}.`;
  document.getElementById("model").classList.remove("hidden");
}

async function loadMeta() {
  try {
    const response = await fetch("/options");
    if (!response.ok) throw new Error();
    const meta = await response.json();
    buildSelects(meta);
    fillThresholds(meta);
    fillEvaluation(meta);
    document.getElementById("modelInfo").textContent = `Hasil utama: ${meta.best_model}`;
  } catch (error) {
    errorMessage.textContent = "Tidak dapat memuat konfigurasi model. Pastikan Flask sedang berjalan.";
  }
}

form.addEventListener("input", () => {
  errorMessage.textContent = "";
});

clearBtn.addEventListener("click", () => {
  form.reset();
  errorMessage.textContent = "";
  resultSection.classList.add("hidden");
  resultEmpty.classList.remove("hidden");
  if (pickMarker) { pickMarker.remove(); pickMarker = null; }
  document.getElementById("tanggal").focus();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorMessage.textContent = "";

  const payload = {};
  new FormData(form).forEach((value, key) => {
    payload[key] = value;
  });

  if (!payload.tanggal || payload.longitude === "" || payload.latitude === "") {
    errorMessage.textContent = "Isi tanggal, bujur, dan lintang terlebih dahulu.";
    return;
  }

  analyzeBtn.disabled = true;
  buttonText.textContent = "Memproses...";
  resultSection.classList.add("hidden");
  resultEmpty.classList.add("hidden");

  try {
    const response = await fetch("/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Klasifikasi gagal dilakukan.");

    const info = classInfo[data.prediction] || ["", "Hasil prediksi dari model."];
    const card = document.getElementById("resultCard");
    const badge = document.getElementById("categoryBadge");
    card.className = `result-card ${info[0]}`;
    badge.className = `category-badge ${info[0]}`;
    badge.textContent = data.prediction;
    document.getElementById("categoryDescription").textContent = info[1];

    const list = document.getElementById("probabilityList");
    list.innerHTML = "";
    const probabilities = data.probabilities || {};
    ["Rendah", "Sedang", "Tinggi"].forEach((label) => {
      if (!(label in probabilities)) return;
      const value = probabilities[label] * 100;
      const row = document.createElement("div");
      row.className = `prob-row ${classInfo[label][0]}`;
      const name = document.createElement("span");
      name.textContent = label;
      const bar = document.createElement("div");
      bar.className = "prob-bar";
      const fill = document.createElement("span");
      fill.className = "prob-fill";
      fill.style.width = `${value}%`;
      bar.appendChild(fill);
      const percent = document.createElement("b");
      percent.textContent = `${percentId.format(value)}%`;
      row.append(name, bar, percent);
      list.appendChild(row);
    });

    const recap = document.getElementById("inputRecap");
    recap.innerHTML = "";
    Object.entries(data.input || {}).forEach(([key, value]) => {
      const item = document.createElement("div");
      item.className = "recap-item";
      const left = document.createElement("span");
      left.textContent = fieldLabels[key] || key;
      const right = document.createElement("b");
      const formatted = optionText(key, value);
      right.textContent = String(formatted ?? "—").replace(/_/g, " ");
      item.append(left, right);
      recap.appendChild(item);
    });

    const meta = document.getElementById("resultMeta");
    meta.innerHTML = "";
    [["Tanggal", payload.tanggal], ["Bujur", Number(payload.longitude).toFixed(4)], ["Lintang", Number(payload.latitude).toFixed(4)]].forEach(([k, v]) => {
      const cell = document.createElement("div");
      cell.className = "meta-cell";
      const a = document.createElement("span"); a.textContent = k;
      const b = document.createElement("b"); b.textContent = v;
      cell.append(a, b);
      meta.appendChild(cell);
    });
    document.getElementById("modelName").textContent = data.model || "—";
    const compare = document.getElementById("compareList");
    compare.innerHTML = "";
    (data.comparison || []).forEach((row) => {
      const item = document.createElement("div");
      item.className = "recap-item";
      const left = document.createElement("span");
      left.textContent = row.best ? `${row.model} (terbaik)` : row.model;
      const right = document.createElement("b");
      right.textContent = row.prediction;
      right.style.color = classColor[row.prediction] || "#26343d";
      item.append(left, right);
      compare.appendChild(item);
    });
    resultSection.classList.remove("hidden");
    resultEmpty.classList.add("hidden");
    showOnMap(Number(payload.latitude), Number(payload.longitude), data.prediction);
    lastPoint = {
      type: "titik-klasifikasi",
      lat: Number(payload.latitude),
      lon: Number(payload.longitude),
      kelas: data.prediction
    };
    sendPointToMap();
  } catch (error) {
    errorMessage.textContent = error.message || "Tidak dapat terhubung ke server. Pastikan Flask sedang berjalan.";
    if (resultSection.classList.contains("hidden")) resultEmpty.classList.remove("hidden");
  } finally {
    analyzeBtn.disabled = false;
    buttonText.textContent = "Klasifikasikan";
  }
});

function sendPointToMap() {
  const frame = document.getElementById("mapFrame");
  if (lastPoint && frame && frame.contentWindow) {
    frame.contentWindow.postMessage(lastPoint, "*");
  }
}

document.getElementById("mapFrame").addEventListener("load", sendPointToMap);

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById("mapFrame").src = `/static/${tab.dataset.src}`;
  });
});

document.querySelectorAll("nav a").forEach((link) => {
  link.addEventListener("click", () => {
    document.querySelectorAll("nav a").forEach((l) => l.classList.remove("active"));
    link.classList.add("active");
  });
});

const LON_RANGE = [94, 142];
const LAT_RANGE = [-12, 7];
const lonInput = document.getElementById("longitude");
const latInput = document.getElementById("latitude");
const pickBox = document.getElementById("pickMapBox");
const modeMap = document.getElementById("modeMap");
const modeCoord = document.getElementById("modeCoord");
let pickMap = null;
let pickMarker = null;

function inRange(lat, lon) {
  return lon >= LON_RANGE[0] && lon <= LON_RANGE[1] && lat >= LAT_RANGE[0] && lat <= LAT_RANGE[1];
}

function placePickMarker(lat, lon) {
  if (!pickMap) return;
  if (pickMarker) pickMarker.setLatLng([lat, lon]);
  else pickMarker = L.marker([lat, lon]).addTo(pickMap);
}

function initPickMap() {
  if (pickMap || typeof L === "undefined") return;
  pickMap = L.map("pickMap", { minZoom: 3 }).setView([-2.5, 118], 4);
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
    maxZoom: 18,
    attribution: "Tiles &copy; Esri"
  }).addTo(pickMap);
  pickMap.on("click", (event) => {
    const lat = event.latlng.lat;
    const lon = ((event.latlng.lng + 540) % 360) - 180;
    if (!inRange(lat, lon)) {
      errorMessage.textContent = "Lokasi di luar wilayah Indonesia. Pilih titik dalam bujur 94–142 dan lintang −12 sampai 7.";
      return;
    }
    errorMessage.textContent = "";
    latInput.value = lat.toFixed(4);
    lonInput.value = lon.toFixed(4);
    placePickMarker(lat, lon);
    const tgl = document.getElementById("tanggal");
    if (!tgl.value) tgl.value = new Date().toISOString().slice(0, 10);
    form.requestSubmit();
  });
}

function setMode(mode) {
  const useMap = mode === "map";
  modeMap.classList.toggle("active", useMap);
  modeCoord.classList.toggle("active", !useMap);
  pickBox.classList.toggle("hidden", !useMap);
  if (useMap) {
    initPickMap();
    if (pickMap) setTimeout(() => pickMap.invalidateSize(), 50);
  }
}

modeMap.addEventListener("click", () => setMode("map"));
modeCoord.addEventListener("click", () => setMode("coord"));

[lonInput, latInput].forEach((input) => {
  input.addEventListener("change", () => {
    const lat = parseFloat(latInput.value);
    const lon = parseFloat(lonInput.value);
    if (!isNaN(lat) && !isNaN(lon) && inRange(lat, lon) && pickMap) {
      placePickMarker(lat, lon);
      pickMap.setView([lat, lon], Math.max(pickMap.getZoom(), 6));
    }
  });
});

setMode("map");
loadMeta();

