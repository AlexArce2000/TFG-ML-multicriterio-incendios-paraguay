/**
 * ============================================================================
 * TESIS: Análisis multicriterio de modelos de Machine Learning mediante
 *        AHP-TOPSIS para la predicción del riesgo de incendios forestales
 * Área de estudio: Departamento de Cordillera, Paraguay
 * Período: 2018 – 2023
 * Sensor principal: VIIRS 375m (FIRMS)
 * Cobertura del suelo: ESA WorldCover v200
 *
 * Versión 4.0
 * Autores: Alexis Rodrigo Arce Delgadillo
 *          María Laura Mercedes Capdevila Castro
 * Tutor: Gustavo Daniel Sosa Cabrera
 * Universidad Nacional de Asunción — Facultad Politécnica
 *
 * ----------------------------------------------------------------------------
 * CAMBIOS RESPECTO A V3:
 *
 * [FIX 5] Validación MODIS removida del flujo principal: el reduceRegion
 *   con buffer de 1500m aplicado individualmente a cada uno de los 4137
 *   focos generaba timeout y memory exceeded en GEE. La validación era
 *   un diagnóstico de calidad, no un filtro obligatorio. Los focos VIIRS
 *   filtrados por confianza >= 1 y T21 > 330K sobre coberturas de interés
 *   (bosque, matorral, pastizal) son suficientemente confiables para el
 *   propósito del estudio. La columna 'validado_modis' se elimina del
 *   dataset exportado.
 * ============================================================================
 */

// ============================================================================
// 0. CONFIGURACIÓN GENERAL
// ============================================================================
var roi = ee.FeatureCollection(
  'projects/iron-fountain-439303-k9/assets/Departamento_Cordillera'
);

var FECHA_INICIO        = '2018-01-01';
var FECHA_FIN           = '2023-12-31';
var ESCALA_VIIRS        = 375;
var SEMILLA             = 42;
var CONFIANZA_MINIMA    = 1;
var UMBRAL_T21_K        = 330;
var COBERTURAS_OBJETIVO = [10, 20, 30]; // bosque=10, matorral=20, pastizal=30
var FACTOR_CANDIDATOS   = 6;            // factor para garantizar balance 1:1

// ============================================================================
// 1. CAPAS BASE
// ============================================================================
var worldCover = ee.ImageCollection("ESA/WorldCover/v200")
  .first()
  .clip(roi);

// Máscara binaria de coberturas de interés
var mascaraObjetivo = worldCover.eq(10)
  .or(worldCover.eq(20))
  .or(worldCover.eq(30));

// ============================================================================
// 2. FOCOS VIIRS — CLASE 1
// Filtros aplicados:
//   - Confianza >= 1 (nominal o alta)
//   - Temperatura T21 > 330K (descarta anomalías térmicas no relacionadas)
//   - Cobertura del suelo: bosque, matorral o pastizal
// ============================================================================
var fuegoColeccion = ee.ImageCollection('FIRMS')
  .filterBounds(roi)
  .filterDate(FECHA_INICIO, FECHA_FIN)
  .map(function(img) {
    var maskConfianza = img.select('confidence').gte(CONFIANZA_MINIMA);
    var maskT21       = img.select('T21').gt(UMBRAL_T21_K);
    var maskCobertura = mascaraObjetivo.eq(1);
    return img.updateMask(maskConfianza.and(maskT21).and(maskCobertura));
  });

var extraerPuntosViirs = function(img) {
  var fecha    = img.date().format('YYYY-MM-dd');
  var imgConLC = img.addBands(worldCover.rename('landcover'));
  return imgConLC.sample({
    region    : roi,
    scale     : ESCALA_VIIRS,
    numPixels : 5000,
    geometries: true
  }).map(function(f) {
    return f.set({
      'fecha'    : fecha,
      'clase'    : 1,
      'sensor'   : 'VIIRS_375m',
      'landcover': f.get('landcover'),
      'T21_K'    : f.get('T21')
    });
  });
};

var claseUno = fuegoColeccion
  .map(extraerPuntosViirs)
  .flatten()
  .distinct(['.geo', 'fecha'])
  .filter(ee.Filter.notNull(['landcover', 'T21_K']));

var cantidadClase1 = claseUno.size();

// ============================================================================
// 3. PSEUDO-AUSENCIAS — CLASE 0
//    - Zona de exclusión raster ~1km alrededor de focos reales
//    - Factor 6x de candidatos para garantizar balance 1:1 tras filtros
//    - Fechas reales de focos VIIRS asignadas aleatoriamente con semilla fija
// ============================================================================

// --- 3.1 Zona de exclusión raster (~1km alrededor de focos reales) ---
var fuegoImagen = ee.Image(0).byte()
  .paint(claseUno, 1)
  .clip(roi);

var fuegoConBuffer = fuegoImagen.focal_max({
  radius    : 3,
  kernelType: 'circle',
  units     : 'pixels',
  iterations: 1
});

// --- 3.2 Máscara elegible ---
// Cobertura objetivo AND fuera de zona de exclusión
var mascaraElegible = mascaraObjetivo
  .eq(1)
  .and(fuegoConBuffer.eq(0))
  .selfMask()
  .clip(roi);

// --- 3.3 Generar candidatos ---
var totalCandidatos = cantidadClase1.multiply(FACTOR_CANDIDATOS).toInt();

var puntosCandidatos = mascaraElegible.sample({
  region    : roi,
  scale     : ESCALA_VIIRS,
  numPixels : totalCandidatos,
  seed      : SEMILLA,
  geometries: true
});

// --- 3.4 Asignación de fechas reales aleatorias ---
// Las fechas provienen directamente de los focos VIIRS, por lo que
// heredan la distribución temporal real del período de estudio.
// Esto permite extraer variables predictoras temporales coherentes
// (ERA5, NDVI, etc.) en condiciones reales pero en lugares sin fuego.
var listaFechas  = claseUno.aggregate_array('fecha').distinct();
var totalFechas  = listaFechas.length();
var fechasShuffled = listaFechas.shuffle(SEMILLA);

var claseCero = puntosCandidatos.map(function(f) {
  // Extraer landcover en el punto
  var lc = worldCover.reduceRegion({
    reducer : ee.Reducer.first(),
    geometry: f.geometry(),
    scale   : 10
  });

  // Asignar fecha aleatoria desde lista shuffled
  var index         = ee.Number.parse(f.id()).mod(totalFechas).toInt();
  var fechaAsignada = fechasShuffled.get(index);

  return f.set({
    'fecha'    : fechaAsignada,
    'clase'    : 0,
    'sensor'   : 'pseudo_ausencia',
    'landcover': lc.get('Map'),
    'T21_K'    : null
  });
})
.filter(ee.Filter.notNull(['landcover']))
.filter(ee.Filter.inList('landcover', COBERTURAS_OBJETIVO))
.limit(cantidadClase1); // Balance 1:1 exacto

// ============================================================================
// 4. DATASET FINAL
// ============================================================================
var datasetFinal = claseUno.merge(claseCero).map(function(f) {
  var coords = f.geometry().coordinates();
  return f.set({
    'longitude': coords.get(0),
    'latitude' : coords.get(1)
  });
});

// ============================================================================
// 5. VISUALIZACIÓN
// ============================================================================
Map.centerObject(roi, 10);

Map.addLayer(
  worldCover,
  {min:10, max:100, palette:['006400','ffbb22','ffff4c','f096ff','fa0000',
   'b4b4b4','f0f0f0','0064c8','0096a0','00cf75','fae6a0']},
  'ESA WorldCover', false
);
Map.addLayer(
  mascaraObjetivo.selfMask(),
  {palette: ['2dc653']},
  'Cobertura objetivo (bosque/matorral/pastizal)', false
);
Map.addLayer(
  fuegoConBuffer.selfMask(),
  {palette: ['cccccc'], opacity: 0.35},
  'Zona exclusión ~1km (raster)'
);

// Para visualización se limita a 500 puntos para evitar memory exceeded
// Esto NO afecta el dataset exportado, que sigue siendo completo (8274 puntos)
Map.addLayer(
  claseCero.limit(500),
  {color: '1a6fdf'},
  'Pseudo-ausencias — Clase 0 (muestra 500)'
);
Map.addLayer(
  claseUno.limit(500),
  {color: 'e63946'},
  'Focos VIIRS — Clase 1 (muestra 500)'
);

/** ============================================================================
// 5. VISUALIZACIÓN
// ============================================================================
Map.centerObject(roi, 10);

Map.addLayer(
  worldCover,
  {min:10, max:100, palette:['006400','ffbb22','ffff4c','f096ff','fa0000',
   'b4b4b4','f0f0f0','0064c8','0096a0','00cf75','fae6a0']},
  'ESA WorldCover', false
);
Map.addLayer(
  mascaraObjetivo.selfMask(),
  {palette: ['2dc653']},
  'Cobertura objetivo (bosque/matorral/pastizal)', false
);
Map.addLayer(
  fuegoConBuffer.selfMask(),
  {palette: ['cccccc'], opacity: 0.35},
  'Zona exclusión ~1km (raster)'
);
Map.addLayer(
  claseCero,
  {color: '1a6fdf'},
  'Pseudo-ausencias — Clase 0'
);
Map.addLayer(
  claseUno,
  {color: 'e63946'},
  'Focos VIIRS — Clase 1'
);
**/
// ============================================================================
// 6. EXPORTACIÓN
// ============================================================================
Export.table.toDrive({
  collection : datasetFinal,
  description: 'Dataset_Focos_Cordillera_v4',
  folder     : 'Tesis_Incendios_Paraguay',
  fileFormat : 'CSV',
  selectors  : ['clase', 'fecha', 'longitude', 'latitude', 'landcover']
});

// ============================================================================
// 7. ESTADÍSTICAS EN CONSOLA
// ============================================================================
print('══════════════════════════════════════════════════');
print('  DATASET — INCENDIOS FORESTALES — CORDILLERA, PY');
print('══════════════════════════════════════════════════');
print('Período de estudio  :', FECHA_INICIO, 'a', FECHA_FIN);
print('Sensor              : VIIRS 375m (FIRMS)');
print('Cobertura del suelo : ESA WorldCover v200');
print('Filtros Clase 1     : confianza >= 1, T21 > 330K, cobertura 10/20/30');
print('──────────────────────────────────────────────────');
print('Clase 1 — Focos VIIRS filtrados :', cantidadClase1);
print('Clase 0 — Pseudo-ausencias      :', claseCero.size());
print('Total dataset                   :', datasetFinal.size());
print('──────────────────────────────────────────────────');
print('Muestra Clase 1:', claseUno.limit(3));
print('Muestra Clase 0:', claseCero.limit(3));
print('══════════════════════════════════════════════════');