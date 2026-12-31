# SwiftOS — Interfaz 3D y Telemetría para Suzuki Swift 1.2 K12B (2015)

**SwiftOS** es una Progressive Web App (PWA) 100% offline diseñada para correr en horizontal en una tablet Android (optimizada a 60 FPS para **Celero 5G Tab 10.95" / Android 15**) como pantalla complementaria de cabina estilo **Tesla Model 3 v12**, mientras el radio del carro mantiene Android Auto / Waze / música.

---

## Características principales (v2.15.0)

### 1. Escenario 3D en tiempo real del Suzuki Swift
- **Modelo 3D real (`suzuki_swift.glb`)** con pintura automotriz bicapa PBR, piso negro reflejante de estudio (optimizado sin parpadeos en GPUs Mali) y halo ambiental dinámico del color de tu carro.
- **Inicio minimalista puro:** parte superior totalmente limpia solo con el velocímetro (`km/h` en minúscula SI) a la izquierda y la hora centrada; barra inferior simétrica con **`⛶`** en la esquina izquierda, **`☰ Menú` · `P` · `🗺`**, indicadores **`• OBD` / `• GPS`** adaptativos al centro (lado a lado cuando la barra ocupa todo el ancho y apilados cuando se reduce en split 2/3 o con menú abierto) y **`Viajes` · `LED` · `Vista`** a la derecha.
- **Simulador `DEMO` ultra limpio:** el botón `▶ DEMO` desaparece en manejo real y, al activar simulación, se compacta en un botón circular **`■`** encima de `⛶` con un aviso discreto **`• DEMO`** al final del carril (sin alterar nunca tus viajes ni odómetro reales).
- **Vistas inteligentes:**
  - **Detenido / Parking (`P`):** vista inicial frontal 3/4 lado piloto **baja a ras de los silvines** (estilo Model 3 v12), con rotación libre 360° táctil y *pinch-to-zoom* con 2 dedos.
  - **En marcha (`>= 5 km/h`):** transición suave a cámara baja y amplia centrada detrás del Swift rodando dentro de un carril minimalista de 2 líneas continuas con ojitos de gato laterales a velocidad real.
  - **Botón `P` (Parking):** bloquea el modo parqueado y **devuelve la cámara suavemente a la vista 360° original** hasta volver a superar `5 km/h`.
- **Iluminación automotriz realista:**
  - **Silvines LED + Neblineros redondos** con haz suave en el piso (`☀ LED`).
  - **Stops traseros en cristal rubí ahumado con 2 intensidades:** cuartos traseros encendidos con `☀ LED`, y encendido fuerte + 3er stop LED del spoiler + reflejo rojo en el piso al frenar (detectado por acelerómetro sin giroscopio + respaldo GPS + efecto semáforo detenido en cola, o manualmente con `● Stops`).

### 2. Mapa Ambiental Offline estilo Tesla v12 + Brújula y Zoom Retina
- **Split automático en marcha (2/3 Swift + 1/3 Mapa puro):** al rodar con el menú oculto, el Swift, el carril, la tarjeta de viajes y **todos los botones inferiores** se agrupan limpiamente en los **2/3 izquierdos**, dejando el **1/3 derecho 100% mapa limpio de arriba a abajo** sin textos ni botones encima. Al parquear (`P` / 360°), el Swift vuelve al centro y el mapa se contrae a la esquina superior derecha.
- **Calles de alto contraste para luz de día:** calibrado ópticamente para mantener el negro profundo `#15171d` mientras las calles resaltan en gris plata brillante incluso bajo el sol del mediodía.
- **Brújula minimalista y 2 niveles de Zoom `+`/`−` Retina 2× 100% offline:** dial circular giratorio con aguja al Norte real y rumbo cardinal (`N`, `NE`, `E`, `SE`, `S`, `SO`, `O`, `NO`), más 2 niveles ultra nítidos con *supersampling* HiDPI (`Lejos z15` y `Cerca z16`, ambos empaquetados a `140 px` CSS sin píxeles estirados).
- **Flechita azul con estela suave** que rota automáticamente según tu rumbo (*heading-up*) y botón discreto para encenderlo o apagarlo.
- **100% offline y 0% impacto en FPS:** renderizado en `<canvas>` 2D liviano (Esri *World Dark Gray Base*, 0 API keys). Desde **Sensores → Mapa offline → Descargar** (con Wi-Fi, ~2 MB) guardás ~26×26 km en un caché persistente (`swiftos-map-tiles-v2`) que no se borra al actualizar Swift OS.

### 3. Toybox y Menú Minimalista (Cero Scroll en Tablet)
- **Toybox equilibrado en 1 sola vista sin scroll (con `PLACA` fija al fondo):** 12 bolitas de pintura + color libre HEX + 4 acabados (**Brillo**, **Mate**, **Cromo**, **Tornasol**).
- **Estilo y Detalles Negros 3D exactos:** `Limpio`, `Techo Negro`, **`Cruisin' 95`** y **`Cómic GTI`**, más toggles independientes para pintar en **negro piano brillante los retrovisores (`Espejos Negros`) y las 4 manijas (`Manijas Negras`)** aislados a nivel de malla 3D.
- **Llantas y Rines:** `Negras`, `Línea Blanca` y `Cara Blanca`; 5 bolitas grandes de color de rines debajo del título (`Plata`, `Negro`, `Bronce`, `Cromo`, `Rojo`) + 5 diseños 3D (`Y-Sport`, `Aero M3`, `5-Star`, `Mesh`, `Clásico`).
- **Interior (6 bolitas grandes debajo del título):** `Negro`, `Blanco`, `Camel`, `Rojo`, `Azul` y `Crema`.
- **Vidrios (`Cristal` | `Polarizado`) + 6 bolitas grandes de polarizado:** `Negro`, `Rojo`, `Azul`, `Verde`, `Morado` y `Ámbar`.
- **Iluminación personalizable en bolitas:** 5 tonos de **`SILVINES`** (`Blanco Hielo`, `Cálido`, `Azul Xenón`, `Amarillo JDM`, `Violeta`) y 5 tonos de **`NEBLINERAS`** (`Blanco LED`, `Amarillo JDM`, `Ámbar`, `Azul Hielo`, `Rojo`).
- **Menú ultra limpio:** pestañas `Toybox` | `Salud` (`Motor` / `Servicios`) | `Sensores`, con textos reducidos al mínimo.

### 4. Viajes, gasolina y odómetro de precisión
- Tarjeta flotante translúcida de 4 columnas (tipografía ampliada para lectura rápida): **Viaje Actual**, **Desde Gasolina (`km/gal`)**, **Viaje B** y **Odómetro**.
- **Odometría 3D + validación Doppler:** corrige distancia en pendientes, elimina deriva GPS en interiores/escritorio, mantiene el conteo en tráfico lento (`2–5 km/h`) y semáforos (`45 s`), e incluye **auto-calibración contra el tablero del Swift** (`-8%` a `+8%`).
- **Auto-detección de viaje nuevo:** si el carro pasa más de **15 minutos** parqueado, `Viaje Actual` se reinicia solo al volver a rodar.

### 5. Sensores en vivo + Salud K12B y OBD-II BLE
- **Altímetro GPS (`msnm`)** y **Pendiente (`%`)** con doble fuente (vector de gravedad 3D del acelerómetro —sin necesidad de giroscopio— + respaldo automático por altitud GPS), calibrable con 1 toque (**Nivelar**).
- **Driver Web Bluetooth (OBD-II BLE 4.0+)** listo para adaptadores ELM327 BLE (*Vgate iCar Pro BLE* / *Veepeak OBDCheck BLE*): lee refrigerante (°C), voltaje (V), RPM, **marcha mecánica calculada (`1`–`5`)** para caja 5-MT K12B, mezclas STFT/LTFT, carga y códigos DTC.
- **Mantenimiento preventivo K12B** vinculado al odómetro + **Simulador `DEMO`** integrado (sobre Calzada Aguilar Batres) + respaldo/restauración JSON.

---

## Instalación en tu tablet (GitHub Pages — Gratis y 100% Offline)

Chrome en Android exige **HTTPS** para instalar la PWA y habilitar GPS, sensores y Web Bluetooth:

1. Sube el contenido de esta carpeta a la raíz de un repositorio público en GitHub (`index.html`, `sw.js`, `manifest.webmanifest`, `suzuki_swift.glb`, `css/`, `js/`, `icons/`).
2. Activa **Settings → Pages → Branch: `main` / `/ (root)` → Save**.
3. Abre `https://<tu-usuario>.github.io/<tu-repo>/` en **Chrome** en tu Celero 5G Tab con Wi-Fi (el Service Worker híbrido actualiza código con `F5` cuando hay red y guarda el modelo 3D + Three.js 100% offline).
4. En **Sensores → Mapa Ambiental Offline**, toca **Descargar zona** una vez con Wi-Fi para dejar el mapa de tu área guardado sin internet.
5. Menú `⋮` → **Instalar aplicación / Agregar a la pantalla principal** (ícono nocturno `2A` minimalista del Swift 2015 ZC72S en `512×512`).

### Automatización "Modo Carro" (Opcional con MacroDroid)
- **Al conectar cargador USB-C** *(y no estar en el Wi-Fi de casa)* → subir brillo y abrir **SwiftOS**.
- **Al desconectar cargador** → esperar 20 segundos y apagar/bloquear pantalla.

---

## Créditos
- Modelo 3D: **"Suzuki Swift"** por [r34maxpro](https://sketchfab.com/r34maxpro), bajo licencia [Creative Commons Attribution (CC BY)](https://creativecommons.org/licenses/by/4.0/).
- Mosaicos de mapa oscuro: **Esri World Dark Gray Base / OpenStreetMap**.
