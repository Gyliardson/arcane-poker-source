[English](README.md) · [Português (BR)](README.pt-BR.md) · [日本語](README.ja.md) · [Español](README.es.md)

# Arcane Poker

[Juega Arcane Poker](https://arcanepoker.pages.dev/), un roguelike de póquer táctico para una sola persona. Prepara tu grimorio para un Duelo, recorre los tres actos de Crónicas o explora las rutas de Expediciones. La Arcana activa poderes y reacciones defensivas. El showdown explica qué dos cartas privadas y tres comunitarias decidieron la mano.

### Capturas del juego

Las imágenes corresponden a una compilación local anterior. El Portal muestra el menú de desarrollo.

![Portal de Arcane Poker](reports/goal07_2b/captures/menu_1366x820.png)

[Showdown y comparación de manos](reports/goal07_2b/captures/showdown_1024x768.png)

Juega en portugués de Brasil, inglés o español de Latinoamérica. Cambia de idioma en **Configuración > Idioma**, incluso durante un duelo. [Guía de internacionalización](docs/INTERNATIONALIZATION.md).

## Arquitectura

El motor Python controla el mazo, las acciones legales y los resultados. FastAPI entrega al cliente React la vista autorizada y la secuencia de eventos. Las cartas ocultas, las semillas internas y las acciones futuras permanecen en el servidor. El backend alojado guarda el progreso en transacciones PostgreSQL y serializa las escrituras por jugador. La función de Pages comprueba el origen y reenvía las solicitudes de la API. El modo local usa JSON y no requiere servicios alojados. [Arquitectura](docs/ARCHITECTURE.md) · [Reglas](docs/RULES_AND_POWERS.md)

La beta web usa rivales heurísticos. El perfil de desarrollo permite entrenar PPO con máscara de acciones en CPU, guardar checkpoints y evaluar partidas emparejadas intercambiando asientos. [Entrenamiento y evaluación](docs/TRAINING.md)

## Ejecutar en local

Usa Python 3.13 y Node.js 24.19.0. Ejecuta los comandos desde la raíz del código y abre [http://127.0.0.1:8000](http://127.0.0.1:8000/).

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-runtime.txt
Push-Location frontend
npm ci
npm run build
Pop-Location
.\start-dev.ps1
```

## Pruebas y validación de versiones

La CI del repositorio de desarrollo comprueba estilo, tipos, pruebas unitarias y de integración con PostgreSQL desechable, compilaciones local y web, pruebas de la función de Pages y Playwright. También audita dependencias y busca credenciales en los archivos. Para verificar la función de Pages localmente después de instalar las dependencias, ejecuta el siguiente comando.

```powershell
Push-Location frontend
npm run check:i18n
node --test tests/*.test.mjs
Pop-Location
```

Playwright cubre la mesa, los poderes, la presentación visual relacionada con la accesibilidad, la persistencia y los límites del perfil web con datos de prueba. Usa una carpeta temporal para esos datos.

La [CI de la versión de código fuente](.github/workflows/source-ci.yml) se ejecuta sobre el código publicado y usa datos de prueba desechables. El flujo verifica el código y las compilaciones con acceso de solo lectura al repositorio y sin tareas de despliegue.

## Límites y créditos

La beta web admite acceso como visitante e inicio de sesión opcional con Google. La API del plan gratuito puede tardar en arrancar. Se recomienda un ordenador para jugar el duelo. El código propio de esta publicación está disponible bajo la [PolyForm Noncommercial 1.0.0](LICENSE). El [alcance de la licencia](LICENSING.md) conserva las concesiones MIT anteriores y los términos de terceros. [Créditos de audio de terceros](docs/THIRD_PARTY_AUDIO_LICENSES.md). [Procedencia del audio](docs/AUDIO_PROVENANCE_MANIFEST.json) · [Política de contribuciones](CONTRIBUTING.md) · [Avisos privados de seguridad](SECURITY.md).
