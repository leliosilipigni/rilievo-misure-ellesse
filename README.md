# Rilievo Misure — Ellesse Rappresentanze

Web app (PWA) per il rilievo misure di porte, finestre, oscuranti e zanzariere.
Personalizzata per **Ellesse Rappresentanze di Lelio Silipigni**.

## Come si usa su iPhone

Aprire il link **da Safari**, poi: Condividi → «Aggiungi a schermata Home».
Da Chrome su iOS l'installazione non funziona.

## Link

https://leliosilipigni.github.io/rilievo-misure-ellesse/

## Note

- Tutti i dati restano **sul dispositivo** (IndexedDB): nessun server, nessun dato inviato altrove.
- L'app funziona anche **offline** dopo la prima apertura (service worker).
- **Esporta / Importa / Condividi** servono per il backup: svuotando Safari i rilievi si perdono.
- Tolleranze di posa: 10 mm sui tre lati, modificabili per singola posizione.
  La misura d'ordine viene calcolata dalla misura utile e stampata nel PDF.
