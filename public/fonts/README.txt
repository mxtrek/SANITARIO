Carpeta de fuentes TrueType (.ttf) para vista previa y exportación a PDF
========================================================================

Para que la vista previa y los PDF descargados (Memoria y EETT) usen tu fuente
Narrow de Google Fonts, copia aquí los archivos estáticos (.ttf) desde la
carpeta `static/` del ZIP descargado de Google Fonts y renómbralos así:

  - Narrow-Regular.ttf     (obligatorio)
  - Narrow-Bold.ttf        (recomendado)
  - Narrow-Italic.ttf      (opcional)
  - Narrow-BoldItalic.ttf  (opcional)

Nota: También se detectan automáticamente los nombres directos de Google Fonts
para Archivo Narrow (`ArchivoNarrow-Regular.ttf`, `ArchivoNarrow-Bold.ttf`, etc.)
y PT Sans Narrow (`PTSansNarrow-Regular.ttf`, `PTSansNarrow-Bold.ttf`).

Importante: Usa los archivos .ttf de la carpeta `static/` (NO el archivo
`*-VariableFont_wght.ttf`), ya que jsPDF requiere fuentes TrueType estáticas.
