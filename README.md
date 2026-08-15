# TFG — Análisis Multicriterio de Modelos de Machine Learning mediante AHP-TOPSIS para la Predicción del Riesgo de Incendios Forestales

**Universidad Nacional de Asunción — Facultad Politécnica**  
**Ingeniería en Informática**

**Autores:** Alexis Rodrigo Arce Delgadillo · María Laura Mercedes Capdevila Castro  
**Tutor:** Gustavo Daniel Sosa Cabrera  
**Año:** 2026

---

## Descripción

Este repositorio contiene el código fuente del Trabajo Final de Grado (TFG) que desarrolla un sistema de predicción del riesgo de incendios forestales en el departamento de Cordillera, Paraguay, para el período 2018–2023. Se implementaron y compararon siete modelos de aprendizaje supervisado mediante un enfoque de evaluación multicriterio basado en AHP-TOPSIS.

---

## Estructura del repositorio
```
TFG-ML-multicriterio-incendios-paraguay/

│

├── focos-de-calor.js       # Script de Google Earth Engine para la extracción

│                           # de focos de calor VIIRS y variables geoespaciales

├── EDAOFV2.pdf             # Informe del Análisis Exploratorio de Datos (EDA) con visualizaciones

│

├── DatasetOF.ipynb         # Construcción e integración del dataset final

│                           # a partir de las fuentes geoespaciales extraídas


├── EDAOFV2.ipynb           # Análisis Exploratorio de Datos (EDA): estadísticas

│                           # descriptivas, distribuciones, correlaciones y

│                           # análisis univariante y multivariante

├── main-codigo-en-pdf.pdf  # Ipynb completo en formato PDF

├── main.ipynb              # Pipeline completo de modelización:

│                           # preprocesamiento, entrenamiento, optimización

│                           # de hiperparámetros, evaluación de modelos

│                           # y selección multicriterio AHP-TOPSIS

│

└── README.md               # Este archivo
```
---

## Modelos evaluados

| Modelo | Descripción |
|--------|-------------|
| Random Forest (RF) | Ensamble de árboles de decisión con bootstrap |
| XGBoost (XGB) | Boosting por gradiente con regularización de segundo orden |
| LightGBM (LGBM) | Boosting leaf-wise con GOSS y EFB |
| CatBoost (CAT) | Boosting con estadísticas ordenadas para variables categóricas |
| SVM | Clasificador lineal con calibración de probabilidades |
| KNN | Clasificador basado en vecinos más cercanos |
| MLP | Red neuronal multicapa con early stopping |

---

## Metodología

1. **Extracción de datos** — Google Earth Engine (GEE) con sensor VIIRS para focos de calor y variables topográficas, meteorológicas (ERA5-Land), NDVI y antropogénicas.
2. **Construcción del dataset** — 8.273 registros balanceados (focos reales + pseudo-ausencias), período 2018–2023.
3. **EDA** — Análisis exploratorio completo con visualizaciones por clase, correlaciones y análisis de componentes principales.
4. **Preprocesamiento** — División temporal hold-out, transformación log1p + StandardScaler, OneHotEncoding y descomposición circular de variables angulares.
5. **Entrenamiento** — RandomizedSearchCV con TimeSeriesSplit (k=5), optimizando Recall.
6. **Evaluación** — 8 criterios: Accuracy, Precision, Recall, F1-Score, AUC-ROC, Specificity, Tiempo de inferencia y Memoria.
7. **Selección multicriterio** — AHP para ponderación de criterios (CR=0.013) y TOPSIS para ranking final.

---

## Resultado principal

**CatBoost** fue identificado como el modelo óptimo con un TOPSIS Score de **0.9546**, combinando el mejor Recall (0.6197), F1-Score (0.7139) y AUC-ROC (0.8118) con un tiempo de inferencia de 0.025 segundos y una huella de memoria de 0.042 MB.

---

## Requisitos

```bash
pip install numpy pandas matplotlib seaborn scikit-learn xgboost lightgbm catboost
```

---

## Fuentes de datos

| Fuente | Variable | Plataforma |
|--------|----------|------------|
| VIIRS (NASA) | Focos de calor | Google Earth Engine |
| SRTM | Elevación, pendiente, orientación | Google Earth Engine |
| ERA5-Land | Temperatura, humedad, precipitación, viento | Google Earth Engine |
| MODIS (MOD13Q1) | NDVI | Google Earth Engine |
| OpenStreetMap | Distancia a vías y ciudades | QGIS |
| MODIS (MCD12Q1) | Cobertura del suelo (landcover) | Google Earth Engine |

---

## Licencia

Este proyecto fue desarrollado con fines académicos en el marco del Trabajo Final de Grado de la Facultad Politécnica, Universidad Nacional de Asunción, Paraguay.