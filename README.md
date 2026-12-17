# FRP Days — Klasifikasi Keparahan Kebakaran Hutan dan Lahan di Indonesia

FRP Days adalah aplikasi berbasis Machine Learning untuk mengklasifikasikan tingkat keparahan kebakaran hutan dan lahan di Indonesia ke dalam tiga kategori: Rendah, Sedang, dan Tinggi.

Proyek ini menggunakan data deteksi titik api satelit MODIS, tiga algoritma klasifikasi (Random Forest, K-Nearest Neighbors, dan XGBoost), serta aplikasi web untuk mencoba prediksi secara langsung.

Proyek ini dikerjakan oleh Kelompok 9 kelas 2025G, S1 Sains Data, Universitas Negeri Surabaya, untuk project akhir mata kuliah Kecerdasan Artifisial.

| Nama | NIM |
| --- | --- |
| Abdullah Mubarok | 25031554009 |
| Muhammad Raditya Rafli Aldiansyah | 25031554063 |
| Doni Wahana Putra | 25031554248 |

**Dosen pengampu:** Kartika Chandra Dewi, S.Si., M.Si.

## 1. Project Overview

Kebakaran hutan dan lahan terjadi hampir setiap tahun di Indonesia, tetapi tingkat keparahannya berbeda-beda. FRP Days dikembangkan untuk memperkirakan seberapa parah suatu kejadian kebakaran berdasarkan karakteristik lokasi dan waktu terdeteksinya.

Keparahan diukur dengan `FRP_Days`, yaitu jumlah *Fire Radiative Power* (FRP) dikalikan lama kejadian dalam hari. Nilai ini dibagi menjadi tiga kelas menurut tertil data latih.

| Kelas | Batas FRP_Days | Keterangan |
| --- | --- | --- |
| Rendah | ≤ 13,6 | Kebakaran dengan keparahan rendah |
| Sedang | \> 13,6 sampai ≤ 40,1 | Kebakaran dengan keparahan menengah |
| Tinggi | \> 40,1 | Kebakaran dengan keparahan tinggi |

Model hanya memakai informasi yang sudah diketahui pada saat titik api pertama terdeteksi (titik ignition), sehingga tidak ada kebocoran data dari informasi yang baru diketahui setelah kebakaran selesai.

## 2. Dataset Source and Attribution

Dataset berasal dari penelitian:

**Sloan, S., Locatelli, B., Andela, N., Cattau, M. E., Gaveau, D., & Tacconi, L.** *Discrete Fire Events, their Severity, and their Ignitions, as Derived from MODIS MCD14ML Active-Fire Detection Data for Indonesia, 2002–2019.* Tersedia di Dryad.

* Publikasi terkait: *Declining Severe Fire Activity on Managed Lands in Equatorial Asia*, Communications Earth & Environment.
* Data dasar: MODIS Collection 6 MCD14ML Active-Fire Detections, NASA EarthData.

Dataset asli merupakan karya peneliti tersebut. Proyek ini memakai dataset sebagai sumber data dan mengolahnya lebih lanjut untuk eksperimen klasifikasi. Kami tidak mengklaim kepemilikan atas dataset asli. Periksa ketentuan lisensi pada halaman Dryad sebelum mendistribusikan ulang data.

Dataset dan beberapa file pendukung berukuran besar tidak disimpan langsung di repository utama untuk menjaga ukuran repository tetap ringan. File-file tersebut, termasuk dataset yang digunakan dan arsip ZIP hasil pengolahan, telah disediakan pada halaman **[GitHub Releases](https://github.com/wahanaputra661-hash/frp-days-fire-severity/releases)**.

Silakan unduh file yang diperlukan dari halaman Releases, kemudian ekstrak dataset ke folder `machine_learning/frp_data/` sesuai struktur project. Pastikan nama dan lokasi file sesuai dengan kebutuhan notebook sebelum menjalankan proses pengolahan data.

Dataset asli juga dapat diunduh melalui sumber resminya di [Dryad](https://doi.org/10.5061/dryad.msbcc2g1t).

Dua tabel yang digunakan:

| Tabel | Baris | Kolom | Isi |
| --- | ---: | ---: | --- |
| Fire events | 411.809 | 49 | Seluruh titik deteksi pada setiap kejadian kebakaran, 2014–2019 |
| Ignitions | 211.472 | 31 | Titik deteksi paling awal pada setiap kejadian |

## 3. Dataset Processing

Kedua tabel dihubungkan lewat `nfireID2`. Dari proses tersebut diperoleh 140.328 kejadian kebakaran (*fire event*) yang dipakai dalam eksperimen.

Titik ignition ditentukan sebagai deteksi paling awal pada setiap `nfireID2`. Nilai `FRP_Days` dihitung per kejadian, kemudian dikelompokkan menjadi tiga kelas dengan batas tertil dari data latih.

### Fitur yang Digunakan

| Fitur | Keterangan |
| --- | --- |
| `Peat` | Jenis lahan gambut pada lokasi |
| `Island` | Pulau lokasi kejadian |
| `Region` | Wilayah fokus penelitian |
| `FIRST_subst_r` | Jenis substrat/tutupan lahan awal |
| `MIN_acq_mnt` | Bulan deteksi pertama |
| `MIN_yday` | Hari ke-n dalam tahun saat deteksi pertama |
| `POINT_X` | Koordinat bujur |
| `POINT_Y` | Koordinat lintang |
| `landcover` | Kelas tutupan lahan |

Tahun kejadian tidak dipakai sebagai fitur. Hanya bulan dan hari dalam tahun yang dipakai.

### Nilai Kosong

| Kolom | Nilai kosong | Penanganan |
| --- | ---: | --- |
| `Peat` | 81,3% | Berarti bukan lahan gambut (sesuai dokumentasi dataset), dijadikan kategori tersendiri |
| `Region` | 41,1% | Berarti di luar wilayah fokus, dijadikan kategori tersendiri |

Tiga strategi dibandingkan: modus, kategori tersendiri, dan membuang kolom `Peat`. Selisih F1-macro antarstrategi kurang dari 0,01, sehingga dipilih kategori tersendiri karena paling sesuai dengan arti data.

### Data Splitting

Pembagian dilakukan berdasarkan tahun, bukan acak, supaya evaluasi menyerupai kondisi sebenarnya (memprediksi tahun yang belum terjadi).

| Dataset | Periode | Jumlah kejadian |
| --- | --- | ---: |
| Training | 2014–2017 | 102.551 |
| Testing | 2018 | 14.757 |
| Prediksi | 2019 | 23.020 |
| **Total** |  | **140.328** |

Model final dilatih ulang menggunakan seluruh data berlabel 2014–2018 sebelum dipakai memprediksi 2019.

## 4. Preprocessing

* Fitur kategori diubah dengan `OneHotEncoder` (`handle_unknown="ignore"`).
* Nilai kosong `Peat` dan `Region` dipertahankan sebagai kategori sendiri.
* Fitur numerik pada KNN distandarkan dengan `StandardScaler`.

## 5. Model Training

Tiga algoritma dibandingkan dengan `random_state=42` dan tanpa tuning hyperparameter.

| Model | Konfigurasi |
| --- | --- |
| Random Forest | 300 pohon, `class_weight="balanced"` |
| K-Nearest Neighbors | k = 7, bobot jarak (*distance*), `StandardScaler` |
| XGBoost | 300 pohon, `max_depth=5`, `learning_rate=0.05`, `subsample=0.8`, `colsample_bytree=0.8` |

Model terbaik dipilih berdasarkan F1-macro pada data uji 2018.

## 6. Model Evaluation

### Hasil pada Data Uji 2018

| Model | Accuracy | F1-macro |
| --- | ---: | ---: |
| **XGBoost** | **42,73%** | **42,05%** |
| Random Forest | 39,93% | 39,87% |
| KNN | 38,52% | 38,48% |

Sebagai pembanding, tebakan acak untuk tiga kelas menghasilkan akurasi sekitar 33%, dan selalu menebak kelas mayoritas menghasilkan sekitar 36,6%.

### F1-Score per Kelas (XGBoost)

| Kelas | F1-Score |
| --- | ---: |
| Rendah | 0,48 |
| Sedang | 0,31 |
| Tinggi | 0,47 |

Kelas Sedang paling sulit dikenali karena posisinya berada di antara dua kelas lain. Model juga cenderung memprediksi kelas Tinggi lebih sering dari kejadian sebenarnya (6.570 prediksi dibanding 4.104 kejadian pada 2018).

### Prediksi Tahun 2019

| Kelas | Jumlah kejadian | Persentase |
| --- | ---: | ---: |
| Tinggi | 9.647 | 41,9% |
| Rendah | 7.910 | 34,4% |
| Sedang | 5.463 | 23,7% |

Nilai `FRP_Days` tahun 2019 tidak dipakai pada proses prediksi, sehingga hasil ini berupa prediksi yang belum dibandingkan dengan nilai sebenarnya.

## 7. Project Structure

```text
frp-days-fire-severity/
├── README.md
├── backend/
│   ├── app.py
│   ├── requirements.txt
│   ├── best_model_frp.pkl
│   ├── frp_metadata.pkl
│   ├── model_knn.pkl
│   ├── model_random_forest.pkl
│   └── model_xgboost.pkl
├── frontend/
│   ├── index.html
│   ├── script.js
│   ├── style.css
│   └── peta/
│       ├── peta_interaktif_ignition_2019.html
│       └── peta_interaktif_seluruh_titik_2019.html
└── machine_learning/
    └── FRP_Days_Classification_Final_2014_2019.ipynb
```

File model `.pkl` dihasilkan dari notebook di folder `machine_learning/` dan diletakkan di folder `backend/`.

## 8. Installation and Setup

### Requirements

* Python 3.10 atau lebih baru
* Git
* Visual Studio Code (direkomendasikan)

### Clone Repository

```bash
git clone https://github.com/wahanaputra661-hash/frp-days-fire-severity.git
cd frp-days-fire-severity
```

### Create Virtual Environment

Windows PowerShell:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
```

### Install Dependencies

```powershell
python -m pip install --upgrade pip
pip install -r backend/requirements.txt
```

Untuk menjalankan notebook, pasang juga Jupyter dan pustaka pendukung (misalnya `matplotlib`, `geopandas`, dan `folium`).

### Download Dataset dan File Pendukung

Unduh dataset dan file ZIP pendukung melalui halaman [GitHub Releases](https://github.com/wahanaputra661-hash/frp-days-fire-severity/releases).

Setelah diunduh, ekstrak file ke folder yang sesuai dengan struktur project. Dataset yang diperlukan untuk proses pengolahan notebook ditempatkan di `machine_learning/frp_data/`.

## 9. Running the Application

### Video Panduan Penggunaan

Untuk memudahkan pengguna memahami proses instalasi, menjalankan aplikasi, dan menggunakan fitur klasifikasi FRP Days, panduan lengkap dapat dilihat melalui video berikut:

**Video Tutorial:** [Tonton Panduan FRP Days di YouTube](https://youtu.be/d0Z6sBQiDkA?is=t9DZT4CACLnncVKs)

### Menjalankan Backend

Jalankan backend Flask dari root project:

```powershell
python backend/app.py
```

Buka aplikasi melalui browser:

<http://127.0.0.1:5000>

Pada halaman aplikasi, pengguna mengisi lokasi (pulau, wilayah, koordinat), jenis lahan, serta waktu deteksi, lalu memilih metode. Hasil yang tampil berupa kelas keparahan dari metode terpilih beserta perbandingan hasil dari ketiga metode.

### API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/` | Menampilkan halaman aplikasi |
| GET | `/health` | Memeriksa status backend dan model |
| GET | `/options` | Mengambil daftar fitur, pilihan kategori, dan ringkasan evaluasi |
| POST | `/predict` | Melakukan klasifikasi keparahan kebakaran |

Pada `/predict`, isi body mengikuti fitur pada halaman aplikasi, ditambah kolom `metode` untuk memilih model (`KNN`, `Random Forest`, atau `XGBoost`). Jika `metode` tidak diisi, model terbaik (XGBoost) yang dipakai. Daftar nama kolom dan pilihan yang valid dapat dilihat dari `/options`.

## 10. Limitations

* Kinerja model masih terbatas (F1-macro sekitar 42%) karena hanya memakai informasi lokasi dan waktu serta karakteristik lahan yang tersedia.
* Hasil dibandingkan dari satu pembagian data dan satu nilai seed, tanpa tuning hyperparameter.
* Kelas Sedang paling sulit dibedakan, dan model cenderung terlalu sering memprediksi kelas Tinggi.
* Perbandingan strategi nilai kosong belum mengikutsertakan KNN, dan arti nilai kosong `Peat` serta `Region` belum dikonfirmasi langsung kepada penyusun dataset.
* Prediksi tahun 2019 belum dibandingkan dengan nilai `FRP_Days` sebenarnya.
* Hasil klasifikasi adalah prediksi model dan tidak menggantikan penilaian ahli di lapangan.

Pengembangan selanjutnya dapat difokuskan pada penambahan fitur cuaca, tuning hyperparameter, pengujian dengan beberapa seed, serta deployment aplikasi ke platform hosting publik.

## 11. Citation

Jika menggunakan dataset asli, cantumkan sitasi berikut:

Sloan, S., Locatelli, B., Andela, N., Cattau, M. E., Gaveau, D., & Tacconi, L. *Declining Severe Fire Activity on Managed Lands in Equatorial Asia.* Communications Earth & Environment.

Giglio, L., Schroeder, W., & Justice, C. O. (2016). The Collection 6 MODIS active fire detection algorithm and fire products. *Remote Sensing of Environment, 178*, 31–41.

## 12. Project Status

FRP Days saat ini berjalan sebagai aplikasi web lokal menggunakan Flask, HTML, CSS, JavaScript, dan Leaflet untuk peta, dengan model Machine Learning yang telah dilatih.

Deployment ke platform hosting publik merupakan tahap pengembangan selanjutnya.

---

**Developed as an academic Machine Learning project — Kelompok 9, S1 Sains Data, Universitas Negeri Surabaya.**
