# Transporter endpoint policy (design only)

No transporter predictor exists yet. This document defines the contract a
future implementation must meet. It adds no model, no route, and no data.

## Endpoints in scope

- `POST /api/v1/admet/transporter/score` — substrate/inhibitor
  classification for one or more SMILES against a named transporter.
- `GET /api/v1/admet/transporter/endpoints` — the list of supported
  transporters and their label definitions.

## Supported transporters (initial set)

- P-gp (ABCB1 / MDR1)
- BCRP (ABCG2)
- OATP1B1 (SLCO1B1)
- OATP1B3 (SLCO1B3)
- OCT2 (SLC22A2)
- MATE1 (SLC47A1)

## Label definition

- Substrate: yes/no/unknown, with a confidence score in [0, 1].
- Inhibitor: yes/no/unknown, with a confidence score in [0, 1].
- A molecule may be both, neither, or unknown for either.
- "Unknown" is a first-class answer, never a guessed 0 or 1.

## Data policy

- Training data must come from a public, redistributable source with a
  recorded license and version. No restricted data may be bundled.
- Each model must record its training set, transporter, and label source
  in the model card.
- A model may not be shipped without a held-out test set and a reported
  metric (ROC-AUC or balanced accuracy, never accuracy alone on an
  imbalanced set).
- Offline-first: the model runs locally. No online lookup at score time.

## Refusal rules

- An unknown transporter name returns 422 with the supported list.
- A SMILES that cannot be parsed returns 422, never a silent 0.
- A model without enough training data returns 422, never a fabricated
  metric.

## Next step

Collect a defensible public dataset and write the engine module before
adding any route or UI. Do not add a predictor without that data.
