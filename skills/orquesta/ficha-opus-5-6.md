# Ficha Opus 5.6 y Sonnet 5.6 — qué cambia en el reparto (2026-12-21)

Fuentes: anuncio de Anthropic del 2026-12-21, CHANGELOG de Claude Code 2.1.354 y guía oficial de
migración. Las cifras son del fabricante; todavía no hay medición propia. Lo que aquí no se
menciona sigue como en `ficha-opus-5-5.md`.

- **Qué son:** `claude-opus-5-6` ($4/$20 por MTok, caché leída $0.20) y `claude-sonnet-5-6`
  ($2/$10, caché leída $0.10). Mismo precio que 5.5, 1M de contexto, 128K de salida. Haiku no
  cambió: el vigente es `claude-haiku-5-5`.
- **En Claude Code:** desde 2.1.354 son los alias `opus` y `sonnet`; los agentes propios los usan
  solos. El effort y la ventana de autocompactado guardados para 5.5 NO se heredan: 5.6 arranca en
  `medium` si no tiene su entrada en `modelSettings`.
- **Cifras (Opus 5.6 / Opus 5.5 / Fable 5.2):** FrontierCode 2.0 57.6 / 47.3 / 50.2; Terminal-Bench
  4.1 73.0 / 69.2 / 68.0; Terminal-Bench-Science 79.3 / 58.7 / 74.6; AutomationBench 63 / 27 / 45;
  BenchCAD 91.4 / 65.3 / 83.5. En `medium`, FrontierCode 56 contra 31 de Opus 5.5 y a menor costo.
- **Sonnet 5.6 / 5.5:** FrontierCode 52.1 / 42.2; Terminal-Bench 67.9 / 68.8 (sin mejora). Gasta
  ~10 % más en Claude Code a nivel por defecto; en `low` baja el costo y sigue por encima de 5.5.
- **Dónde se nota:** lee las fuentes más a fondo, comprueba más su trabajo, y mejora en frontend,
  gráficas densas, simulaciones y 3D.
- **Reparto:** no cambia la tabla. Fable 5.2 queda por debajo de Opus 5.6 en estas pruebas, así que
  los puntos fijos de Fable merecen revisión con casos propios; decide Nicolas.
- **Contratos:**
  - Puede tardar más corriendo pruebas y builds: pedir comandos independientes en paralelo.
  - Con búsqueda o documentos lee de más: acotar qué leer y cuánto devolver.
  - Obedece al pie de la letra reglas de estilo como «sacrifica gramática por brevedad» y queda
    ilegible: no ponerlas.
  - Puede frenar por el aviso de otro agente como si fuera una regla: decir qué está autorizado.
  - Sus estimaciones de tiempo suponen que el trabajo lo hace el modelo.
- **API (rompe código):** thinking no se apaga (en Sonnet 5.6 tampoco con `between_tools`) y cuenta
  dentro de `max_tokens`; `tool_choice` forzado, prefill y sampling dan 400; editar el historial da
  400 en todas las cuentas; un esquema que no se cumple llega como 200 con
  `stop_reason: "schema_enforcement_failed"`; `computer_20251124` ya no sirve.
- **Privacidad:** Opus 5.6 exige retención de datos de 30 días en la API; con retención cero hay que
  usar Opus 5.5. Sonnet 5.6 no lo exige.
- **Clasificadores:** biología, ciberseguridad, criptografía y preentrenamiento de LLM pueden
  devolver `refusal`. Una auditoría de seguridad legítima puede toparse con ellos.
