---
title: Manuale di prova
author: Alberto
tags: [tecnica, esempio]
---

# Guida al sistema

[TOC]

## Flusso

Consulta [[Moduli/Servizi#API|il contratto]] e la [seconda pagina](Moduli/Servizi.md).

```mermaid
flowchart LR
    A[App] --> B[Servizio]
    B --> C[(Archivio)]
```

## Misure

L'energia vale $E=mc^2$.[^nota]

$$
\sum_{k=1}^{n}k=\frac{n(n+1)}{2}
$$

| Modulo | Stato |
| --- | --- |
| App | Attivo |

```typescript
const stato: string = "attivo"
```

![Esempio](segnale.svg)

[^nota]: Esempio di formula in linea.
