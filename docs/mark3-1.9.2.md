# Mark3 1.9.2

Corretto l’errore «GitHub Releases non disponibile (HTTP 200)» che poteva impedire la verifica e il download degli aggiornamenti. Mark3 controlla che ogni richiesta e reindirizzamento usi HTTPS e continua a verificare la firma del manifest e l’integrità dell’installer.

Se usi la 1.9.0 o la 1.9.1 e vedi questo errore, salva il lavoro, chiudi Mark3 ed esegui manualmente `Mark3-Setup-1.9.2.exe` senza disinstallare la versione precedente. Per la versione portatile, estrai `Mark3-1.9.2-win.zip` in una nuova cartella.

Se provieni dalla 1.9.0, dalla versione 1.9.1 Pandoc va installato separatamente per esportare in DOCX, LaTeX, EPUB e MOBI. Per MOBI serve anche Calibre.
