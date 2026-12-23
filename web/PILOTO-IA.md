# Asistente local de Frunet

## App publicada

En el ordenador preparado, ejecuta «Iniciar IA para app publicada.cmd». En [Configuración → Inteligencia artificial](https://frunet.github.io/APP-CAMPO-CHAT-/#/ia), pulsa «Conectar con este PC», permite el acceso local del navegador y elige «Activar y abrir el chat». Aparecerá el botón flotante al volver a los módulos. Se activa por navegador, con la sesión de administración. Para apagar el servicio, usa «Parar motor IA local.cmd».

El puente local del puerto 11544 acepta solicitudes del origen https://frunet.github.io y limita la inferencia a Qwen3 4B y Qwen3.5 4B. No se publica el servidor de modelos en la red. El móvil no puede acceder al motor de otro equipo.

## Desarrollo local

En el equipo de pruebas, abre «Iniciar IA local.cmd» desde la carpeta del proyecto y conserva la ventana abierta. Entra en [Asistente IA](http://127.0.0.1:5173/#/asistente) con tu cuenta habitual. Para cerrar la prueba, usa Ctrl+C en esa ventana. «Parar motor IA local.cmd» permite detener el motor por separado.

## Ajustes

El administrador puede elegir los modelos en [Configuración → Inteligencia artificial](http://127.0.0.1:5173/#/ia). Los cambios se guardan en el navegador para esa dirección. El historial de conversación solo se conserva en pantalla. El servicio de Ollama escucha en el puerto local 11543, con la nube desactivada, un modelo a la vez, tres hilos de inferencia y 90 segundos de permanencia en memoria tras cada uso.

## Comprobaciones

1. Selecciona una finca, pregunta «Horas por tarea esta semana» y después «¿Y ayer?». Compara la finca, las fechas y las cifras con Informes. El calendario muestra pendientes de todas las fechas vinculados a las fincas seleccionadas.
2. Prueba «Kilos y cajas este mes». El coste por kilo requiere partes de recolección valorados y kilos registrados. Los perfiles de gestión también pueden consultar gastos por fecha, horas extra y cierres de Excel de fincas vinculadas.
3. Cambia el modelo de chat y repite la pregunta. La primera consulta requiere cargar el modelo.
4. En Facturas elige una foto y pulsa «Leer foto con IA local». Revisa la base sin IVA, número, fecha y proveedor. Copiar solo rellena campos vacíos. Para pruebas, sal sin pulsar «Guardar factura».

## Alcance

La app consulta Supabase con la sesión del usuario. La conexión a internet sigue siendo necesaria para consultar datos. Solo la interpretación de la pregunta y la lectura opcional de la foto se realizan en local. El asistente no ejecuta SQL ni modifica la base. El resto de módulos sigue conectado a la base real.
