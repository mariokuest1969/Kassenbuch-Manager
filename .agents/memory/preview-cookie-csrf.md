---
name: Vorschau-Cookies und Schreibschutz
description: Sicherheitsfolge einer beobachteten Cookie-Umschreibung in der eingebetteten Replit-Vorschau.
---

Die eingebettete HTTPS-Vorschau kann ein vom Server mit `SameSite=Lax` gesetztes Sitzungs-Cookie im HTTP-Response als `SameSite=None; Secure` an den Browser ausliefern. Verlass dich für den Schutz schreibender API-Anfragen nicht allein auf SameSite.

**Why:** Die Cookie-Attribute wurden im September 2026 über die echte Vorschau-Domain geprüft; der gelieferte Wert wich vom serverseitig angeforderten Wert ab. Ein Cookie mit `SameSite=None` kann auch bei Anfragen von fremden Webseiten mitgesendet werden.

**How to apply:** Bei Änderungen an Anmeldung und Daten-APIs Herkunft und Fetch-Metadaten für schreibende Requests weiterhin prüfen; überprüfe das Verhalten über die HTTPS-Vorschau und nicht nur über localhost.