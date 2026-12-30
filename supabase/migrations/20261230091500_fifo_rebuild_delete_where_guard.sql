DO $migration$
DECLARE
  v_definition text;
  v_updated text;
BEGIN
  SELECT pg_get_functiondef(
    'public.sipb_fifo_rebuild_internal()'::regprocedure
  ) INTO v_definition;

  v_updated := replace(
    v_definition,
    'DELETE FROM public.sipb_fifo_allocations;',
    'DELETE FROM public.sipb_fifo_allocations WHERE id IS NOT NULL;'
  );
  v_updated := replace(
    v_updated,
    'DELETE FROM public.sipb_fifo_layers;',
    'DELETE FROM public.sipb_fifo_layers WHERE id IS NOT NULL;'
  );

  IF v_updated = v_definition THEN
    IF position('DELETE FROM public.sipb_fifo_allocations WHERE id IS NOT NULL;' in v_definition) > 0
       AND position('DELETE FROM public.sipb_fifo_layers WHERE id IS NOT NULL;' in v_definition) > 0 THEN
      RETURN;
    END IF;
    RAISE EXCEPTION 'Tidak ditemukan pola DELETE FIFO yang diharapkan; migrasi dibatalkan.';
  END IF;

  EXECUTE v_updated;
END
$migration$;
