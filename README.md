# VNC DPS CLI

![Node.js 24 LTS](https://img.shields.io/badge/Node.js-24%20LTS-339933?logo=nodedotjs&logoColor=white)
![UI React](https://img.shields.io/badge/UI-React-087EA4?logo=react&logoColor=white)
![Build Vite](https://img.shields.io/badge/Build-Vite-646CFF?logo=vite&logoColor=white)

Interfaz web de asistencia de código para **DeepSeek** y **Venice AI**. Incluye
sesiones en memoria, selección de modelos del proveedor, adjuntos de texto,
respuestas en streaming y renderizado de Markdown. El código adjunto se envía al
proveedor activo con el mensaje. La aplicación no ejecuta comandos ni modifica archivos

La base reutiliza la plantilla React oficial de Vite y el SDK oficial OpenAI
como cliente del protocolo compatible de ambos proveedores

## Ejecutar

Con Node.js 24 LTS y npm:

```sh
npm ci
npm run build
npm start
```

Abre http://127.0.0.1:3000 y añade una clave API en **Ajustes**. Las claves
introducidas en la interfaz se eliminan al recargar la página. Para configurar
las claves en el servidor, copia `.env.example` a `.env` y rellena las
variables correspondientes. Al configurar una clave en el servidor, cualquier
persona con acceso a la instancia podrá usarla para peticiones. El servidor escucha
en localhost por defecto

En desarrollo, ejecuta también `npm run dev` en otra terminal. Vite envía
las rutas de la API al servidor local en el puerto 3000

## Windows x64

Las descargas están en [Releases](https://github.com/neevets/vnc_dps_cli/releases). Abre **VNC-DPS-Release-x64.exe** para usar el chat. **VNC-DPS-Debug-x64.exe**
incluye el inspector de WebView2, registros de diagnóstico, JavaScript sin
minificar y mapas de código. Cada ejecutable lleva la interfaz integrada y usa
el runtime Microsoft Edge WebView2 del sistema. Si falta, instala
[WebView2 Evergreen x64](https://developer.microsoft.com/microsoft-edge/webview2/)

En la aplicación de escritorio, introduce tu clave en **Connect provider**. La clave permanece en memoria y WebView2 se conecta directamente por HTTPS al
proveedor seleccionado. El ejecutable funciona sin Node.js ni un servidor de
chat externo

Para generar ambos ejecutables desde el código fuente, usa Node.js 24 LTS:

```sh
npm ci
npm run build:windows
```

El primer paso de empaquetado descarga el runtime oficial de NeutralinoJS y
verifica su SHA-256. Los resultados se guardan en `artifacts/`. En cada push
y pull request, GitHub Actions comprueba el código, construye la web, genera
ambas variantes y prueba su arranque en Windows antes de guardar los artefactos. Al publicar una etiqueta de versión `v*`, la CI adjunta los dos ejecutables
verificados a la versión correspondiente en GitHub Releases
