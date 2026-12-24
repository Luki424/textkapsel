// Steht ganz oben in der Seite: So legt der Browser sie schon ab, während der Rest noch lädt.
// Wer gleich nach dem Lesen in den Flugmodus geht, hat sie dann meist schon auf dem Gerät.
// Klappt das nicht, läuft die Seite eben nur mit Netz.
navigator.serviceWorker?.register('dienst.js').catch(() => {});
