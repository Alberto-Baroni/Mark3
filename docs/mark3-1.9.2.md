# Mark3 1.9.2

## Italiano

Mark3 usa la lingua di Windows. Con Windows in italiano si apre in italiano, altrimenti in inglese. Per scegliere una lingua fissa vai in Impostazioni → Aspetto ed editor → Lingua dell’interfaccia e riavvia Mark3. La scelta non modifica le lingue del correttore.

La verifica degli aggiornamenti si è spostata da Guida a Impostazioni → Verifica aggiornamenti.

Corretto l’errore «GitHub Releases non disponibile (HTTP 200)» che poteva impedire la verifica e il download degli aggiornamenti. Mark3 controlla che ogni richiesta e reindirizzamento usi HTTPS e continua a verificare la firma del manifest e l’integrità dell’installer.

Se usi la 1.9.0 o la 1.9.1 e vedi questo errore, salva il lavoro, chiudi Mark3 ed esegui manualmente `Mark3-Setup-1.9.2.exe` senza disinstallare la versione precedente. Per la versione portatile, estrai `Mark3-1.9.2-win.zip` in una nuova cartella.

Se provieni dalla 1.9.0, dalla versione 1.9.1 Pandoc va installato separatamente per esportare in DOCX, LaTeX, EPUB e MOBI. Per MOBI serve anche Calibre.

## English

Mark3 now follows your Windows display language, using Italian for Italian systems and English otherwise. To override it, open Settings → Appearance and editor → Interface language and restart Mark3. This does not change your spell-check settings.

Update controls have moved from Help to Settings → Check for updates.

The GitHub update check no longer rejects successful HTTP 200 responses when Electron omits the final URL. Mark3 checks HTTPS on each redirect and verifies the signed manifest and installer integrity.

If the update check fails in 1.9.0 or 1.9.1, save your work, close Mark3 and run Mark3-Setup-1.9.2.exe without uninstalling first. For portable use, extract Mark3-1.9.2-win.zip to a new folder. Starting with 1.9.1, DOCX, LaTeX, EPUB and MOBI exports require a separate Pandoc installation. MOBI also requires Calibre.
