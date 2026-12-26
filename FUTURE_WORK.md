# Future work

- **Give the plantings a fixed order.** `getByYear` in `src/services/plantings/queries.ts` has no
  `ORDER BY`, so MySQL chooses: sometimes as they were created, sometimes by id, which is random. It
  changes with the size of the table. vigilant-harvest-app shows them in that order, and its UI spec "add
  the year after, carrying forward the planted plantings chosen" fails when it is by id.
- **Repair or delete `scripts/seed vigilant_harvest db for testing.sql`.** It is from 2024, and no longer
  loads: it lacks `tags` and a subcategory.
