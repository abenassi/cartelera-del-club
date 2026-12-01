# Cartelera del club

Aplicación de ejemplo: una cartelera de actividades. Cualquiera ve las actividades; para anotarse
hay que entrar con Google; una coordinadora publica y ve quiénes se anotaron.

Es una página estática publicada con GitHub Pages. El login y los datos usan Firebase
(Authentication con Google y Firestore). Mientras `config.js` tenga `firebaseConfig = null`
funciona en modo demostración, con actividades de ejemplo.

## Archivos

- `index.html`, `estilo.css`, `app.js`: la aplicación.
- `config.js`: los datos del proyecto de Firebase (no son secretos).
- `firestore.rules`: las reglas que dicen quién puede leer y escribir cada dato.
