# SwiftOS — Interfaz 3D y Telemetría para Suzuki Swift 1.2 K12B (2015)

**SwiftOS** es una Progressive Web App (PWA) 100% offline diseñada para correr en horizontal en una tablet Android (optimizada para **Celero 5G Tab 10.95" / Android 15**) como pantalla complementaria de cabina estilo **Tesla Model 3 v12**, mientras el radio del carro mantiene Android Auto / Waze / música.

---

## Características principales (v2.4)

### 1. Escenario 3D en tiempo real del Suzuki Swift
- **Modelo 3D real (`suzuki_swift.glb`)** con pintura automotriz bicapa PBR, piso negro reflejante de estudio (optimizado sin parpadeos en GPUs móviles) y halo ambiental dinámico del color de tu carro.
- **Vistas inteligentes:**
  - **Detenido (`DETENIDO`):** vista inicial frontal 3/4 lado piloto ligeramente elevada, con rotación libre 360° táctil y *pinch-to-zoom* con 2 dedos.
  - **En marcha (`EN MARCHA`):** transición suave a cámara centrada detrás del Swift rodando en línea recta dentro de un carril minimalista de 2 líneas continuas.
  - **Botón `Ocultar Menú` / `☰ Menú`:** esconde el panel flotante derecho y desliza el Swift suavemente al centro exacto de la pantalla en primera plana.
- **Iluminación automotriz realista:**
  - **Silvines LED + Neblineros redondos** con haz suave en el piso (botón `☀ LED`).
  - **Stops traseros en cristal rubí ahumado con 2 intensidades:** cuartos traseros encendidos junto con `☀ LED`, y encendido fuerte + 3er stop LED del spoiler + reflejo rojo en el piso al frenar (detectado por acelerómetro/GPS o con `● Stops`).

### 2. Toybox 3D (Personalización estilo Tesla)
- **12 colores minimalistas** en selector de bolitas + color libre HEX + 4 acabados (**Brillo**, **Mate**, **Cromo Líquido**, **Tornasol/Camaleón**).
- **Estilo:** `Limpio`, `Techo Negro` (corte limpio por píxel), **`Cruisin' 95`** (pintura perlada *metal flake* estilo Radiator Springs con moldura lateral alineada a la puerta y rayo dorado fino) y **`Cómic GTI`** (sombreado ilustrado + trazos negros 3D sobre los pliegues reales de la carrocería).
- **Llantas:** `Negras`, `Línea Blanca` (anillo blanco delgado elegante) y `Cara Blanca` (estilo clásico *whitewall*).
- **5 diseños de rines 3D reales** (`Y-Sport`, `Aero M3`, `5-Star`, `Mesh`, `Clásico` con copa cromada central) × 5 acabados (`Plata`, `Negro`, `Bronce`, `Cromo`, `Rojo`), con discos de freno y mordazas rojas.
- **Interior y vidrios:** selector de interior **Blanco Tesla** / **Full Negro** y vidrios **Polarizado**, **Cristal** o **Rojo Tesla**.
- **Placa trasera minimalista editable** (negro mate).

### 3. Viajes, gasolina y odómetro (Tarjeta flotante)
- Barra flotante de 4 columnas estilo Model 3: **Viaje Actual**, **Desde Gasolina (`km/gal`)**, **Viaje B** y **Odómetro**.
- Suma kilómetros y tiempo automáticamente por GPS mientras manejas (sin duplicar historial complejo) y al tocarla permite **registrar galones**, ajustar el odómetro manualmente o reiniciar viajes.

### 4. Sensores en vivo + Salud K12B y OBD-II BLE
- **Altímetro GPS (`msnm`)** y **Pendiente (`%`)** con horizonte visual + calibración con 1 toque (**Nivelar**) y ajuste de sensibilidad de frenado.
- **Velocímetro grande opcional** y **auto-simplificación al rodar** (mantiene pantalla activa con *Screen Wake Lock*).
- **Driver Web Bluetooth (OBD-II BLE 4.0+)** listo para adaptadores como *Vgate iCar Pro BLE* / *Veepeak OBDCheck BLE*: lee temperatura de refrigerante (°C), voltaje del alternador (V), RPM, **marcha mecánica calculada (`1`–`5`)** para caja 5-MT K12B, mezclas STFT/LTFT, carga y códigos DTC.
- **Mantenimiento preventivo K12B** vinculado a alertas y odómetro + **Simulador `DEMO`** integrado para probar todo desde casa.

---

## Instalación en tu tablet (GitHub Pages — Gratis y 100% Offline)

Chrome en Android exige **HTTPS** para instalar la PWA y habilitar GPS, sensores y Web Bluetooth:

1. Sube el contenido de esta carpeta a la raíz de un repositorio público en GitHub (`index.html`, `sw.js`, `manifest.webmanifest`, `suzuki_swift.glb`, `css/`, `js/`, `icons/`).
2. Activa **Settings → Pages → Branch: `main` / `/ (root)` → Save**.
3. Abre el enlace `https://<tu-usuario>.github.io/<tu-repo>/` en **Chrome** en tu Celero 5G Tab (con Wi-Fi la primera vez para que el Service Worker guarde todo offline, incluyendo el modelo 3D y Three.js).
4. Menú `⋮` → **Instalar aplicación / Agregar a la pantalla principal**.

### Automatización "Modo Carro" (Opcional con MacroDroid)
- **Al conectar cargador USB-C** *(y no estar en el Wi-Fi de casa)* → subir brillo y abrir **SwiftOS**.
- **Al desconectar cargador** → esperar 20 segundos y apagar/bloquear pantalla.

---

## Créditos
- Modelo 3D: **"Suzuki Swift"** por [r34maxpro](https://sketchfab.com/r34maxpro), bajo licencia [Creative Commons Attribution (CC BY)](https://creativecommons.org/licenses/by/4.0/).
