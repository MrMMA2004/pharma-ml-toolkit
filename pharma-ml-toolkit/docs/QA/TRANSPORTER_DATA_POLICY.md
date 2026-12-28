# Transporter data policy

Transporter prediction and transporter-mediated interaction analysis stay
**data-blocked**. No predictor, endpoint, or label set is added until a
defensible transporter endpoint definition and a labelled data policy exist.

Until then:

- `api/routes/admet.py` exposes only `/endpoints` and `/score`.
- No transporter model is trained or shipped.
- No synthetic transporter labels are fabricated to make the UI appear
  complete.
- Any future slice must ship engine, API contract, typed client, UI, tests
  and docs together, with the data source and units stated.
