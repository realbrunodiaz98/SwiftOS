# SwiftOS — Suzuki Swift 1.2 K12B (2015)

Interfaz minimalista estilo Tesla Model 3 (24/7 Modo Oscuro) diseñada para tu **Celero 5G Tab (10.95" Horizontal)** como complemento visual, de sensores y de salud OBD-II para tu **Suzuki Swift 1.2 mecánico 2015**.

## ¿Qué incluye este primer borrador?
- **Escenario 3D del Suzuki Swift ZC72S (Three.js):**
  - **Detenido (`0 km/h`)**: arrastra con el dedo para rotar 360° tu Swift.
  - **En marcha**: la cámara se acomoda automáticamente en **vista trasera 3/4 sobre el carril**, las ruedas giran al ritmo real y el **panel derecho se auto-simplifica** para cero distracciones.
  - **Luces de freno reales (Stops + 3ra luz LED)**: se encienden automáticamente al detectar desaceleración por acelerómetro/GPS (o con el botón de prueba `● Stops`).
- **Toybox 3D (Taller de Pintura):**
  - Acabados **Cromo Líquido, Camaleón/Tornasol, Negro Mate, Rojo Sport, Azul Eléctrico, Amarillo Rally, Blanco Perla, Gris Agencia** + color libre.
  - Wraps y stickers (**Techo Negro, Franjas Racing, Suzuki Sport, Camo Urbano, Stickers Locos**), rines y placa editable (`P-SWIFT`).
- **Sensores de la Tablet:**
  - **Altímetro GPS (msnm)** y **Pendiente (%)** con horizonte visual.
  - Botón **Nivelar** (calibra el ángulo exacto de tu soporte) + ajuste de sensibilidad de frenado + velocímetro opcional (se puede ocultar).
  - **Screen Wake Lock** para mantener la pantalla encendida.
- **Salud K12B + OBD-II Bluetooth (BLE):**
  - Driver **Web Bluetooth (BLE)** listo para adaptadores ELM327 BLE 4.0+ (ej. *Vgate iCar Pro BLE* o *Veepeak OBDCheck BLE*).
  - Lee temperatura de refrigerante, voltaje del alternador, RPM, **marcha mecánica calculada (`1`–`5`)** para caja K12B, mezclas STFT/LTFT, carga y códigos DTC.
  - Checklist de mantenimiento preventivo K12B vinculado al odómetro y alertas inteligentes (sin duplicar consumo de combustible, que sigue en **Drivo**).
- **Simulador de Ruta + K12B (`DEMO`):**
  - Pruébalo hoy mismo en casa: simula aceleración, subida de pendiente, frenadas con stops en vivo y datos del motor K12B.

## Cómo subirlo gratis (HTTPS) e instalarlo Offline en tu Celero 5G Tab
Para que Chrome Android habilite **Instalación PWA, GPS, Acelerómetro y Web Bluetooth**, debe abrirse por **HTTPS**:

1. **Opción más rápida (30 segundos, gratis):**
   - Entra a [app.netlify.com/drop](https://app.netlify.com/drop) desde tu compu.
   - Arrastra y suelta toda la carpeta `swift-os`.
   - Te dará un enlace `https://....netlify.app`.
2. **Instalar en tu Celero 5G Tab (Android 15):**
   - Abre ese enlace en **Chrome** en la tablet (con Wi-Fi la primera vez para que guarde todo offline, incluyendo el motor 3D).
   - Toca el menú `⋮` → **Agregar a la pantalla principal / Instalar aplicación**.
   - ¡Listo! A partir de ahí se abre a pantalla completa y funciona **100% sin internet** en tu Swift.

## Automatización "Modo Carro" (Opcional, gratis)
Con **MacroDroid** en tu Celero 5G Tab:
- **Disparador:** Cargador conectado (USB-C)
- **Restricción:** No conectado al Wi-Fi de casa
- **Acciones:** Subir brillo + Abrir app **SwiftOS**
- *(Otra macro al desconectar cargador: esperar 20s y apagar pantalla).*

## Créditos
- Modelo 3D: **"Suzuki Swift"** por [r34maxpro](https://sketchfab.com/r34maxpro), bajo licencia [Creative Commons Attribution (CC BY)](https://creativecommons.org/licenses/by/4.0/).

