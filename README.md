# VNC DPS CLI

Interfaz web de asistencia de código para **DeepSeek** y **Venice AI**. Incluye
sesiones en memoria, selección de modelos del proveedor, adjuntos de texto,
respuestas en streaming y renderizado de Markdown. El código adjunto se envía al
proveedor activo con el mensaje. La aplicación no ejecuta comandos ni modifica archivos.

La base reutiliza la plantilla React oficial de Vite y el SDK oficial OpenAI
como cliente del protocolo compatible de ambos proveedores.

## Ejecutar

Con Node.js 24 y npm:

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
en localhost por defecto.

En desarrollo, ejecuta también `npm run dev` en otra terminal. Vite envía
las rutas de la API al servidor local en el puerto 3000.
