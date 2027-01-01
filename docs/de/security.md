[← TheCity](../../README.de.md) · [Alle Dokumente](README.md) · [English](../security.md)

# Sicherheit

Was man wissen sollte, bevor andere den Server erreichen.

- Der Server ist für ein **vertrauenswürdiges Heimnetz** gedacht. Er spricht unverschlüsseltes HTTP und WebSocket (`ws://`), das Gott-Passwort lässt sich also im Netz mitlesen. Bevor man ihn aus dem Internet erreichbar macht, gehört HTTPS davor, etwa über einen Reverse Proxy.
- **Nur der Gott-Modus hat ein Passwort.** Wer die Seite öffnen kann, kann auch das Tempo ändern, Bitten beantworten, Einstellungen ändern, Welten speichern, laden und löschen und ein neues Dorf beginnen. Ist das im eigenen Netz zu offen, gehört eine Anmeldung davor (Reverse Proxy). Seiten anderer Anbieter können nichts davon über den Browser eines Besuchers tun.
- Das Passwort wird als SHA-256-Wert in konstanter Zeit verglichen. Nach wiederholten Fehlversuchen wird die IP-Adresse mit wachsender Wartezeit gesperrt. Eingaben sind in der Länge begrenzt und werden nie ausgeführt, ins Log geschrieben oder an ein Modell gegeben.
- Modellserver sollten nur auf `127.0.0.1` lauschen. Die Skripte in `ai/` tun das.
- Die Compose-Datei gibt den Port von Ollaya zur Fehlersuche auf allen Schnittstellen frei. Wie er auf dem Rechner bleibt, steht unter [Docker](docker.md#hinter-einem-reverse-proxy).
- Schlüssel für Modelldienste gehören in die `.env`, die Git ignoriert, und sonst nirgendwohin.
