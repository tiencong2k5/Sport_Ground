/** Durable, at-least-once delivery. Failed projections stay in Booking's outbox.
 * Owner applies each event in a transaction and rejects stale/duplicate events.
 */
export function createProjector(pool, owner, log = () => undefined) {
  let running;
  return {
    flush() {
      if (!running) running = (async () => {
        const { rows } = await pool.query(
          'SELECT id::text, payload FROM booking_projection_outbox WHERE delivered_at IS NULL ORDER BY id LIMIT 100',
        );
        for (const event of rows) {
          await owner.publishProjection(event.id, event.payload);
          await pool.query('UPDATE booking_projection_outbox SET delivered_at = now() WHERE id = $1', [event.id]);
        }
      })().catch((error) => {
        log({ level: 'warn', event: 'projection_deferred', message: error.message });
      }).finally(() => { running = undefined; });
      return running;
    },
  };
}
